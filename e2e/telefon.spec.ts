// E2E telefonu: minigierka przy prawdziwym serwerze. Obrót ekranu w trakcie (minigierka ma sensowny rozmiar, strona się
// nie przewija), a po sukcesie krótki błysk „GOTOWE!” (pikselowa ikona ok), potem krzyżak – nigdy oba naraz i bez mignięcia minigierki
// ani krzyżaka pomiędzy. Na końcu joystick (ruch przy trzymaniu, martwa strefa, AKCJA drugim kciukiem, bez powiększania).
// Zrzuty: test-results/zrzuty/telefon-*.png
import { test, expect, devices, type Page } from '@playwright/test';
import { BLOCKING_GROUND, type MapObject } from '../src/shared/map.ts';
import { loadMapFile } from '../src/server/game/map.ts';
import { admin, adminState, collectErrors, serverErrors, shot } from './util.ts';

const MAP = loadMapFile('content/map.json');
const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]] as const;
const NICK = 'TEL1';

/** Wolne pole obok obiektu (bez obiektów, wody, skał i innych graczy). */
function freeTileNextTo(o: MapObject, taken: Set<string>): [number, number] | null {
  for (let dx = 0; dx < o.w; dx++) for (let dy = 0; dy < o.h; dy++) {
    for (const [ax, ay] of DIRS) {
      const x = o.x + dx + ax, y = o.y + dy + ay;
      if (x < 0 || y < 0 || x >= MAP.w || y >= MAP.h) continue;
      if (BLOCKING_GROUND.has(MAP.ground[y]?.[x] ?? '#') || taken.has(`${x},${y}`)) continue;
      if (MAP.objects.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h)) continue;
      return [x, y];
    }
  }
  return null;
}

/** Rozmiar strony do przewinięcia (0 = nic się nie przewija). */
async function overflow(phone: Page): Promise<{ x: number; y: number }> {
  return phone.evaluate(() => {
    const el = document.scrollingElement ?? document.documentElement;
    return { x: el.scrollWidth - innerWidth, y: el.scrollHeight - innerHeight };
  });
}

test('minigierka: obrót ekranu, potem „GOTOWE!” i krzyżak – bez mignięcia', async ({ browser, request }, testInfo) => {
  const since = Date.now();
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });
  await admin(request, { cmd: 'add_bot' });

  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const phone = await ctx.newPage();
  collectErrors(phone, 'telefon', errors);
  await phone.goto('/join');
  await phone.locator('#nick').fill(NICK);
  await phone.locator('#colors button:not([disabled])').first().click();
  await phone.locator('#go').click();
  await expect(phone.locator('#act')).toBeVisible();

  await admin(request, { cmd: 'start' });
  await expect.poll(async () => (await adminState(request)).game.phase.id).toBe('dzien');

  // Elf obok kopalni: AKCJA = losowa minigierka kopalni (nigdy ta sama dwa razy z rzędu). Ten test gra w „szyb”
  // (tapnij liczby po kolei – da się ją wygrać deterministycznie); inną losowaną anulujemy i kopiemy jeszcze raz.
  const st = await adminState(request);
  const me = st.game.players.find((p) => p.nick === NICK);
  if (!me) throw new Error(`brak gracza ${NICK}`);
  const mine = MAP.objects.find((o) => o.type === 'kopalnia' && freeTileNextTo(o, new Set()) !== null);
  if (!mine) throw new Error('brak kopalni na mapie');
  const taken = new Set(st.game.players.filter((p) => p.id !== me.id).map((p) => `${p.x},${p.y}`));
  const tile = freeTileNextTo(mine, taken);
  if (!tile) throw new Error('brak wolnego pola przy kopalni');
  await admin(request, { cmd: 'teleport', pid: me.id, x: tile[0], y: tile[1] });
  const myGame = async (): Promise<string | null> => (await adminState(request)).game.players.find((p) => p.nick === NICK)?.minigame ?? null;
  let game: string | null = null;
  for (let i = 0; i < 10 && game !== 'szyb'; i++) {
    await expect(phone.locator('#act')).not.toHaveClass(/\boff\b/);
    await phone.locator('#act').tap();
    await expect(phone.locator('#c-minigame')).toBeVisible();
    await expect.poll(myGame).not.toBeNull();
    game = await myGame();
    if (game !== 'szyb') {
      await phone.locator('#mgCancel').tap();
      await expect(phone.locator('#c-minigame')).toBeHidden();
      await expect.poll(myGame).toBeNull();
    }
  }
  expect(game, 'kopalnia wylosowała „szyb”').toBe('szyb');
  const startedAt = Date.now();

  // Obserwator klatek: co widzi gracz w każdej klatce (rAF), od teraz do końca testu.
  await phone.evaluate(() => {
    const w = window as unknown as { __frames: { t: number; ok: boolean; mg: boolean; dpad: boolean }[] };
    w.__frames = [];
    const vis = (id: string): boolean => { const el = document.getElementById(id); return !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden'; };
    const loop = (): void => {
      w.__frames.push({ t: performance.now(), ok: vis('mgOk'), mg: vis('mgRoot'), dpad: vis('act') });
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });

  // Obrót do poziomu w trakcie minigierki: minigierka nadal duża, mieści się na ekranie, strona się nie przewija.
  await phone.setViewportSize({ width: 915, height: 412 });
  await phone.waitForTimeout(300);
  const land = await phone.locator('#mgRoot').boundingBox();
  if (!land) throw new Error('#mgRoot niewidoczny w poziomie');
  expect(land.height, 'wysokość minigierki w poziomie').toBeGreaterThanOrEqual(220);
  expect(land.width, 'szerokość minigierki w poziomie').toBeGreaterThanOrEqual(600);
  expect(land.y + land.height, 'minigierka mieści się w ekranie (poziom)').toBeLessThanOrEqual(412);
  expect(await overflow(phone), 'strona nie przewija się w poziomie').toEqual({ x: 0, y: 0 });
  await expect(phone.locator('#mgCancel')).toBeVisible();
  await shot(phone, testInfo, 'telefon-minigierka-poziom');

  // I z powrotem do pionu.
  await phone.setViewportSize({ width: 412, height: 839 });
  await phone.waitForTimeout(300);
  const port = await phone.locator('#mgRoot').boundingBox();
  if (!port) throw new Error('#mgRoot niewidoczny w pionie');
  expect(port.height, 'wysokość minigierki w pionie').toBeGreaterThanOrEqual(500);
  expect(port.y + port.height).toBeLessThanOrEqual(839);
  expect(await overflow(phone), 'strona nie przewija się w pionie').toEqual({ x: 0, y: 0 });

  // Serwer odrzuca minigierki szybsze niż minigameMinMs (1,5 s) – gramy w tempie człowieka.
  await phone.waitForTimeout(Math.max(0, 1800 - (Date.now() - startedAt)));
  // „Szyb”: liczby 1…N po kolei (bez pękniętego wabika).
  const tiles = phone.locator('#mgRoot button[data-v]:not([data-decoy])');
  const n = await tiles.count();
  expect(n, 'kafelki z liczbami').toBeGreaterThanOrEqual(5);
  for (let v = 1; v <= n; v++) {
    const b = await phone.locator(`#mgRoot button[data-v="${v}"]:not([data-decoy])`).boundingBox();
    if (!b) throw new Error(`brak kafelka ${v}`);
    await phone.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await phone.waitForTimeout(60);
  }
  await expect(phone.locator('#mgOk')).toBeVisible();
  await expect(phone.locator('#mgOk')).toContainText('GOTOWE');
  await expect(phone.locator('#mgOk .px-ico--ok'), 'pikselowa ikona ok zamiast znaku').toBeVisible();
  await shot(phone, testInfo, 'telefon-minigierka-sukces');

  // Po animacji: krzyżak, a minigierka i „GOTOWE” znikają.
  await expect(phone.locator('#act')).toBeVisible();
  await expect(phone.locator('#mgOk')).toBeHidden();
  await expect(phone.locator('#c-minigame')).toBeHidden();
  await phone.waitForTimeout(200);
  await shot(phone, testInfo, 'telefon-po-minigierce');

  const frames = await phone.evaluate(() => (window as unknown as { __frames: { t: number; ok: boolean; mg: boolean; dpad: boolean }[] }).__frames);
  expect(frames.filter((f) => f.ok && f.dpad), 'klatki z „GOTOWE” i krzyżakiem naraz').toEqual([]);
  const firstOk = frames.findIndex((f) => f.ok);
  expect(firstOk, '„GOTOWE” widać w którejś klatce').toBeGreaterThanOrEqual(0);
  const firstDpad = frames.findIndex((f, i) => i > firstOk && f.dpad);
  expect(firstDpad, 'krzyżak po „GOTOWE”').toBeGreaterThan(firstOk);
  const between = frames.slice(firstOk, firstDpad);
  expect(between.every((f) => f.ok), 'od „GOTOWE” do krzyżaka nic innego nie mignęło').toBe(true);
  expect(frames.slice(0, firstOk).some((f) => f.dpad), 'krzyżak nie mignął w trakcie minigierki').toBe(false);
  const okMs = (frames[firstDpad]?.t ?? 0) - (frames[firstOk]?.t ?? 0);
  expect(okMs, 'animacja sukcesu trwa ok. 0,3–0,5 s').toBeGreaterThanOrEqual(300);

  // Serwer zaliczył minigierkę: elf ma węgiel w rękach, licznik wykopanego węgla rośnie.
  await expect.poll(async () => (await adminState(request)).game.players.find((p) => p.nick === NICK)?.carry ?? null).toBe('coal');
  expect((await adminState(request)).game.players.find((p) => p.nick === NICK)?.stats['coalMined'] ?? 0).toBe(1);

  expect(errors, 'błędy w przeglądarce').toEqual([]);
  expect(await serverErrors(request, since), 'błędy w logu serwera').toEqual([]);
  await ctx.close();
  await admin(request, { cmd: 'reset' });
});

test('telefon: iPhone nie powiększa strony (szczypanie, dwa palce, podwójne tapnięcie)', async ({ browser }) => {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  await page.goto('/join');
  await page.waitForSelector('#nick');
  // Podwójne tapnięcie: touch-action:manipulation na całej stronie (iOS ignoruje user-scalable=no).
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).touchAction)).toBe('manipulation');
  // Szczypanie (zdarzenia gesture* z Safari) i ruch dwoma palcami są blokowane.
  const blocked = await page.evaluate(() => {
    const ge = new Event('gesturestart', { cancelable: true });
    document.dispatchEvent(ge);
    const tm = new TouchEvent('touchmove', { cancelable: true, touches: [
      new Touch({ identifier: 1, target: document.body, clientX: 10, clientY: 10 }),
      new Touch({ identifier: 2, target: document.body, clientX: 60, clientY: 60 }),
    ] });
    document.dispatchEvent(tm);
    const one = new TouchEvent('touchmove', { cancelable: true, touches: [new Touch({ identifier: 3, target: document.body, clientX: 5, clientY: 5 })] });
    document.dispatchEvent(one);
    return { gesture: ge.defaultPrevented, twoFingers: tm.defaultPrevented, oneFinger: one.defaultPrevented };
  });
  expect(blocked).toEqual({ gesture: true, twoFingers: true, oneFinger: false });
  await ctx.close();
});

// ------------------------------------------------------------------ joystick
// Joystick zamiast krzyżaka: przeciągnięcie gałki wysyła `move` od razu i powtarza je, dopóki palec trzyma; puszczenie = stop.
// Mapowanie na planszę izometryczną: skos w dół-w prawo = 'right', w górę-w prawo = 'up' (tak idzie elf na ekranie gry).
// Wiadomości liczymy, przechwytując WebSocket telefonu (page.routeWebSocket), a ruch elfa sprawdzamy w /admin/state.
type Sent = { at: number; t: string; dir?: string };
/**
 * Ruch ciągły: telefon wysyła `stick {x, y}` (wektor w osiach mapy). Dla czytelności asercji: kierunki serwera, które
 * składają się na wektor, posortowane i złączone „+” (np. 'right', 'left+up'); (0, 0) = 'stop'.
 */
function stickDirs(x: unknown, y: unknown): string {
  if (typeof x !== 'number' || typeof y !== 'number') return '?';
  const out: string[] = [];
  if (x > 0.01) out.push('right'); else if (x < -0.01) out.push('left');
  if (y > 0.01) out.push('down'); else if (y < -0.01) out.push('up');
  return out.length ? out.sort().join('+') : 'stop';
}
type Pt = { x: number; y: number };

/** Wolny pas pól w prawo (x…x+len) bez obiektów, wody, skał i innych graczy. */
function freeRunRight(len: number, taken: Set<string>): [number, number] | null {
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x + len < MAP.w; x++) {
    let ok = true;
    for (let i = 0; i <= len && ok; i++) {
      const tx = x + i;
      if (BLOCKING_GROUND.has(MAP.ground[y]?.[tx] ?? '#') || taken.has(`${tx},${y}`)) ok = false;
      if (MAP.objects.some((b) => tx >= b.x && tx < b.x + b.w && y >= b.y && y < b.y + b.h)) ok = false;
    }
    if (ok) return [x, y];
  }
  return null;
}

for (const device of ['Pixel 7', 'iPhone 13'] as const) {
  const slug = device === 'Pixel 7' ? 'pixel7' : 'iphone13';
  test(`telefon (${device}): joystick – ruch przy trzymaniu, martwa strefa, AKCJA drugim kciukiem, bez powiększania`, async ({ browser, request }, testInfo) => {
    const since = Date.now();
    const errors: string[] = [];
    const nick = device === 'Pixel 7' ? 'JOYP' : 'JOYI';
    await admin(request, { cmd: 'reset' });
    await admin(request, { cmd: 'add_bot' });

    const ctx = await browser.newContext({ ...devices[device] });
    const phone = await ctx.newPage();
    collectErrors(phone, 'telefon', errors);
    const sent: Sent[] = [];
    await phone.routeWebSocket(/\/ws$/, (ws) => {
      const server = ws.connectToServer();
      ws.onMessage((m) => {
        try {
          const j = JSON.parse(String(m)) as { t?: unknown; x?: unknown; y?: unknown };
          if (typeof j.t === 'string') sent.push({ at: Date.now(), t: j.t, ...(j.t === 'stick' ? { dir: stickDirs(j.x, j.y) } : {}) });
        } catch { /* nie-JSON: tylko przekazujemy */ }
        server.send(m);
      });
    });
    const moves = (): Sent[] => sent.filter((m) => m.t === 'stick' && m.dir !== 'stop');

    await phone.goto('/join');
    await phone.locator('#nick').fill(nick);
    await phone.locator('#colors button:not([disabled])').first().click();
    await phone.locator('#go').click();
    await expect(phone.locator('#dpad')).toBeVisible();
    await admin(request, { cmd: 'start' });
    await expect.poll(async () => (await adminState(request)).game.phase.id).toBe('dzien');

    const me = async () => {
      const p = (await adminState(request)).game.players.find((x) => x.nick === nick);
      if (!p) throw new Error(`brak gracza ${nick}`);
      return p;
    };
    const st = await adminState(request);
    const taken = new Set(st.game.players.filter((p) => p.nick !== nick).map((p) => `${p.x},${p.y}`));
    const run = freeRunRight(5, taken);
    if (!run) throw new Error('brak wolnego pasa na mapie');
    await admin(request, { cmd: 'teleport', pid: (await me()).id, x: run[0], y: run[1] });
    await expect.poll(async () => (await me()).x).toBe(run[0]);

    // Dotyk przez CDP: kilka palców naraz (joystick + AKCJA), jak na prawdziwym telefonie.
    const cdp = await ctx.newCDPSession(phone);
    const touch = async (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: (Pt & { id: number })[]): Promise<void> => {
      await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p) => ({ x: p.x, y: p.y, id: p.id })) });
    };
    const geo = async (): Promise<{ c: Pt; reach: number; act: Pt }> => {
      const b = await phone.locator('#dpad').boundingBox();
      const a = await phone.locator('#act').boundingBox();
      if (!b || !a) throw new Error('brak joysticka albo AKCJI');
      return { c: { x: b.x + b.width / 2, y: b.y + b.height / 2 }, reach: b.width * 0.32, act: { x: a.x + a.width / 2, y: a.y + a.height / 2 } };
    };
    /** Przeciągnij palec ze środka podstawy w kierunku (ux, uy) na `frac` zasięgu gałki (płynnie, kilka kroków). */
    const drag = async (ux: number, uy: number, frac: number): Promise<Pt> => {
      const { c, reach } = await geo();
      const n = Math.hypot(ux, uy);
      await touch('touchStart', [{ ...c, id: 1 }]);
      let p = c;
      for (let i = 1; i <= 4; i++) {
        p = { x: c.x + (ux / n) * reach * frac * i / 4, y: c.y + (uy / n) * reach * frac * i / 4 };
        await touch('touchMove', [{ ...p, id: 1 }]);
      }
      return p;
    };

    // 1) Martwa strefa: małe wychylenie (15% zasięgu) nic nie wysyła.
    sent.length = 0;
    await drag(1, 1, 0.15);
    await phone.waitForTimeout(500);
    await touch('touchEnd', []);
    expect(moves(), 'martwa strefa nie wysyła ruchu').toEqual([]);

    // 2) Skos w dół-w prawo = 'right' (na ekranie gry elf idzie w dół-w prawo): ruch od razu i powtarzany przy trzymaniu.
    sent.length = 0;
    const x0 = (await me()).x;
    const t0 = Date.now();
    await drag(1, 1, 1.4); // poza zasięg – gałka zostaje na brzegu podstawy
    await expect.poll(() => moves().length, { timeout: 2000 }).toBeGreaterThanOrEqual(1);
    expect((moves()[0]?.at ?? Infinity) - t0, 'pierwszy ruch od razu').toBeLessThan(400);
    await phone.waitForTimeout(250);
    await shot(phone, testInfo, `telefon-joystick-${slug}-pion`);
    await phone.waitForTimeout(650);
    await touch('touchEnd', []);
    const held = moves();
    expect(held.every((m) => m.dir === 'right'), `same 'right': ${JSON.stringify(held)}`).toBe(true);
    // Wychylenie ponawiane co 100 ms (serwer zatrzymuje elfa po 500 ms ciszy): ~1,15 s trzymania = ~12 wiadomości.
    expect(held.length, 'wychylenie ponawiane przy trzymaniu ~1 s').toBeGreaterThanOrEqual(8);
    expect(held.length, 'bez zalewania serwera').toBeLessThanOrEqual(16);
    const gaps = held.slice(1).map((m, i) => m.at - (held[i]?.at ?? 0));
    expect(Math.min(...gaps), 'odstęp między wiadomościami ~100 ms').toBeGreaterThanOrEqual(60);
    await expect.poll(async () => (await me()).x - x0, { timeout: 2000 }).toBeGreaterThanOrEqual(3);
    await phone.waitForTimeout(400);
    expect(moves().length, 'puszczenie = koniec wychylenia').toBe(held.length);
    expect(sent.filter((m) => m.t === 'stick').at(-1)?.dir, 'puszczenie = stick (0, 0)').toBe('stop');
    const xStop = (await me()).x;
    await phone.waitForTimeout(300);
    expect((await me()).x, 'po puszczeniu elf stoi').toBe(xStop);

    // 3) Skos w górę-w prawo = 'up'.
    sent.length = 0;
    await drag(1, -1, 1);
    await phone.waitForTimeout(450);
    await touch('touchEnd', []);
    expect(moves().length).toBeGreaterThanOrEqual(2);
    expect(moves().every((m) => m.dir === 'up'), `same 'up': ${JSON.stringify(moves())}`).toBe(true);

    // 4) AKCJA drugim kciukiem w trakcie trzymania joysticka: akcja idzie, a ruch trwa dalej.
    sent.length = 0;
    const g = await geo();
    const p1 = await drag(-1, 1, 1); // w dół-w lewo = 'down'
    await phone.waitForTimeout(200);
    const beforeAct = sent.length;
    await touch('touchStart', [{ ...p1, id: 1 }, { ...g.act, id: 2 }]);
    await expect(phone.locator('#act')).toHaveClass(/down-pressed/);
    await phone.waitForTimeout(450);
    await touch('touchEnd', []);
    expect(sent.filter((m) => m.t === 'action').length, 'AKCJA przy trzymanym joysticku').toBe(1);
    expect(sent.slice(beforeAct).filter((m) => m.t === 'stick' && m.dir === 'down').length, 'ruch trwa z wciśniętą AKCJĄ').toBeGreaterThanOrEqual(2);
    expect(moves().every((m) => m.dir === 'down')).toBe(true);
    await expect(phone.locator('#act')).not.toHaveClass(/down-pressed/);

    // 4b) Pion: podstawa stoi w miejscu, gdziekolwiek dotknie palec (#183). Dotyk poza podstawą = gałka od razu
    // wychylona w stronę palca od stałego środka (nie przenosi podstawy), więc kierunek ruchu zgadza się z tym, co widać.
    // Pozycja podstawy względem ekranu gry (#s-game): `bump` (elf w ścianę) trzęsie całym ekranem – to nie ruch podstawy.
    const baseAt = (): Promise<Pt> => phone.evaluate(() => {
      const b = document.getElementById('dpad')?.getBoundingClientRect(), g = document.getElementById('s-game')?.getBoundingClientRect();
      return b && g ? { x: b.left - g.left, y: b.top - g.top } : { x: NaN, y: NaN };
    });
    const at0 = await baseAt();
    const base0 = await phone.locator('#dpad').boundingBox();
    const zoneB = await phone.locator('#stickZone').boundingBox();
    if (!base0 || !zoneB) throw new Error('brak joysticka');
    const bc = { x: base0.x + base0.width / 2, y: base0.y + base0.height / 2 };
    const spots: { name: string; p: Pt; dir?: string }[] = [
      { name: 'w podstawie, z boku', p: { x: bc.x + base0.width * 0.25, y: bc.y - base0.height * 0.25 }, dir: 'up' },
      { name: 'nad podstawą', p: { x: bc.x, y: Math.max(zoneB.y + 6, base0.y - 40) } },
      { name: 'nad podstawą w lewo', p: { x: zoneB.x + 6, y: Math.max(zoneB.y + 6, base0.y - 20) } },
      { name: 'róg pola', p: { x: zoneB.x + zoneB.width - 6, y: zoneB.y + 6 } },
    ];
    for (const s of spots) {
      sent.length = 0;
      await touch('touchStart', [{ ...s.p, id: 1 }]);
      await touch('touchMove', [{ x: s.p.x + 1, y: s.p.y + 1, id: 1 }]);
      await phone.waitForTimeout(250);
      const held = await baseAt();
      const kb = await phone.locator('#knob').boundingBox();
      if (!kb) throw new Error('brak gałki');
      // Gałka wychylona w stronę palca (od stałego środka podstawy), na brzegu zasięgu albo przy palcu.
      const kx = kb.x + kb.width / 2 - bc.x, ky = kb.y + kb.height / 2 - bc.y, fx = s.p.x - bc.x, fy = s.p.y - bc.y;
      const cos = (kx * fx + ky * fy) / (Math.hypot(kx, ky) * Math.hypot(fx, fy));
      expect(cos, `gałka wychylona w stronę palca (${s.name})`).toBeGreaterThan(0.97);
      if (s.name === 'róg pola') await shot(phone, testInfo, `telefon-joystick-${slug}-pion-staly`);
      await touch('touchEnd', []);
      expect(held, `podstawa w tym samym miejscu przy dotyku: ${s.name}`).toEqual(at0);
      expect(moves().length, `dotyk ${s.name} rusza elfem`).toBeGreaterThanOrEqual(1);
      if (s.dir) expect(moves().every((m) => m.dir === s.dir), `kierunek od stałego środka (${s.name}): ${JSON.stringify(moves())}`).toBe(true);
      await phone.waitForTimeout(300);
      expect(await baseAt(), `podstawa w miejscu po puszczeniu: ${s.name}`).toEqual(at0);
    }

    // 5) Bez powiększania i przewijania: touch-action none na ekranie gry, dblclick zablokowany, skala 1, (0, 0).
    const z = await phone.evaluate(() => {
      const ta = (sel: string): string => { const el = document.querySelector(sel); return el ? getComputedStyle(el).touchAction : '?'; };
      const dbl = new MouseEvent('dblclick', { bubbles: true, cancelable: true });
      document.getElementById('act')?.dispatchEvent(dbl);
      return { game: ta('#s-game'), stick: ta('#stickZone'), act: ta('#act'), head: ta('#head'), dbl: dbl.defaultPrevented,
        scale: window.visualViewport?.scale ?? 1, sx: scrollX, sy: scrollY };
    });
    expect(z).toEqual({ game: 'none', stick: 'none', act: 'none', head: 'none', dbl: true, scale: 1, sx: 0, sy: 0 });
    expect(await overflow(phone), 'strona nie przewija się (pion)').toEqual({ x: 0, y: 0 });
    const inputFont = await phone.evaluate(() => parseFloat(getComputedStyle(document.getElementById('nick') as HTMLElement).fontSize));
    expect(inputFont, 'pole nicku ≥ 16 px (iOS nie powiększa przy fokusie)').toBeGreaterThanOrEqual(16);

    // 6) Układ: pion i poziom – joystick po lewej, AKCJA po prawej, duże, mieszczą się, nie nachodzą na siebie.
    const vp = phone.viewportSize();
    if (!vp) throw new Error('brak rozmiaru okna');
    for (const [name, w, h] of [['pion', vp.width, vp.height], ['poziom', vp.height, vp.width]] as const) {
      await phone.setViewportSize({ width: w, height: h });
      await phone.waitForTimeout(300);
      const b = await phone.locator('#dpad').boundingBox();
      const a = await phone.locator('#act').boundingBox();
      if (!b || !a) throw new Error(`brak kontrolek (${name})`);
      expect(b.width, `joystick duży (${name})`).toBeGreaterThanOrEqual(150);
      expect(a.width, `AKCJA szeroka (${name})`).toBeGreaterThanOrEqual(110);
      expect(a.height, `AKCJA wysoka (${name})`).toBeGreaterThanOrEqual(90);
      expect(b.x + b.width, `joystick na lewo od AKCJI (${name})`).toBeLessThanOrEqual(a.x);
      for (const r of [a, b]) expect(r.y + r.height + 4, `kontrolka mieści się na ekranie (${name})`).toBeLessThanOrEqual(h);
      expect(await overflow(phone), `strona nie przewija się (${name})`).toEqual({ x: 0, y: 0 });
      if (name === 'poziom') {
        const p = await drag(1, -1, 1);
        await phone.waitForTimeout(200);
        await touch('touchStart', [{ ...p, id: 1 }, { ...(await geo()).act, id: 2 }]);
        await phone.waitForTimeout(60);
        await shot(phone, testInfo, `telefon-joystick-${slug}-poziom`);
        await touch('touchEnd', []);
        // W poziomie zostaje joystick „pływający”: dotyk poza podstawą przenosi ją pod palec, po puszczeniu wraca.
        await phone.waitForTimeout(300);
        const zb = await phone.locator('#stickZone').boundingBox();
        if (!zb) throw new Error('brak pola joysticka');
        // Palec tam, gdzie w polu jest najwięcej miejsca poza podstawą (nad nią albo na prawo od niej).
        const roomUp = b.y - zb.y, roomRight = zb.x + zb.width - b.x - b.width;
        const far = roomUp >= roomRight ? { x: b.x + b.width / 2 + 10, y: b.y - roomUp / 2 } : { x: b.x + b.width + roomRight / 2, y: b.y + b.height / 2 - 10 };
        await touch('touchStart', [{ ...far, id: 1 }]);
        await phone.waitForTimeout(100);
        const moved = await phone.locator('#dpad').boundingBox();
        await touch('touchEnd', []);
        expect(Math.max(roomUp, roomRight), 'poziom: jest miejsce poza podstawą').toBeGreaterThan(20);
        expect(moved ? Math.hypot(moved.x - b.x, moved.y - b.y) : 0, 'poziom: podstawa przeskakuje pod palec').toBeGreaterThan(10);
        await phone.waitForTimeout(400);
        expect(await phone.locator('#dpad').boundingBox(), 'poziom: po puszczeniu podstawa wraca').toEqual(b);
      }
    }
    await phone.setViewportSize(vp);

    // Tapnięcie strzałki na podstawie = jeden krok (krótkie pchnięcie).
    await phone.waitForTimeout(300);
    sent.length = 0;
    await phone.locator('#dpad [data-dir="left"]').tap();
    await phone.waitForTimeout(400);
    expect(moves().length, 'tapnięcie strzałki = krótkie pchnięcie').toBeGreaterThanOrEqual(1);
    expect(moves().every((m) => m.dir === 'left'), JSON.stringify(moves())).toBe(true);
    expect(sent.filter((m) => m.t === 'stick').at(-1)?.dir, 'i od razu stop').toBe('stop');

    expect(errors, 'błędy w przeglądarce').toEqual([]);
    expect(await serverErrors(request, since), 'błędy w logu serwera').toEqual([]);
    await ctx.close();
    await admin(request, { cmd: 'reset' });
  });
}

// ------------------------------------------------------------------ styl pikselowy
// Każdy ekran telefonu w stylu pikselowym (assets/ui/pixel.css): kwadratowe rogi, twarde cienie, font pikselowy.
// Zrzuty: telefon-ekran-profil.png i telefon-ekran-<faza>-<rodzaj>.png (joystick, wybór, karta).
/** Fonty z tokenów pixel.css (pierwsza rodzina z --px-font / --px-font-head) i czy są wczytane jako webfonty z @font-face. */
const PIXEL_FONTS = () => {
  const css = getComputedStyle(document.documentElement);
  const first = (v: string) => (v.split(',')[0] ?? '').trim().replace(/^['"]|['"]$/g, '');
  const body = first(css.getPropertyValue('--px-font')), head = first(css.getPropertyValue('--px-font-head'));
  const loaded = (f: string) => { let ok = false; document.fonts.forEach((ff) => { if (ff.family.replace(/^['"]|['"]$/g, '') === f && ff.status === 'loaded') ok = true; }); return ok; };
  return { body, head, loaded: loaded(body) && loaded(head) && document.fonts.check(`16px "${body}"`) && document.fonts.check(`16px "${head}"`) };
};

test('telefon: styl pikselowy na każdym ekranie (profil, joystick, wybór, karta)', async ({ browser, request }, testInfo) => {
  const since = Date.now();
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });
  await admin(request, { cmd: 'add_bot' });
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const phone = await ctx.newPage();
  collectErrors(phone, 'telefon', errors);
  await phone.goto('/join');
  await phone.locator('#nick').fill('Łucja');
  await phone.locator('#colors button:not([disabled])').nth(2).click();
  await phone.evaluate(() => document.fonts.ready.then(() => undefined));

  /** Styl elementu: rogi, cień (twardy = bez rozmycia) i font. */
  const px = (sel: string) => phone.locator(sel).first().evaluate((el) => {
    const s = getComputedStyle(el);
    return { radius: s.borderTopLeftRadius, hardShadow: s.boxShadow === 'none' || !/\d+px \d+px [1-9]/.test(s.boxShadow), font: s.fontFamily };
  });
  const fonts = await phone.evaluate(PIXEL_FONTS);
  for (const f of [fonts.body, fonts.head]) expect(f, 'font pikselowy, nie systemowy').not.toMatch(/^$|monospace|^ui-|Menlo|Consolas/);
  expect((await px('body')).font, 'font pikselowy').toContain(fonts.body);
  expect(fonts.loaded, `font wczytany (${fonts.body}, ${fonts.head})`).toBe(true);
  for (const sel of ['#go', '#goLud', '#nick', '#colors button']) expect((await px(sel)).radius, `${sel} bez zaokrągleń`).toBe('0px');
  expect((await px('#go')).font, 'przyciski fontem nagłówków').toContain(fonts.head);
  expect(await phone.locator('#nick').evaluate((el) => parseFloat(getComputedStyle(el).fontSize)), 'pole nicku ≥ 16 px').toBeGreaterThanOrEqual(16);
  await shot(phone, testInfo, 'telefon-ekran-profil');

  await phone.locator('#go').click();
  await expect(phone.locator('#act')).toBeVisible();
  await admin(request, { cmd: 'start' });
  const seen = new Set<string>();
  for (let i = 0; i < 12; i++) {
    const phase = (await adminState(request)).game.phase.id;
    await phone.waitForTimeout(400);
    const kind = await phone.evaluate(() => ['dpad', 'choice', 'card', 'minigame'].find((k) => document.getElementById(`c-${k}`)?.style.display === 'flex') ?? '?');
    const head = await px('#head');
    expect(head.radius, 'nagłówek bez zaokrągleń').toBe('0px');
    expect(head.hardShadow, 'nagłówek: twardy cień').toBe(true);
    if (kind === 'choice') {
      const opt = await px('#options button');
      expect(opt.radius, 'opcja wyboru bez zaokrągleń').toBe('0px');
      expect(opt.hardShadow, 'opcja wyboru: twardy cień').toBe(true);
    }
    if (kind === 'card') expect((await px('#c-card .px-card')).radius, 'karta bez zaokrągleń').toBe('0px');
    expect(await overflow(phone), `strona nie przewija się (${phase})`).toEqual({ x: 0, y: 0 });
    if (!seen.has(kind)) { seen.add(kind); await shot(phone, testInfo, `telefon-ekran-${phase}-${kind}`); }
    if (phase === 'wigilia') break;
    await admin(request, { cmd: 'skip' });
  }
  expect(seen.has('dpad'), 'joystick widziany').toBe(true);

  expect(errors, 'błędy w przeglądarce').toEqual([]);
  expect(await serverErrors(request, since), 'błędy w logu serwera').toEqual([]);
  await ctx.close();
  await admin(request, { cmd: 'reset' });
});

test('telefon: wyrzucony z lobby wraca do profilu z komunikatem i może dołączyć ponownie', async ({ browser, request }, testInfo) => {
  const since = Date.now();
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const phone = await ctx.newPage();
  collectErrors(phone, 'telefon', errors);
  await phone.goto('/join');
  await phone.locator('#nick').fill('WYRZ');
  await phone.locator('#colors button:not([disabled])').first().click();
  await phone.locator('#go').click();
  await expect(phone.locator('#act')).toBeVisible();

  const me = (await adminState(request)).game.players.find((p) => p.nick === 'WYRZ');
  if (!me) throw new Error('brak gracza WYRZ');
  await admin(request, { cmd: 'kick', pid: me.id });
  await expect(phone.locator('#s-profile')).toBeVisible();
  await expect(phone.locator('#err')).toHaveText('Prowadzący usunął cię z gry.');
  await shot(phone, testInfo, 'telefon-wyrzucony');
  expect((await adminState(request)).game.players.some((p) => p.nick === 'WYRZ'), 'gracz usunięty').toBe(false);

  // Ponowne dołączenie z tego samego telefonu.
  await phone.locator('#colors button:not([disabled])').first().click();
  await phone.locator('#go').click();
  await expect(phone.locator('#act')).toBeVisible();
  expect((await adminState(request)).game.players.some((p) => p.nick === 'WYRZ'), 'gracz wrócił').toBe(true);

  expect(errors, 'błędy w przeglądarce').toEqual([]);
  expect(await serverErrors(request, since), 'błędy w logu serwera').toEqual([]);
  await ctx.close();
  await admin(request, { cmd: 'reset' });
});

// ------------------------------------------------------------------ pikselowe ikony zamiast emoji
// Telefon nie pokazuje żadnego emoji ani symbolu z fontu systemowego (zatwierdzenie, krzyżyk, pauza): wszystko to pikselowe
// ikony .px-ico. Tokeny [[id]] w tekstach od serwera (nagłówek, karta, opcje wyboru – np. karty pogody dla Ludu) też są ikonami.
// Zrzuty: telefon-ikony-*.png
/** Emoji i symbole, których telefon nie ma prawa pokazać jako tekst (zamiast nich pikselowe ikony). Strzałki (→) to typografia – wolno. */
const EMOJI = /[\p{Extended_Pictographic}\u{2713}-\u{2717}\u{23E9}-\u{23FA}\u{FE0F}]/u;

test('telefon: pikselowe ikony zamiast emoji przez całą partię (elf i Lud)', async ({ browser, request }, testInfo) => {
  const since = Date.now();
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });
  await admin(request, { cmd: 'add_bot' });
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  // Pominięte dni = plan niewykonany = wieczorem brak kart pogody. Żeby zobaczyć karty pogody z tokenami ikon,
  // podmieniamy Ludowi ekran wieczoru na wybór pogody w formacie serwera (weather.ts: „[[pogoda_*]] NAZWA: opis”).
  let fakeWeather = false;
  const join = async (nick: string, btn: '#go' | '#goLud', nth: number): Promise<Page> => {
    const p = await ctx.newPage();
    collectErrors(p, nick, errors);
    if (btn === '#goLud') {
      await p.routeWebSocket('**/ws', (ws) => {
        const server = ws.connectToServer();
        server.onMessage((m) => {
          const msg = typeof m === 'string' ? JSON.parse(m) as { t?: string; screen?: { body?: unknown } } : null;
          if (!fakeWeather || msg?.t !== 'screen' || !msg.screen) { ws.send(m); return; }
          msg.screen.body = {
            kind: 'choice', title: 'Pogoda na jutro', text: 'Głosuj na kartę. Możesz zmienić zdanie do końca wieczoru.', selected: null, layout: 'list',
            options: [
              { id: 'mroz', label: '[[pogoda_mroz]] MRÓZ: ciepło spada 2× szybciej' },
              { id: 'zamiec', label: '[[pogoda_zamiec]] ZAMIEĆ: elfy chodzą o 50% wolniej' },
              { id: 'odwilz', label: '[[pogoda_odwilz]] ODWILŻ: lód topnieje' },
            ],
          };
          ws.send(JSON.stringify(msg));
        });
      });
    }
    await p.goto('/join');
    await p.locator('#nick').fill(nick);
    await p.locator('#colors button:not([disabled])').nth(nth).click();
    await p.locator(btn).click();
    await expect(p.locator('#s-game')).toBeVisible();
    return p;
  };
  const elf = await join('IKO1', '#go', 0);
  const lud = await join('IKO2', '#goLud', 1);

  // Stałe elementy minigierki: zamknij i „GOTOWE!” to ikony, nie znaki.
  await expect(elf.locator('#mgCancel .px-ico--zamknij')).toHaveCount(1);
  await expect(elf.locator('#mgOk .px-ico--ok')).toHaveCount(1);

  /** Sprawdza, że na telefonie nie ma emoji; zwraca id widocznych ikon ekranu gry. */
  const check = async (p: Page, where: string): Promise<string[]> => {
    const { text, icons } = await p.evaluate(() => ({
      text: document.body.innerText,
      icons: [...document.querySelectorAll<HTMLElement>('#s-game .px-ico')]
        .filter((el) => el.offsetParent !== null)
        .flatMap((el) => [...el.classList].filter((c) => c.startsWith('px-ico--')).map((c) => c.slice(8))),
    }));
    expect(text.match(EMOJI)?.[0] ?? null, `emoji na telefonie (${where}): ${text.slice(0, 300)}`).toBeNull();
    return icons;
  };

  await admin(request, { cmd: 'start' });
  await expect.poll(async () => (await adminState(request)).game.phase.id).toBe('dzien');

  // Pauza: zegar w nagłówku z ikoną pauzy.
  await admin(request, { cmd: 'pause' });
  await expect(elf.locator('#hTime .px-ico--pauza')).toBeVisible();
  await check(elf, 'pauza');
  await shot(elf, testInfo, 'telefon-ikony-pauza');
  await admin(request, { cmd: 'resume' });
  await expect(elf.locator('#hTime .px-ico--pauza')).toHaveCount(0);

  let weather: string[] = [];
  for (let i = 0; i < 20; i++) {
    const phase = (await adminState(request)).game.phase.id;
    await elf.waitForTimeout(400);
    await check(elf, `elf, ${phase}`);
    await check(lud, `Lud, ${phase}`);
    if (phase === 'wieczor' && fakeWeather) {
      await expect(lud.locator('#options button')).toHaveCount(3);
      weather = (await check(lud, 'Lud, pogoda')).filter((id) => id.startsWith('pogoda_'));
      await expect(lud.locator('#options button').first()).toContainText('MRÓZ');
      await shot(lud, testInfo, 'telefon-ikony-lud-pogoda');
    }
    if (phase === 'wigilia') break;
    fakeWeather = phase === 'dzien' && !weather.length; // następna faza: wieczór
    await admin(request, { cmd: 'skip' });
  }
  expect(weather, 'karty pogody dla Ludu z pikselowymi ikonami').toEqual(['pogoda_mroz', 'pogoda_zamiec', 'pogoda_odwilz']);

  expect(errors, 'błędy w przeglądarce').toEqual([]);
  expect(await serverErrors(request, since), 'błędy w logu serwera').toEqual([]);
  await ctx.close();
  await admin(request, { cmd: 'reset' });
});

// ------------------------------------------------------------------ joystick: 8 kierunków
// Gałka prosto w górę/prawo/dół/lewo (osie telefonu) = dwa sąsiednie kierunki serwera na zmianę: elf idzie na ekranie
// gry (rzut izometryczny) prosto w tę stronę, czyli po skosie mapy. Krok zablokowany (bump) nie zatrzymuje drugiego.
/** Pole mapy wolne (bez obiektów, wody, skał i podanych zajętych). */
function freeTile(x: number, y: number, taken: Set<string>): boolean {
  if (x < 0 || y < 0 || x >= MAP.w || y >= MAP.h) return false;
  if (BLOCKING_GROUND.has(MAP.ground[y]?.[x] ?? '#') || taken.has(`${x},${y}`)) return false;
  return !MAP.objects.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
}

/** Pole, z którego elf przejdzie `n` pól po skosie mapy (sx, sy) krokami na zmianę – w dowolnej kolejności. */
function freeDiag(sx: number, sy: number, n: number): [number, number] | null {
  const none = new Set<string>();
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) {
    let ok = true;
    for (let i = 0; i <= n && ok; i++) {
      ok = freeTile(x + i * sx, y + i * sy, none);
      if (ok && i < n) ok = freeTile(x + (i + 1) * sx, y + i * sy, none) && freeTile(x + i * sx, y + (i + 1) * sy, none);
    }
    if (ok) return [x, y];
  }
  return null;
}

/** Pole z wolnym pasem w lewo (x−len…x) i ścianą tuż nad nim (y−1 zablokowane na całej długości: woda, obiekt, brzeg mapy). */
function wallAbove(len: number, taken: Set<string>): [number, number] | null {
  for (let y = 0; y < MAP.h; y++) for (let x = len; x < MAP.w; x++) {
    let ok = true;
    for (let i = 0; i <= len && ok; i++) ok = freeTile(x - i, y, taken) && !freeTile(x - i, y - 1, new Set());
    if (ok) return [x, y];
  }
  return null;
}

test('telefon: joystick w 8 kierunkach – osie ekranu = suma dwóch kierunków serwera, elf idzie po skosie mapy', async ({ browser, request }, testInfo) => {
  const since = Date.now();
  const errors: string[] = [];
  const nick = 'JOY8';
  await admin(request, { cmd: 'reset' });
  await admin(request, { cmd: 'add_bot' });
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const phone = await ctx.newPage();
  collectErrors(phone, 'telefon', errors);
  const sent: Sent[] = [];
  await phone.routeWebSocket(/\/ws$/, (ws) => {
    const server = ws.connectToServer();
    ws.onMessage((m) => {
      try {
        const j = JSON.parse(String(m)) as { t?: unknown; x?: unknown; y?: unknown };
        if (typeof j.t === 'string') sent.push({ at: Date.now(), t: j.t, ...(j.t === 'stick' ? { dir: stickDirs(j.x, j.y) } : {}) });
      } catch { /* nie-JSON: tylko przekazujemy */ }
      server.send(m);
    });
  });
  const moves = (): Sent[] => sent.filter((m) => m.t === 'stick' && m.dir !== 'stop');

  await phone.goto('/join');
  await phone.locator('#nick').fill(nick);
  await phone.locator('#colors button:not([disabled])').first().click();
  await phone.locator('#go').click();
  await expect(phone.locator('#dpad')).toBeVisible();
  await admin(request, { cmd: 'start' });
  await expect.poll(async () => (await adminState(request)).game.phase.id).toBe('dzien');
  // Bez botów: nikt nie wchodzi elfowi w drogę (mapa e2e jest mała).
  await admin(request, { cmd: 'remove_bots' });
  await expect.poll(async () => (await adminState(request)).game.players.length).toBe(1);
  const me = async () => {
    const p = (await adminState(request)).game.players.find((x) => x.nick === nick);
    if (!p) throw new Error(`brak gracza ${nick}`);
    return p;
  };
  const teleport = async (x: number, y: number): Promise<void> => {
    await admin(request, { cmd: 'teleport', pid: (await me()).id, x, y });
    await expect.poll(async () => { const p = await me(); return `${p.x},${p.y}`; }).toBe(`${x},${y}`);
  };

  const cdp = await ctx.newCDPSession(phone);
  const touch = async (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: (Pt & { id: number })[]): Promise<void> => {
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p) => ({ x: p.x, y: p.y, id: p.id })) });
  };
  /** Trzymaj gałkę w kierunku (ux, uy) przez `ms`, potem puść (opcjonalnie zrzut w trakcie). */
  const hold = async (ux: number, uy: number, ms: number, name?: string): Promise<void> => {
    const b = await phone.locator('#dpad').boundingBox();
    if (!b) throw new Error('brak joysticka');
    const c = { x: b.x + b.width / 2, y: b.y + b.height / 2 }, reach = b.width * 0.32, n = Math.hypot(ux, uy);
    await touch('touchStart', [{ ...c, id: 1 }]);
    for (let i = 1; i <= 4; i++) await touch('touchMove', [{ x: c.x + (ux / n) * reach * i / 4, y: c.y + (uy / n) * reach * i / 4, id: 1 }]);
    if (name) { await phone.waitForTimeout(200); await shot(phone, testInfo, name); await phone.waitForTimeout(Math.max(0, ms - 200)); } else await phone.waitForTimeout(ms);
    await touch('touchEnd', []);
    await phone.waitForTimeout(250);
  };

  // Na ekranie gry (render.ts: ekran = ((x−y)·tw/2, (x+y)·th/2)) prosto w górę = x−1 i y−1 (left + up), w prawo = x+1, y−1
  // (up + right), w dół = x+1, y+1 (right + down), w lewo = x−1, y+1 (down + left).
  const cases = [
    { name: 'gora', ux: 0, uy: -1, pair: ['left', 'up'], sx: -1, sy: -1 },
    { name: 'prawo', ux: 1, uy: 0, pair: ['up', 'right'], sx: 1, sy: -1 },
    { name: 'dol', ux: 0, uy: 1, pair: ['right', 'down'], sx: 1, sy: 1 },
    { name: 'lewo', ux: -1, uy: 0, pair: ['down', 'left'], sx: -1, sy: 1 },
  ] as const;
  for (const k of cases) {
    const sq = freeDiag(k.sx, k.sy, 4);
    if (!sq) throw new Error(`brak wolnego skosu na mapie (${k.name})`);
    await teleport(sq[0], sq[1]);
    sent.length = 0;
    // 600 ms: ~2,8 pola w każdej osi – mieści się w wolnym skosie 4 pól.
    await hold(k.ux, k.uy, 600, k.name === 'gora' ? 'telefon-joystick-8-gora' : undefined);
    const ds = moves().map((m) => m.dir ?? '?');
    expect(ds.length, `${k.name}: wychylenie ponawiane przy trzymaniu`).toBeGreaterThanOrEqual(4);
    const pair = [...k.pair].sort().join('+');
    expect(new Set(ds), `${k.name}: jeden wektor = suma pary ${pair}: ${ds.join(',')}`).toEqual(new Set([pair]));
    // Serwer: elf przeszedł po skosie mapy (obie współrzędne w stronę pary, prawie po równo).
    const p = await me();
    const dx = p.x - sq[0], dy = p.y - sq[1];
    expect(Math.sign(dx), `${k.name}: x (${dx}, ${dy})`).toBe(k.sx);
    expect(Math.sign(dy), `${k.name}: y (${dx}, ${dy})`).toBe(k.sy);
    expect(Math.abs(Math.abs(dx) - Math.abs(dy)), `${k.name}: po równo w obu osiach (${dx}, ${dy})`).toBeLessThanOrEqual(1);
    expect(Math.abs(dx) + Math.abs(dy), `${k.name}: przeszedł ≥ 4 pola`).toBeGreaterThanOrEqual(4);
  }

  // Skos telefonu (w dół-w prawo) dalej = jeden kierunek serwera ('right').
  {
    const sq = freeDiag(1, 1, 4);
    if (!sq) throw new Error('brak wolnego skosu na mapie');
    await teleport(sq[0], sq[1]);
    sent.length = 0;
    await hold(1, 1, 700);
    expect(new Set(moves().map((m) => m.dir))).toEqual(new Set(['right']));
  }

  // Ściana nad elfem: w górę na ekranie = left + up; składowa 'up' oparta o ścianę, elf ślizga się wzdłuż niej w lewo.
  const wall = wallAbove(4, new Set());
  if (!wall) throw new Error('brak ściany na mapie');
  await teleport(wall[0], wall[1]);
  sent.length = 0;
  await hold(0, -1, 600);
  const ds = moves().map((m) => m.dir ?? '?');
  expect(new Set(ds), `wektor w ścianę: ${ds.join(',')}`).toEqual(new Set(['left+up']));
  const p = await me();
  expect(p.y, 'ściana: y bez zmian').toBe(wall[1]);
  expect(wall[0] - p.x, 'ściana: ślizg wzdłuż niej (left)').toBeGreaterThanOrEqual(2);

  expect(errors, 'błędy w przeglądarce').toEqual([]);
  expect(await serverErrors(request, since), 'błędy w logu serwera').toEqual([]);
  await ctx.close();
  await admin(request, { cmd: 'reset' });
});

const SMALL = [[320, 568], [360, 640], [375, 667]] as const;

type Box = { x: number; y: number; width: number; height: number };

const overlap = (a: Box, b: Box): boolean => a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;

/** Najmniejszy rozmiar fontu widocznego tekstu w `root` (z opisem elementu). */
async function minFont(page: Page, root: string): Promise<{ px: number; el: string }> {
  return page.evaluate((sel) => {
    let best = { px: Infinity, el: '' };
    const r = document.querySelector(sel);
    if (!r) return best;
    const walk = document.createTreeWalker(r, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const el = n.parentElement;
      if (!el || !(n.textContent ?? '').trim()) continue;
      const b = el.getBoundingClientRect();
      if (b.width === 0 || b.height === 0 || getComputedStyle(el).visibility === 'hidden') continue;
      const px = parseFloat(getComputedStyle(el).fontSize);
      if (px < best.px) best = { px, el: `${el.tagName.toLowerCase()}#${el.id} „${(n.textContent ?? '').trim().slice(0, 20)}”` };
    }
    return best;
  }, root);
}

test('telefon: małe telefony w pionie i poziomie – czytelnie, duże kontrolki, nic nie wystaje', async ({ browser, request }, testInfo) => {
  const since = Date.now();
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });
  await admin(request, { cmd: 'add_bot' });
  const ctx = await browser.newContext({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const phone = await ctx.newPage();
  collectErrors(phone, 'telefon', errors);
  await phone.goto('/join');
  await expect(phone.locator('#colors button').first()).toBeVisible();

  // Profil: podpowiedź „obróć telefon” tylko w pionie (bez wymuszania orientacji).
  for (const [w, h] of SMALL) {
    for (const [name, vw, vh] of [['pion', w, h], ['poziom', h, w]] as const) {
      await phone.setViewportSize({ width: vw, height: vh });
      await phone.waitForTimeout(150);
      await expect(phone.locator('#rotHint'), `podpowiedź obrotu (${vw}×${vh})`).toBeVisible({ visible: name === 'pion' });
      const f = await minFont(phone, 'body');
      expect(f.px, `profil ${vw}×${vh}: tekst ≥ 14 px (${f.el})`).toBeGreaterThanOrEqual(14);
      expect((await overflow(phone)).x, `profil ${vw}×${vh}: nic nie wystaje w bok`).toBe(0);
      await shot(phone, testInfo, `telefon-profil-${w}x${h}-${name}`);
    }
  }

  await phone.setViewportSize({ width: 320, height: 568 });
  await phone.locator('#nick').fill('Bardzo Długi Nick');
  await phone.locator('#colors button:not([disabled])').first().click();
  await phone.locator('#go').click();
  await expect(phone.locator('#dpad')).toBeVisible();
  await admin(request, { cmd: 'start' });
  await expect.poll(async () => (await adminState(request)).game.phase.id).toBe('dzien');
  await expect(phone.locator('#hInfo')).toContainText('cel');

  for (const [w, h] of SMALL) {
    for (const [name, vw, vh] of [['pion', w, h], ['poziom', h, w]] as const) {
      const tag = `${vw}×${vh}`;
      await phone.setViewportSize({ width: vw, height: vh });
      await phone.waitForTimeout(300);
      const box = async (sel: string): Promise<Box> => {
        const b = await phone.locator(sel).boundingBox();
        if (!b) throw new Error(`brak ${sel} (${tag})`);
        return b;
      };
      const head = await box('#head'), hint = await box('#hint'), stick = await box('#dpad'), act = await box('#act');
      for (const [n, b] of [['nagłówek', head], ['podpowiedź', hint], ['joystick', stick], ['AKCJA', act]] as const) {
        expect(b.x, `${n} w ekranie (${tag})`).toBeGreaterThanOrEqual(0);
        expect(b.y, `${n} w ekranie (${tag})`).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width, `${n} w ekranie (${tag})`).toBeLessThanOrEqual(vw);
        expect(b.y + b.height, `${n} w ekranie (${tag})`).toBeLessThanOrEqual(vh);
      }
      const pairs = [['nagłówek', head, 'joystick', stick], ['nagłówek', head, 'AKCJA', act], ['nagłówek', head, 'podpowiedź', hint],
        ['joystick', stick, 'AKCJA', act], ['podpowiedź', hint, 'joystick', stick], ['podpowiedź', hint, 'AKCJA', act]] as const;
      for (const [an, a, bn, b] of pairs) expect(overlap(a, b), `${an} nie nachodzi na: ${bn} (${tag})`).toBe(false);
      for (const [n, b] of [['joystick', stick], ['AKCJA', act]] as const) {
        expect(Math.min(b.width, b.height), `${n} ≥ 64 px (${tag})`).toBeGreaterThanOrEqual(64);
      }
      expect(stick.width, `joystick duży (${tag})`).toBeGreaterThanOrEqual(name === 'poziom' ? 180 : 140);
      expect(Math.min(act.width, act.height), `AKCJA duża (${tag})`).toBeGreaterThanOrEqual(name === 'poziom' ? 120 : 96);
      expect(stick.x + stick.width, `joystick na lewo od AKCJI (${tag})`).toBeLessThanOrEqual(act.x);
      const f = await minFont(phone, '#s-game');
      expect(f.px, `tekst ≥ 14 px (${tag}: ${f.el})`).toBeGreaterThanOrEqual(14);
      expect(await overflow(phone), `strona nie przewija się (${tag})`).toEqual({ x: 0, y: 0 });
      // Nagłówek: tytuł fazy w całości, informacja mieści się albo jest ucięta wielokropkiem.
      const hd = await phone.evaluate(() => {
        const fits = (id: string): boolean => { const el = document.getElementById(id); return !!el && el.scrollWidth <= el.clientWidth + 1; };
        const info = document.getElementById('hInfo');
        const cs = info ? getComputedStyle(info) : null;
        return { phase: fits('hPhase'), info: fits('hInfo') || cs?.textOverflow === 'ellipsis', infoH: info?.getBoundingClientRect().height ?? 0,
          lh: cs ? parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2 : 0 };
      });
      expect(hd.phase, `tytuł fazy w całości (${tag})`).toBe(true);
      expect(hd.info, `informacja mieści się albo ma wielokropek (${tag})`).toBe(true);
      if (name === 'poziom') {
        expect(head.height, `nagłówek w jednej cienkiej linii (${tag})`).toBeLessThanOrEqual(40);
        expect(stick.x + stick.width / 2, `joystick pod lewym kciukiem (${tag})`).toBeLessThan(vw * 0.35);
        expect(act.x + act.width / 2, `AKCJA pod prawym kciukiem (${tag})`).toBeGreaterThan(vw * 0.72);
      } else {
        expect(hd.infoH, `informacja najwyżej w 2 liniach (${tag})`).toBeLessThanOrEqual(hd.lh * 2 + 2);
      }
      await shot(phone, testInfo, `telefon-maly-${w}x${h}-${name}`);
    }
  }

  expect(errors, 'błędy w przeglądarce').toEqual([]);
  expect(await serverErrors(request, since), 'błędy w logu serwera').toEqual([]);
  await ctx.close();
  await admin(request, { cmd: 'reset' });
});
