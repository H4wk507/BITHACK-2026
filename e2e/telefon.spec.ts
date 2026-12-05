// E2E telefonu: minigierka przy prawdziwym serwerze. Obrót ekranu w trakcie (minigierka ma sensowny rozmiar, strona się
// nie przewija), a po sukcesie krótki błysk „✔ GOTOWE!”, potem krzyżak – nigdy oba naraz i bez mignięcia minigierki
// ani krzyżaka pomiędzy. Zrzuty: test-results/zrzuty/telefon-minigierka-*.png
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

test('minigierka: obrót ekranu, potem „✔ GOTOWE!” i krzyżak – bez mignięcia', async ({ browser, request }, testInfo) => {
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
  expect(n, 'kafelki z liczbami').toBeGreaterThanOrEqual(6);
  for (let v = 1; v <= n; v++) {
    const b = await phone.locator(`#mgRoot button[data-v="${v}"]:not([data-decoy])`).boundingBox();
    if (!b) throw new Error(`brak kafelka ${v}`);
    await phone.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await phone.waitForTimeout(60);
  }
  await expect(phone.locator('#mgOk')).toBeVisible();
  await expect(phone.locator('#mgOk')).toContainText('GOTOWE');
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
