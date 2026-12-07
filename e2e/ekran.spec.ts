// E2E ekranu gry: komunikaty radia (toasty) czytelne z 3 m – duża czcionka, ikona typu, wjazd z boku,
// limit naraz, bez nachodzenia na HUD i panel fazy, płynne zniknięcie. Zrzuty: test-results/zrzuty/ekran-komunikaty*.png
import { test, expect, type Locator, type Page } from '@playwright/test';
import { admin, adminState, collectErrors, serverErrors, shot } from './util.ts';
import type { Hud, Panel, Toast } from '../src/shared/screens.ts';
import type { HostState } from '../src/shared/protocol.ts';

const MIN_TOAST_PX = 20; // przy 1280×720 (na TV 1080p rośnie, clamp w host.html); komunikaty radia: mniejsze, za to szersze (decyzja 2026-12-07-mniejsze-komunikaty)

type Box = { x: number; y: number; width: number; height: number };
const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

async function fontPx(loc: Locator): Promise<number> {
  return loc.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
}

async function box(loc: Locator): Promise<Box> {
  const b = await loc.boundingBox();
  if (!b) throw new Error('element niewidoczny');
  return b;
}

/** Komunikaty widoczne dla widza: bez tych, które właśnie zjeżdżają albo się nie zmieściły. */
const liveToasts = (page: Page): Locator => page.locator('#toasts .toast:not(.out):not(.over)');

test('komunikat radia z serwera: duży, z ikoną, wjeżdża z boku i znika po czasie', async ({ page, request }, testInfo) => {
  const since = Date.now();
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });
  await admin(request, { cmd: 'add_bot' });
  await admin(request, { cmd: 'add_bot' });

  collectErrors(page, 'ekran', errors);
  await page.goto('/host');
  await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');

  await admin(request, { cmd: 'start' });
  await expect.poll(async () => (await adminState(request)).game.phase.id).toBe('dzien');

  const toast = liveToasts(page).first();
  await expect(toast).toBeVisible();
  await expect(toast).toContainText('Dzień 1/4');
  await expect(toast).toHaveClass(/\binfo\b/);
  // Ikona typu = pikselowa ikona (obrazek z /assets/icons), nie emoji.
  await expect(toast.locator('.ico .px-ico--radio')).toBeVisible();
  await expect(toast.locator('.ico')).toHaveText('');
  expect(await fontPx(toast), 'czcionka komunikatu czytelna z 3 m').toBeGreaterThanOrEqual(MIN_TOAST_PX);

  // Wjazd z boku: zaraz po pojawieniu się element jest przesunięty w lewo, po animacji stoi przy lewej krawędzi.
  const anim = await toast.evaluate((el) => getComputedStyle(el).animationName);
  expect(anim).toBe('toastIn');
  await page.waitForTimeout(600);
  const b = await box(toast);
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(overlaps(b, await box(page.locator('#hud'))), 'komunikat nie zasłania HUD-u').toBe(false);
  await shot(page, testInfo, 'ekran-komunikat-dzien');

  // W trakcie partii na ekranie gry nie ma ani jednego emoji / symbolu z fontu systemowego – tylko ikony pikselowe.
  const emoji = await page.evaluate(() => {
    const re = /[\p{Extended_Pictographic}\u2605\u2713\u2714\uFE0F]/u;
    return [...document.querySelectorAll('body *')].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && re.test(n.textContent ?? '')))
      .map((el) => `${el.id || el.className}: ${el.textContent ?? ''}`.slice(0, 80));
  });
  expect(emoji, 'emoji w DOM ekranu gry').toEqual([]);
  expect(await page.locator('#toasts .px-ico, #soundHint .px-ico, aside .px-ico').count(), 'ikony pikselowe zamiast emoji').toBeGreaterThanOrEqual(2);

  // Serwer trzyma komunikat 6 s – potem zjeżdża (klasa .out) i znika z DOM.
  await expect(page.locator('#toasts .toast')).toHaveCount(0, { timeout: 12_000 });

  expect(errors, 'błędy w przeglądarce').toEqual([]);
  expect(await serverErrors(request, since), 'błędy w logu serwera').toEqual([]);
  await admin(request, { cmd: 'reset' });
});

test('komunikaty radia: ikony typów, najwyżej 3 naraz, nie nachodzą na HUD ani panel, płynnie znikają', async ({ page, request }, testInfo) => {
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });

  // Serwer w grze wysyła na razie tylko „info”: dokładamy komunikaty wszystkich typów do prawdziwych stanów z serwera.
  let extra: Toast[] = [];
  await page.routeWebSocket('**/ws', (ws) => {
    const server = ws.connectToServer();
    server.onMessage((m) => {
      if (typeof m !== 'string') { ws.send(m); return; }
      const msg = JSON.parse(m) as { t?: string; state?: { toasts?: Toast[] } };
      if (msg.t === 'state' && msg.state) { msg.state.toasts = [...(msg.state.toasts ?? []), ...extra]; ws.send(JSON.stringify(msg)); }
      else ws.send(m);
    });
  });

  collectErrors(page, 'ekran', errors);
  await page.goto('/host');
  await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');

  const five: Toast[] = [
    { id: 9001, text: 'Stary komunikat, który już się nie mieści', tone: 'info' },
    { id: 9002, text: 'Drugi stary komunikat', tone: 'info' },
    { id: 9003, text: '[[pogoda_zamiec]] Radio Elfów: zaczyna padać śnieg', tone: 'info' },
    { id: 9004, text: 'Uwaga! Lód na jeziorze pęka', tone: 'warn' },
    { id: 9005, text: 'Brawo! Norma wyrobiona w 80%', tone: 'good' },
  ];

  // Poczekalnia: zasady w małym okienku w rogu (decyzja 2026-12-07-poczekalnia-plansza-na-zywo) – mieszczą się
  // 3 najnowsze komunikaty, jak w trakcie dnia, i żaden nie wchodzi na okienko.
  extra = five;
  await expect(liveToasts(page)).toHaveCount(3);
  await expect(liveToasts(page).last()).toContainText('Norma wyrobiona');
  await expect(page.locator('#center')).toBeVisible();
  await page.waitForTimeout(600);
  for (const tb of await Promise.all((await liveToasts(page).all()).map(box))) expect(overlaps(tb, await box(page.locator('#center'))), 'komunikat na panelu fazy').toBe(false);
  // „Przewiązane kokardką”: każdy typ ma jednolitą ramkę (lewa krawędź jak reszta, bez kolorowego paska), po lewej
  // czerwoną wstęgę z kokardą na środku wysokości, a kwadracik z ikoną typu po prawej, za tekstem.
  for (const el of await liveToasts(page).all()) {
    const st = await el.evaluate((d) => {
      const c = getComputedStyle(d), r = d.getBoundingClientRect();
      const ico = d.querySelector('.ico')!.getBoundingClientRect(), txt = d.querySelector('.txt')!.getBoundingClientRect();
      return { left: [c.borderLeftWidth, c.borderLeftColor], top: [c.borderTopWidth, c.borderTopColor], img: c.backgroundImage,
        pos: c.backgroundPositionY.split(',')[0]?.trim() ?? '', bow: parseFloat(c.backgroundSize), icoLeft: ico.left, txtLeft: txt.left, txtRight: txt.right, x: r.left };
    });
    expect(st.left, 'lewa krawędź jak reszta ramki').toEqual(st.top);
    expect(st.img, 'kokarda w komunikacie').toContain('kokarda.png');
    expect(st.img, 'czerwona wstęga pod kokardą').toMatch(/linear-gradient\(90deg, rgb\(122, 31, 25\).*rgb\(200, 55, 45\)/);
    expect(st.pos, 'kokarda na środku wysokości').toBe('50%');
    expect(st.bow % 16, 'kokarda w całkowitej skali (ostre piksele)').toBe(0);
    expect(st.txtLeft - st.x, 'tekst za kokardą').toBeGreaterThan(st.bow);
    expect(st.icoLeft, 'ikona typu po prawej, za tekstem').toBeGreaterThanOrEqual(st.txtRight);
  }
  await shot(page, testInfo, 'ekran-komunikaty-poczekalnia');
  extra = [];
  await expect(page.locator('#toasts .toast')).toHaveCount(0, { timeout: 3000 });

  // Partia (boty): bez panelu na środku – widać 3 najnowsze, starsze odpadają.
  await admin(request, { cmd: 'add_bot' });
  await admin(request, { cmd: 'add_bot' });
  await admin(request, { cmd: 'start' });
  await expect.poll(async () => (await adminState(request)).game.phase.id).toBe('dzien');
  extra = five.map((t) => ({ ...t, id: t.id + 100 }));
  await expect(liveToasts(page)).toHaveCount(3);
  await expect(page.locator('#toasts .toast')).toHaveCount(3);
  await expect(liveToasts(page).last()).toContainText('Norma wyrobiona'); // najnowszy na dole
  await expect(page.locator('#toasts')).not.toContainText('Stary komunikat');

  const icons = { info: 'radio', warn: 'uwaga', good: 'ok' } as const;
  for (const tone of ['info', 'warn', 'good'] as const) {
    const t = page.locator(`#toasts .toast.${tone}`);
    await expect(t).toBeVisible();
    await expect(t.locator(`.ico .px-ico--${icons[tone]}`)).toBeVisible();
    await expect(t.locator('.ico')).toHaveText('');
    expect(await fontPx(t), `czcionka komunikatu ${tone}`).toBeGreaterThanOrEqual(MIN_TOAST_PX);
  }
  // Token ikony z serwera ([[id]]) w tekście komunikatu = pikselowa ikona, a nie surowy tekst.
  const withToken = page.locator('#toasts .toast[data-id="9103"] .txt');
  await expect(withToken.locator('.px-ico--pogoda_zamiec')).toBeVisible();
  await expect(withToken).toHaveText('Radio Elfów: zaczyna padać śnieg');
  await page.waitForTimeout(600); // koniec animacji wjazdu

  // Bez nachodzenia: na siebie, na HUD i na panel fazy (jeśli widoczny).
  const boxes = await Promise.all((await liveToasts(page).all()).map(box));
  const hud = await box(page.locator('#hud'));
  const center = (await page.locator('#center').isVisible()) ? await box(page.locator('#center')) : null;
  boxes.forEach((b, i) => {
    expect(overlaps(b, hud), `komunikat ${i} na HUD-zie`).toBe(false);
    if (center) expect(overlaps(b, center), `komunikat ${i} na panelu fazy`).toBe(false);
    const next = boxes[i + 1];
    if (next) expect(overlaps(b, next), `komunikaty ${i} i ${i + 1} na sobie`).toBe(false);
  });
  await shot(page, testInfo, 'ekran-komunikaty');

  // Płynne zniknięcie: komunikat zjeżdża w bok (animacja toastOut), a dopiero potem znika z DOM.
  extra = extra.filter((t) => t.id !== 9103);
  const leaving = page.locator('#toasts .toast[data-id="9103"]');
  await expect(leaving).toHaveClass(/\bout\b/);
  expect(await leaving.evaluate((el) => getComputedStyle(el).animationName)).toBe('toastOut');
  await expect(leaving).toHaveCount(0, { timeout: 3000 });
  // Na zwolnione miejsce wjeżdża starszy komunikat, który wcześniej się nie mieścił w limicie.
  await expect(liveToasts(page)).toHaveCount(3);
  await expect(liveToasts(page).first()).toContainText('Drugi stary komunikat');

  // Bez dołożonych zostaje „Dzień 1/4” z serwera – znika po swoich 6 s.
  extra = [];
  await expect(page.locator('#toasts .toast')).toHaveCount(0, { timeout: 12_000 });
  expect(errors, 'błędy w przeglądarce').toEqual([]);
  await admin(request, { cmd: 'reset' });
});

// Komunikaty tak szerokie jak tekst (zawijają się dopiero, gdy brak miejsca), półprzezroczyste tło, tekst w pełni kryjący, starsze bledną.
for (const vp of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }]) {
  test(`komunikaty radia ${vp.width}×${vp.height}: półprzezroczyste, w jednej linii, bez nachodzenia`, async ({ page, request }, testInfo) => {
    const errors: string[] = [];
    await admin(request, { cmd: 'reset' });
    await page.setViewportSize(vp);
    await page.emulateMedia({ reducedMotion: 'reduce' }); // bez animacji wjazdu i bez cząstek pogody na canvasie
    let extra: Toast[] = [];
    await page.routeWebSocket('**/ws', (ws) => {
      const server = ws.connectToServer();
      server.onMessage((m) => {
        if (typeof m !== 'string') { ws.send(m); return; }
        const msg = JSON.parse(m) as { t?: string; state?: { toasts?: Toast[] } };
        if (msg.t === 'state' && msg.state) { msg.state.toasts = [...extra]; ws.send(JSON.stringify(msg)); }
        else ws.send(m);
      });
    });
    collectErrors(page, 'ekran', errors);
    await page.goto('/host');
    await admin(request, { cmd: 'add_bot' });
    await admin(request, { cmd: 'add_bot' });
    await admin(request, { cmd: 'start' });
    await expect.poll(async () => (await adminState(request)).game.phase.id).toBe('dzien');
    extra = [
      { id: 9301, text: '[[pogoda_zamiec]] Radio Elfów: zaczyna padać śnieg', tone: 'info' },
      { id: 9302, text: 'Uwaga! Lód na jeziorze pęka', tone: 'warn' },
      { id: 9303, text: 'Brawo! Norma wyrobiona w 80%', tone: 'good' },
    ];
    await expect(liveToasts(page)).toHaveCount(3);
    await page.waitForTimeout(300);

    // Tło półprzezroczyste (70–80% u najnowszego, starsze bardziej), tekst i element w pełni kryjące, czcionka jak była.
    const looks = await liveToasts(page).evaluateAll((els) => els.map((el) => {
      const cs = getComputedStyle(el);
      const alpha = (c: string): number => {
        const m = /[\d.]+(?=\)$)/.exec(c.replace(/\s/g, ''));
        return c.includes('/') || c.startsWith('rgba') ? Number(m?.[0] ?? 1) : 1;
      };
      const txt = el.querySelector('.txt');
      return { bg: alpha(cs.backgroundColor), ink: alpha(cs.color), opacity: Number(cs.opacity), txt: txt ? Number(getComputedStyle(txt).opacity) : 0, font: parseFloat(cs.fontSize) };
    }));
    const newest = looks[looks.length - 1], oldest = looks[0];
    if (!newest || !oldest) throw new Error('brak komunikatów');
    expect(newest.bg, 'tło najnowszego komunikatu półprzezroczyste').toBeGreaterThanOrEqual(0.7);
    expect(newest.bg).toBeLessThanOrEqual(0.8);
    expect(oldest.bg, 'starszy komunikat bledszy').toBeLessThan(newest.bg);
    for (const l of looks) {
      expect(l.bg, 'tło na tyle ciemne, że jasny tekst czytelny na śniegu').toBeGreaterThanOrEqual(0.65);
      expect([l.ink, l.opacity, l.txt], 'tekst w pełni kryjący').toEqual([1, 1, 1]);
      expect(l.font, 'czcionka czytelna z 3 m').toBeGreaterThanOrEqual(MIN_TOAST_PX);
    }

    // Bez zawijania, jeśli nie trzeba: krótkie komunikaty mieszczą się w jednej linii (wysokość tekstu = jedna linia).
    const boxes = await Promise.all((await liveToasts(page).all()).map(box));
    const lines = await liveToasts(page).evaluateAll((els) => els.map((el) => {
      const txt = el.querySelector('.txt')!;
      return Math.round(txt.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight));
    }));
    expect(lines, `${vp.width}: każdy komunikat w jednej linii`).toEqual([1, 1, 1]);
    boxes.forEach((b, i) => {
      const next = boxes[i + 1];
      if (next) expect(overlaps(b, next), `komunikaty ${i} i ${i + 1} na sobie`).toBe(false);
    });
    const first = boxes[0];
    if (first) expect(overlaps(first, await box(page.locator('#hud'))), 'komunikat na HUD-zie').toBe(false);
    await shot(page, testInfo, `ekran-komunikaty-${vp.width}`);

    extra = [];
    expect(errors, 'błędy w przeglądarce').toEqual([]);
    await admin(request, { cmd: 'reset' });
  });
}

test('kopiący elf: duży pikselowy kilof nad głową, spokojnie przełącza dwie pozy – widać z daleka, kto nie patrzy na TV', async ({ page, request }, testInfo) => {
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });

  // Jeden elf na stałym polu (spawn z mapy), bez pogody i bez spadających cząstek (prefers-reduced-motion):
  // na planszy rusza się wtedy tylko plakietka nad głową (ona animuje się zawsze – to sygnał w grze, nie ozdoba).
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let busy = false;
  let spawn: [number, number] = [0, 0];
  await page.routeWebSocket('**/ws', (ws) => {
    const server = ws.connectToServer();
    server.onMessage((m) => {
      if (typeof m !== 'string') { ws.send(m); return; }
      const msg = JSON.parse(m) as { t?: string; map?: { spawns?: [number, number][] }; state?: Record<string, unknown> };
      if (msg.t === 'world' && msg.map?.spawns?.length) spawn = msg.map.spawns.at(-1) ?? spawn;
      if (msg.t === 'state' && msg.state) {
        msg.state.weatherFx = 'none';
        msg.state.players = [{
          id: 'kopacz', nick: 'Kopacz', color: 'red', role: 'elf', slot: 0, x: spawn[0], y: spawn[1], facing: 'down',
          connected: true, isBot: false, rtt: null, carrySprite: null, badge: busy ? '[[kilof]]' : null, progress: null, lastActionAt: 0, lastBumpAt: 0,
        }];
        ws.send(JSON.stringify(msg));
      } else ws.send(m);
    });
  });

  collectErrors(page, 'ekran', errors);
  await page.goto('/host');
  await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');
  await page.addStyleTag({ content: '#center { display: none !important; }' }); // panel poczekalni zasłania elfa na zrzucie

  // Zdjęcia canvasa trzymane w przeglądarce; porównanie liczy ramkę zmienionych pikseli (w pikselach CSS).
  await page.evaluate(() => {
    const w = window as unknown as { snaps: Record<string, ImageData> };
    w.snaps = {};
  });
  const snap = (name: string) => page.evaluate((n) => {
    const c = document.getElementById('c') as HTMLCanvasElement;
    const w = window as unknown as { snaps: Record<string, ImageData> };
    w.snaps[n] = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
  }, name);
  const diff = (a: string, b: string) => page.evaluate(([na, nb]) => {
    const w = window as unknown as { snaps: Record<string, ImageData> };
    const A = w.snaps[na!]!, B = w.snaps[nb!]!;
    const dpr = A.width / (document.getElementById('c') as HTMLCanvasElement).getBoundingClientRect().width;
    let n = 0, x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
    for (let i = 0; i < A.data.length; i += 4) {
      if (Math.abs(A.data[i]! - B.data[i]!) + Math.abs(A.data[i + 1]! - B.data[i + 1]!) + Math.abs(A.data[i + 2]! - B.data[i + 2]!) < 30) continue;
      const px = (i / 4) % A.width, py = Math.floor(i / 4 / A.width);
      n++; x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py);
    }
    return { n, w: n ? (x1 - x0 + 1) / dpr : 0, h: n ? (y1 - y0 + 1) / dpr : 0, x0, y0, x1, y1 };
  }, [a, b] as const);

  await page.waitForTimeout(500);
  await snap('idle');
  busy = true;
  await page.waitForTimeout(500);
  await snap('busy1');
  await shot(page, testInfo, 'ekran-kopiacy-elf');
  // 16 klatek co ~70 ms (~1,1 s, kilka zmian pozy co 0,4 s).
  for (let i = 0; i < 16; i++) { await page.waitForTimeout(70); await snap(`tap${i}`); }

  const big = await diff('idle', 'busy1');
  expect(big.n, 'plakietka w ogóle się narysowała').toBeGreaterThan(200);
  expect(big.w, 'szerokość plakietki (px CSS)').toBeGreaterThanOrEqual(30);
  expect(big.h, 'wysokość plakietki (px CSS)').toBeGreaterThanOrEqual(30);

  // Nad głową jest pikselowy kilof (sprite icon.kilof), a nie pusty prostokąt / zastępnik: w narysowanych pikselach
  // (inne niż na planszy bez plakietki) są co najmniej 4 kolory ikony (kontur, żelazo, drewno).
  const colors = await page.evaluate(() => {
    const w = window as unknown as { snaps: Record<string, ImageData>; __normaLabels: { kind: string; text: string; x: number; y: number; w: number; h: number }[] };
    const r = w.__normaLabels.find((l) => l.kind === 'plakietka');
    const img = w.snaps['busy1'], idle = w.snaps['idle'];
    if (!r || !img || !idle) return { text: '', n: 0 };
    const seen = new Set<string>();
    for (let y = Math.max(0, Math.floor(r.y)); y < Math.min(img.height, r.y + r.h); y++) {
      for (let x = Math.max(0, Math.floor(r.x)); x < Math.min(img.width, r.x + r.w); x++) {
        const i = (y * img.width + x) * 4;
        if (img.data[i] === idle.data[i] && img.data[i + 1] === idle.data[i + 1] && img.data[i + 2] === idle.data[i + 2]) continue; // tło planszy
        seen.add(`${img.data[i]! >> 4},${img.data[i + 1]! >> 4},${img.data[i + 2]! >> 4}`);
      }
    }
    return { text: r.text, n: seen.size };
  });
  expect(colors.text).toBe('[[kilof]]');
  expect(colors.n, 'kolory kilofa na plakietce').toBeGreaterThanOrEqual(4);

  // Kilof nie lata: w każdej klatce plakietka wygląda jak jedna z DOKŁADNIE dwóch póz (uniesiony / uderzenie),
  // obie się pojawiają, a wszystko, co się zmienia, mieści się w zarezerwowanym prostokącie (__normaLabels, 2 px zapasu).
  const poses = await page.evaluate(() => {
    const w = window as unknown as { snaps: Record<string, ImageData>; __normaLabels: { kind: string; x: number; y: number; w: number; h: number }[] };
    const r = w.__normaLabels.find((l) => l.kind === 'plakietka');
    if (!r) return null;
    const x0 = Math.max(0, Math.floor(r.x) - 4), y0 = Math.max(0, Math.floor(r.y) - 4), x1 = Math.ceil(r.x + r.w) + 4, y1 = Math.ceil(r.y + r.h) + 4;
    const key = (img: ImageData) => {
      let h = 0;
      for (let y = y0; y < Math.min(img.height, y1); y++) for (let x = x0; x < Math.min(img.width, x1); x++) {
        const i = (y * img.width + x) * 4;
        h = (Math.imul(h, 31) + img.data[i]! * 65536 + img.data[i + 1]! * 256 + img.data[i + 2]!) | 0;
      }
      return h;
    };
    const keys = new Set<number>();
    for (let i = 0; i < 16; i++) keys.add(key(w.snaps[`tap${i}`]!));
    return { n: keys.size, box: r };
  });
  expect(poses, 'plakietka w rozkładzie napisów').not.toBeNull();
  expect(poses!.n, 'kilof przełącza dokładnie dwie pozy').toBe(2);
  let most = 0;
  for (let i = 0; i < 16; i++) {
    const d = await diff('busy1', `tap${i}`);
    most = Math.max(most, d.n);
    if (!d.n) continue;
    const box = poses!.box;
    expect(d.x0, 'zmiana w plakietce (lewo)').toBeGreaterThanOrEqual(box.x - 2);
    expect(d.y0, 'zmiana w plakietce (góra)').toBeGreaterThanOrEqual(box.y - 2);
    expect(d.x1, 'zmiana w plakietce (prawo)').toBeLessThanOrEqual(box.x + box.w + 2);
    expect(d.y1, 'zmiana w plakietce (dół)').toBeLessThanOrEqual(box.y + box.h + 2);
  }
  expect(most, 'plakietka się rusza (kilof zmienia pozę)').toBeGreaterThan(50);
  // Odłamki skały to ozdoba: przy reduced motion ich nie ma (kilof dalej zmienia pozy).
  expect(await page.evaluate(() => (window as unknown as { __normaChips: { n: number } }).__normaChips.n), 'odłamki przy reduced motion').toBe(0);

  // Koniec minigierki: plakietka znika, plansza wraca do stanu sprzed.
  busy = false;
  await page.waitForTimeout(500);
  await snap('after');
  expect((await diff('idle', 'after')).n, 'po minigierce nic nie zostaje nad głową').toBeLessThan(20);

  expect(errors, 'błędy w przeglądarce').toEqual([]);
  await admin(request, { cmd: 'reset' });
});

test('kopiący elf: przy każdym uderzeniu kilofa sypią się odłamki skały (przy grocie i przy wejściu do kopalni) i szybko znikają', async ({ page, request }, testInfo) => {
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  let pos: [number, number] = [0, 0];
  let spawn: [number, number] = [0, 0];
  let mine: { x: number; y: number; w: number; h: number } | null = null;
  await page.routeWebSocket('**/ws', (ws) => {
    const server = ws.connectToServer();
    server.onMessage((m) => {
      if (typeof m !== 'string') { ws.send(m); return; }
      const msg = JSON.parse(m) as { t?: string; map?: { spawns?: [number, number][]; objects?: { type: string; x: number; y: number; w: number; h: number }[] }; state?: Record<string, unknown> };
      if (msg.t === 'world' && msg.map) {
        spawn = msg.map.spawns?.at(-1) ?? spawn; pos = spawn;
        mine = msg.map.objects?.find((o) => o.type === 'kopalnia') ?? null;
      }
      if (msg.t === 'state' && msg.state) {
        msg.state.weatherFx = 'none';
        msg.state.players = [{
          id: 'kopacz', nick: 'Kopacz', color: 'red', role: 'elf', slot: 0, x: pos[0], y: pos[1], facing: 'down',
          connected: true, isBot: false, rtt: null, carrySprite: null, badge: '[[kilof]]', progress: null, lastActionAt: 0, lastBumpAt: 0,
        }];
        ws.send(JSON.stringify(msg));
      } else ws.send(m);
    });
  });
  collectErrors(page, 'ekran', errors);
  await page.goto('/host');
  await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');
  await page.addStyleTag({ content: '#center { display: none !important; }' });

  type Sample = { t: number; n: number; x0: number; y0: number; x1: number; y1: number; painted: number; badge: { x: number; y: number; w: number; h: number } | null };
  // Próbki po narysowaniu klatki: liczba odłamków, ich ramka i ile pikseli w ramce ma kolor odłamka (skała / kryształ).
  const sample = (ms: number) => page.evaluate((dur) => new Promise<Sample[]>((done) => {
    const w = window as unknown as { __normaChips: Omit<Sample, 'painted' | 'badge'>; __normaLabels: { kind: string; x: number; y: number; w: number; h: number }[] };
    const c = document.getElementById('c') as HTMLCanvasElement, g = c.getContext('2d')!;
    const COLORS = new Set(['155,173,183', '128,142,150', '95,205,228', '203,219,252']);
    const out: Sample[] = [], end = performance.now() + dur;
    const tick = (): void => {
      const ch = w.__normaChips;
      let painted = 0;
      if (ch.n > 0) {
        const d = g.getImageData(ch.x0, ch.y0, Math.max(1, ch.x1 - ch.x0), Math.max(1, ch.y1 - ch.y0)).data;
        for (let i = 0; i < d.length; i += 4) if (COLORS.has(`${d[i]},${d[i + 1]},${d[i + 2]}`)) painted++;
      }
      const b = w.__normaLabels.find((l) => l.kind === 'plakietka');
      out.push({ ...ch, painted, badge: b ? { x: b.x, y: b.y, w: b.w, h: b.h } : null });
      if (performance.now() < end) setTimeout(tick, 15); else done(out);
    };
    tick();
  }), ms);

  // 1) Elf z dala od kopalni: odłamki tylko przy grocie kilofa nad głową.
  await page.waitForTimeout(600);
  const far = await sample(1700);
  const hits = far.filter((s) => s.n > 0);
  expect(hits.length, 'odłamki się pojawiają').toBeGreaterThan(3);
  for (const s of hits) {
    expect(s.n, 'liczba odłamków (jedno uderzenie)').toBeGreaterThanOrEqual(1);
    expect(s.n).toBeLessThanOrEqual(6);
    // tylko w pozie „uderzenie” i najwyżej 0,35 s od jej początku
    expect(Math.floor(s.t / 400) % 2, 'odłamki w pozie uderzenia').toBe(1);
    expect(s.t % 400, 'odłamki znikają po ~0,35 s').toBeLessThan(360);
    expect(s.painted, 'odłamki widać na canvasie').toBeGreaterThan(0);
    // blisko grotu: ramka odłamków dotyka okolicy plakietki (do 1 wysokości plakietki obok)
    const b = s.badge!;
    expect(s.x1).toBeGreaterThan(b.x - b.h); expect(s.x0).toBeLessThan(b.x + b.w + b.h);
    expect(s.y1).toBeGreaterThan(b.y - b.h); expect(s.y0).toBeLessThan(b.y + b.h * 2);
  }
  expect(Math.max(...far.map((s) => s.n)), 'na początku uderzenia 3–6 odłamków').toBeGreaterThanOrEqual(3);
  // znikają: w każdym oknie 0,8 s są klatki bez odłamków
  expect(far.filter((s) => s.n === 0).length, 'klatki bez odłamków').toBeGreaterThan(far.length * 0.4);
  const firstHit = far.findIndex((s) => s.n > 0);
  const gone = far.findIndex((s, i) => i > firstHit && s.n === 0);
  expect(gone, 'odłamki znikają').toBeGreaterThan(firstHit);
  expect(far[gone]!.t - far[firstHit]!.t, 'odłamki znikają w ~0,4 s').toBeLessThan(450);
  // zrzut w trakcie uderzenia
  await page.waitForFunction(() => { const c = (window as unknown as { __normaChips: { n: number } }).__normaChips; return c.n >= 3; });
  await shot(page, testInfo, 'ekran-odlamki-grot');

  // 2) Elf przy kopalni: drugie źródło odłamków przy wejściu do sztolni (niżej niż plakietka, przy budynku).
  expect(mine, 'kopalnia na mapie').not.toBeNull();
  pos = [mine!.x - 1, mine!.y + 1];
  await page.waitForTimeout(600);
  const near = await sample(1700);
  const nearHits = near.filter((s) => s.n > 0);
  expect(Math.max(...near.map((s) => s.n)), 'odłamki z grotu i z wejścia').toBeGreaterThan(6);
  for (const s of nearHits) expect(s.n).toBeLessThanOrEqual(12);
  // ramka odłamków sięga wyraźnie poniżej plakietki (wejście do kopalni przy ziemi)
  expect(Math.max(...nearHits.map((s) => s.y1 - (s.badge!.y + s.badge!.h))), 'odłamki przy wejściu do kopalni').toBeGreaterThan(20);
  await page.waitForFunction(() => { const c = (window as unknown as { __normaChips: { n: number } }).__normaChips; return c.n >= 7; });
  await shot(page, testInfo, 'ekran-odlamki-kopalnia');

  expect(errors, 'błędy w przeglądarce').toEqual([]);
  await admin(request, { cmd: 'reset' });
});

type Inject = { hud: Hud | null; panel: Panel | null | undefined };

/** Ekran gry z podmienionym HUD-em i panelem (hud: null / panel: undefined = zostaw to, co przysłał serwer). */
async function hostWithInjected(page: Page, errors: string[]): Promise<Inject> {
  const inject: Inject = { hud: null, panel: undefined };
  await page.routeWebSocket('**/ws', (ws) => {
    const server = ws.connectToServer();
    server.onMessage((m) => {
      if (typeof m !== 'string') { ws.send(m); return; }
      const msg = JSON.parse(m) as { t?: string; state?: { hud?: Hud; panel?: Panel | null; lobby?: null } };
      if (msg.t === 'state' && msg.state) {
        if (inject.hud) msg.state.hud = inject.hud;
        if (inject.panel !== undefined) { msg.state.panel = inject.panel; msg.state.lobby = null; } // panel innej fazy: bez układu poczekalni
        ws.send(JSON.stringify(msg));
      } else ws.send(m);
    });
  });
  collectErrors(page, 'ekran', errors);
  await page.goto('/host');
  await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');
  return inject;
}

const dayHud = (stack: number, heat: number, last: boolean): Hud => ({
  subtitle: '',
  progress: `${last ? 4 : 2}/4`,
  meters: [
    { label: last ? 'CEL DNIA · ponad normę: Premia Mikołaja' : 'CEL DNIA · ponad normę: Drugi wagonik', value: stack, max: 15, text: `${stack}/12 [[prezent]]`,
      marks: [{ at: 12, label: 'NORMA' }, { at: 15, label: 'PONAD NORMĘ' }], tone: stack >= 12 ? 'good' : 'neutral' },
    { label: 'CIEPŁO', value: heat, max: 100, text: `${heat}/100`, marks: [], tone: heat > 0 ? 'warm' : 'cold' },
  ],
});

/** Rozwiń USTAWIENIA na dole paska (zwinięte, dopóki ktoś nie kliknie). */
async function openSettings(page: Page): Promise<void> {
  if (!(await page.locator('#settings').evaluate((d) => (d as HTMLDetailsElement).open))) await page.locator('#settings > summary').click();
}

/**
 * Pasek celu: klocek = prezent, wszystkie klocki tej samej całkowitej szerokości i w jednej linii, świeci tyle, ile jest prezentów;
 * każdy medal stoi dokładnie między klockiem progu a następnym (nie zasłania klocków), pasek kończy się równo z liczbą celu,
 * a podpis progu jest pod swoim medalem (albo dosunięty do końca paska).
 */
async function checkGoalBar(goal: Locator, want: { cells: number; lit: number; marks: number[] }): Promise<void> {
  const g = await goal.evaluate((root) => {
    const r = (el: Element | null | undefined): { l: number; r: number; t: number; b: number } => {
      const b = el?.getBoundingClientRect();
      return { l: b?.left ?? NaN, r: b?.right ?? NaN, t: b?.top ?? NaN, b: b?.bottom ?? NaN };
    };
    const bar = root.querySelector('.gbar');
    return {
      cells: [...root.querySelectorAll('.gbar .cell')].map(r), lit: root.querySelectorAll('.gbar .cell.on').length,
      meds: [...root.querySelectorAll('.gbar .med')].map(r), labels: [...root.querySelectorAll('.mlbls .mlbl')].map(r),
      bar: r(bar), last: r(bar?.lastElementChild), val: r(root.querySelector('.val')), name: r(root.querySelector('.name')),
      lines: { seg: parseFloat(getComputedStyle(root.querySelector('.gbar .seg') ?? root).borderTopWidth), med: parseFloat(getComputedStyle(root.querySelector('.gbar .med') ?? root).borderTopWidth) },
    };
  });
  expect(g.cells.length, 'klocek na każdy prezent').toBe(want.cells);
  expect(g.lit, 'świeci tyle klocków, ile prezentów na stosie').toBe(want.lit);
  const widths = [...new Set(g.cells.map((c) => +(c.r - c.l).toFixed(2)))];
  expect(widths, 'wszystkie klocki równej szerokości').toHaveLength(1);
  expect(Number.isInteger(widths[0]), `klocek ${widths[0]}px – całkowita szerokość (ostre przegródki)`).toBe(true);
  expect(new Set(g.cells.map((c) => c.t.toFixed(1))).size, 'klocki w jednej linii').toBe(1);
  g.cells.forEach((c, i) => { if (i > 0) expect(c.l, `klocek ${i + 1} za poprzednim`).toBeGreaterThan(g.cells[i - 1]!.r); });
  // Grube linie: przegródki między klockami i obrysy odcinków oraz medali co najmniej 4 px (czytelne z kanapy).
  const dividers = g.cells.slice(1).map((c, i) => c.l - g.cells[i]!.r).filter((d) => d < 20); // bez przerw na medal
  expect(Math.min(...dividers), `przegródki między klockami ${[...new Set(dividers)].join(', ')} px`).toBeGreaterThanOrEqual(4);
  expect(new Set(dividers.map((d) => d.toFixed(1))).size, 'przegródki równe').toBe(1);
  expect(g.lines.seg, 'obrys odcinka paska').toBeGreaterThanOrEqual(4);
  expect(g.lines.med, 'obrys medalu').toBeGreaterThanOrEqual(4);
  expect(g.meds.length).toBe(want.marks.length);
  want.marks.forEach((at, i) => {
    const m = g.meds[i]!, before = g.cells[at - 1], after = g.cells[at];
    if (before) expect(m.l, `medal ${at}: za klockiem nr ${at}`).toBeGreaterThanOrEqual(before.r);
    if (after) expect(m.r, `medal ${at}: przed klockiem nr ${at + 1}`).toBeLessThanOrEqual(after.l);
    const lb = g.labels[i]!, mid = (m.l + m.r) / 2, lmid = (lb.l + lb.r) / 2;
    const underMedal = Math.abs(lmid - mid) <= 2, atEnd = Math.abs(lb.r - g.bar.r) <= 1;
    expect(underMedal || atEnd, `podpis progu ${at} pod medalem (środek ${lmid.toFixed(0)} vs ${mid.toFixed(0)}) albo przy końcu paska`).toBe(true);
    expect(lb.t, `podpis progu ${at} pod paskiem`).toBeGreaterThanOrEqual(m.b);
  });
  expect(Math.abs(g.last.r - g.val.r), 'pasek kończy się równo z liczbą celu').toBeLessThanOrEqual(1);
  expect(Math.abs(g.bar.l - g.name.l), 'pasek zaczyna się równo z „CEL DNIA”').toBeLessThanOrEqual(1);
  expect(g.cells[0]!.l - g.bar.l, 'pierwszy klocek przy początku paska (reszta szerokości w marginesach medali)').toBeLessThanOrEqual(8);
}

const bg = (loc: Locator): Promise<string> => loc.evaluate((el) => getComputedStyle(el).backgroundColor);

test('HUD czytelny z 3 m: duży CEL DNIA z prezentem przy liczbie, pasek po prezencie z medalami NORMA / PONAD NORMĘ na progach, pierścień ciepła bez liczb', async ({ page, request }, testInfo) => {
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });
  const inject = await hostWithInjected(page, errors);
  inject.panel = null; // sama plansza i HUD, jak w dniu
  inject.hud = dayHud(9, 85, false);

  const goal = page.locator('#meters .meter').first();
  const heat = page.locator('#meters .meter').nth(1);
  await expect(goal.locator('.val')).toHaveText('9/12');
  await expect(page.locator('#center')).toBeHidden();
  // Prezent po prawej od liczby celu.
  const gift = goal.locator('.val .px-ico--prezent');
  await expect(gift).toBeVisible();
  const vb = await box(goal.locator('.val')), gb0 = await box(gift);
  expect(Math.abs(gb0.x + gb0.width - (vb.x + vb.width)), 'prezent na końcu, po prawej od „9/12”').toBeLessThanOrEqual(2);
  const numRight = await goal.locator('.val').evaluate((el) => {
    const r = document.createRange();
    r.selectNodeContents(el.firstChild ?? el);
    return r.getBoundingClientRect().right;
  });
  expect(gb0.x, 'prezent za liczbą, nie przed nią').toBeGreaterThanOrEqual(numRight - 1);
  // Nagroda za górną kreskę w drugiej linii podpisu – w całości, nie ucięta.
  const sub = goal.locator('.name .sub');
  await expect(sub).toHaveText('ponad normę: Drugi wagonik');
  expect(await sub.evaluate((el) => el.scrollWidth <= el.clientWidth), 'podpis nagrody ucięty').toBe(true);
  expect(await fontPx(goal.locator('.name')), '„CEL DNIA” większy niż nagroda pod nim').toBeGreaterThan(await fontPx(sub));
  // „CEL DNIA” 1,5 × tekst komunikatu (--fs-sm), zaokrąglone do siatki 4 px; prezent większy niż cyfry ułamka.
  const vw = page.viewportSize()?.width ?? 1280;
  const fsSm = Math.min(40, Math.max(20, Math.round((vw * 1.667) / 100 / 4) * 4));
  expect(await fontPx(goal.locator('.name')), '„CEL DNIA” 1,5 × większy').toBe(Math.round((fsSm * 1.5) / 4) * 4);
  expect(gb0.height, 'prezent większy niż cyfry „9/12”').toBeGreaterThan(await fontPx(goal.locator('.val')));
  expect(gb0.height % 16, 'prezent w skali całkowitej').toBe(0);
  expect(gb0.height, 'prezent co najmniej 48 px (×3)').toBeGreaterThanOrEqual(48);
  const labels = goal.locator('.mlbls .mlbl');
  const medals = goal.locator('.gbar .med');
  await expect(labels).toHaveText(['NORMA', 'PONAD NORMĘ']);
  // Postęp „2/4” obok nazwy fazy, w tym samym wierszu (czas pod spodem sprawdza test „HUD i komunikaty” w prawdziwym dniu).
  await expect(page.locator('#hProg')).toHaveText('2/4');
  const ph = await box(page.locator('#hPhase')), pr = await box(page.locator('#hProg'));
  expect(Math.abs(ph.y + ph.height - (pr.y + pr.height)), '1/4 w jednym wierszu z DZIEŃ').toBeLessThanOrEqual(2);
  expect(pr.x, '1/4 obok DZIEŃ').toBeGreaterThan(ph.x + ph.width);
  for (const l of await labels.all()) {
    await expect(l).toBeVisible();
    expect(await fontPx(l), 'podpis kreski czytelny').toBeGreaterThanOrEqual(14);
  }
  expect(await fontPx(goal.locator('.val')), 'liczba celu duża').toBeGreaterThanOrEqual(28);
  // Ciepło: sam pierścień z napisem CIEPŁO pod spodem – bez paska z kreskami i bez liczb.
  await expect(heat.locator('.track')).toHaveCount(0);
  await expect(heat.locator('.val')).toHaveCount(0);
  await expect(heat.locator('.name')).toHaveText('CIEPŁO');
  const ringBox = await box(heat.locator('canvas.ring')), heatName = await box(heat.locator('.name'));
  expect(heatName.y, 'napis CIEPŁO pod pierścieniem').toBeGreaterThanOrEqual(ringBox.y + ringBox.height - 1);

  // Podpisy nie nachodzą na siebie i nie wychodzą poza ramkę paska.
  const checkLabels = async (): Promise<void> => {
    const [a, b] = await Promise.all((await labels.all()).map(box));
    if (!a || !b) throw new Error('brak podpisów kresek');
    expect(overlaps(a, b), 'podpisy kresek na sobie').toBe(false);
    const gb = await box(goal);
    for (const l of [a, b]) {
      expect(l.x).toBeGreaterThanOrEqual(gb.x);
      expect(l.x + l.width).toBeLessThanOrEqual(gb.x + gb.width);
      expect(l.y).toBeGreaterThanOrEqual(gb.y);
      expect(l.y + l.height).toBeLessThanOrEqual(gb.y + gb.height);
    }
  };
  await checkLabels();
  await expect(medals, 'medale progów z liczbami').toHaveText(['12', '15']);
  await checkGoalBar(goal, { cells: 15, lit: 9, marks: [12, 15] });

  // Kolor pierścienia: piksel po prawej stronie (¼ obrotu od góry) – gorąco = czerwony, w środku płomień.
  const ringPx = (x: number, y: number): Promise<number[]> => heat.locator('canvas.ring').evaluate((cv, [px, py]) => {
    const d = (cv as HTMLCanvasElement).getContext('2d')?.getImageData(px ?? 0, py ?? 0, 1, 1).data;
    return d ? [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0] : [];
  }, [x, y]);
  const [hr, , hb] = await ringPx(28, 16);
  expect(hr ?? 0, 'ciepło 85%: pierścień czerwony').toBeGreaterThan(200);
  expect(hb ?? 255, 'ciepło 85%: pierścień czerwony').toBeLessThan(120);

  // Zwarty HUD: nie zabiera więcej niż 24% wysokości planszy (decyzja 2026-12-07-wiekszy-cel-dnia: większy „CEL DNIA” i prezent).
  const hud = await box(page.locator('#hud'));
  const stage = await box(page.locator('#stage'));
  expect(hud.y + hud.height, 'HUD zasłania planszę').toBeLessThanOrEqual(stage.height * 0.24);
  await shot(page, testInfo, 'ekran-hud-dzien');

  // Ostatni dzień: norma wyrobiona (ikona ok), ponad normę = Premia (w nazwie miernika); zimno = pusty pierścień ze śnieżynką.
  inject.hud = dayHud(13, 5, true);
  await expect(page.locator('#hProg')).toHaveText('4/4');
  await expect(sub).toHaveText('ponad normę: Premia Mikołaja');
  await expect(labels).toHaveText(['NORMA', 'PONAD NORMĘ']);
  await expect(medals.first().locator('.px-ico--ptaszek'), 'wyrobiona norma: medal z grubym kremowym ptaszkiem').toBeVisible();
  await expect(medals.first()).toHaveClass(/\bhit\b/);
  await expect(labels.first()).toHaveClass(/\bhit\b/);
  await expect(medals.nth(1), 'ponad normę jeszcze nie: liczba').toHaveText('15');
  await checkGoalBar(goal, { cells: 15, lit: 13, marks: [12, 15] });
  await expect(heat.locator('canvas.ring')).toHaveAttribute('data-fill', '5');
  const [cr, , cb] = await ringPx(18, 16);
  expect(cb ?? 0, 'zimno = śnieżynka w środku pierścienia').toBeGreaterThan(cr ?? 255);
  const [er, eg, eb] = await ringPx(28, 16);
  expect(Math.max(er ?? 255, eg ?? 255, eb ?? 255), 'zimno: pierścień prawie pusty (ciemny)').toBeLessThan(80);
  await checkLabels();
  await shot(page, testInfo, 'ekran-hud-ostatni-dzien');

  // Ponad normę z nawiązką (17 przy progu 15): oba medale osiągnięte (ptaszek, gwiazda), pasek dłuższy o odcinek jaśniejszego złota.
  inject.hud = { ...dayHud(17, 60, false), meters: dayHud(17, 60, false).meters.map((m, i) => (i === 0 ? { ...m, max: 17 } : m)) };
  await expect(goal.locator('.val')).toHaveText('17/12');
  await expect(medals.nth(1).locator('.px-ico--gwiazda'), 'ponad normę: medal z gwiazdą').toBeVisible();
  await expect(medals.nth(1)).toHaveClass(/\bgold\b/);
  await expect(goal.locator('.gbar .seg.over .cell'), 'nad górnym progiem: 2 klocki jaśniejszego złota').toHaveCount(2);
  await checkGoalBar(goal, { cells: 17, lit: 17, marks: [12, 15] });
  await checkLabels();
  await shot(page, testInfo, 'ekran-hud-ponad-norme');

  expect(errors, 'błędy w przeglądarce').toEqual([]);
});

// Równy HUD (skala: docs/decisions/tech/2026-12-06-skala-hud.md): ramki na jednej wysokości, wartości i podpisy na wspólnej
// linii bazowej, paski mierników na jednej osi, rozmiary pisma i odstępy na siatce 4 px, margines bezpieczny TV;
// komunikaty radia z tą samą skalą – równe wnętrza i odstępy, ikona typu przy pierwszej linii tekstu.
for (const vp of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }]) {
  test(`HUD i komunikaty ${vp.width}×${vp.height}: równe ramki, wspólne linie bazowe, siatka 4 px`, async ({ page, request }, testInfo) => {
    const errors: string[] = [];
    await admin(request, { cmd: 'reset' });
    await page.setViewportSize(vp);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const hud: Hud = { ...dayHud(9, 70, false), subtitle: '[[pogoda_mroz]] mróz' };
    const toasts: Toast[] = [
      // Za długi na jedną linię nawet na całej szerokości ekranu – tylko taki się zawija (krótkie zostają w jednej linii).
      { id: 9401, text: '[[pogoda_zamiec]] Radio Elfów: zaczyna padać śnieg, drogi do kopalni i kotłowni zasypane, a wiatr wieje coraz mocniej – trzymajcie się blisko pieca i nie zgubcie prezentów po drodze na stos', tone: 'info' },
      { id: 9402, text: 'Uwaga! Lód na jeziorze pęka', tone: 'warn' },
      { id: 9403, text: 'Brawo! Norma wyrobiona w 80%', tone: 'good' },
    ];
    let inject = false;
    await page.routeWebSocket('**/ws', (ws) => {
      const server = ws.connectToServer();
      server.onMessage((m) => {
        if (typeof m !== 'string') { ws.send(m); return; }
        const msg = JSON.parse(m) as { t?: string; state?: HostState };
        if (msg.t === 'state' && msg.state && inject) { msg.state.hud = hud; msg.state.panel = null; msg.state.toasts = toasts; ws.send(JSON.stringify(msg)); }
        else ws.send(m);
      });
    });
    collectErrors(page, 'ekran', errors);
    await page.goto('/host');
    await admin(request, { cmd: 'add_bot' });
    await admin(request, { cmd: 'add_bot' });
    await admin(request, { cmd: 'start' });
    await expect.poll(async () => (await adminState(request)).game.phase.id).toBe('dzien');
    inject = true;
    await expect(page.locator('#meters .meter .val').first()).toHaveText('9/12');
    await expect(liveToasts(page)).toHaveCount(3);
    await expect(page.locator('#hTimeBox')).toBeVisible();
    await expect(page.locator('#hPhase')).toHaveText('DZIEŃ');
    await expect(page.locator('#hTimeBox'), 'sam czas z budzikiem, bez napisu „czas”').toHaveText(/^\d:\d\d$/);
    await expect(page.locator('#hTimeBox .px-ico--budzik')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);

    // Ramki: po lewej dwie osobne – „DZIEŃ 2/4” nad budzikiem z czasem (równe), razem tak wysokie jak cel i ciepło obok.
    const frames = await Promise.all((await page.locator('#meters .meter').all()).map(box));
    expect(frames.length, 'mierniki: cel i ciepło').toBe(2);
    const f0 = frames[0]!;
    frames.forEach((f, i) => {
      expect(Math.abs(f.y - f0.y), `miernik ${i}: górna krawędź`).toBeLessThanOrEqual(1);
      expect(Math.abs(f.height - f0.height), `miernik ${i}: wysokość`).toBeLessThanOrEqual(1);
    });
    const pb0 = await box(page.locator('#hPhaseBox')), tb0 = await box(page.locator('#hTimeBox'));
    expect(tb0.y, 'czas pod dniem').toBeGreaterThan(pb0.y + pb0.height);
    expect(Math.abs(tb0.x - pb0.x) + Math.abs(tb0.width - pb0.width), 'ramki dnia i czasu tej samej szerokości, jedna pod drugą').toBeLessThanOrEqual(1);
    expect(Math.abs(tb0.height - pb0.height), 'ramki dnia i czasu tej samej wysokości').toBeLessThanOrEqual(1);
    expect(pb0.x + pb0.width, 'dzień i czas po lewej').toBeLessThan(f0.x);
    expect(Math.abs(pb0.y - f0.y), 'lewa kolumna: góra równo z miernikami').toBeLessThanOrEqual(1);
    expect(Math.abs(tb0.y + tb0.height - (f0.y + f0.height)), 'lewa kolumna: dół równo z miernikami').toBeLessThanOrEqual(1);
    await expect(page.locator('#hSub .px-ico--pogoda_mroz'), 'pogoda w ramce dnia').toBeVisible();
    // Budzik z czasem na środku swojej ramki (w poziomie i w pionie).
    const clk = await box(page.locator('#hTimeBox .px-ico--budzik')), tm = await box(page.locator('#hTime'));
    const midX = (Math.min(clk.x, tm.x) + Math.max(clk.x + clk.width, tm.x + tm.width)) / 2;
    expect(Math.abs(midX - (tb0.x + tb0.width / 2)), 'budzik i czas na środku ramki w poziomie').toBeLessThanOrEqual(3);
    expect(Math.abs(clk.y + clk.height / 2 - (tb0.y + tb0.height / 2)), 'budzik na środku ramki w pionie').toBeLessThanOrEqual(3);

    // Linie bazowe: zerowy znacznik inline-block na końcu ostatniej linii tekstu stoi na jej linii bazowej.
    const baselines = (sel: string): Promise<{ who: string; y: number }[]> => page.locator(sel).evaluateAll((els) => els.map((el) => {
      const probe = document.createElement('span');
      probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
      el.append(probe);
      const y = probe.getBoundingClientRect().top;
      probe.remove();
      return { who: `${el.id || el.className}: ${el.textContent ?? ''}`.slice(0, 40), y };
    }));
    const sameLine = (rows: { who: string; y: number }[], what: string, tol: number): void => {
      const ys = rows.map((r) => r.y);
      expect(Math.max(...ys) - Math.min(...ys), `${what}: ${rows.map((r) => `${r.who} @${r.y.toFixed(1)}`).join(' | ')}`).toBeLessThanOrEqual(tol);
    };
    // „DZIEŃ” i „2/4” na jednej linii bazowej; liczba celu i nagroda pod „CEL DNIA” – też.
    sameLine(await baselines('#hPhase, #hProg'), '„DZIEŃ 2/4” w jednym wierszu', 2);
    sameLine(await baselines('#meters .val, #meters .name .sub'), 'liczba celu i nagroda na jednej linii bazowej', 2);
    const bars = await Promise.all((await page.locator('#meters .gbar').all()).map(box));
    expect(bars.length, 'pasek tylko w celu dnia (ciepło to pierścień)').toBe(1);
    await expect(page.locator('#meters .track'), 'cel dnia bez starego paska z kreskami').toHaveCount(0);
    // Pierścień i ikony w skali całkowitej (ostre piksele): pierścień 32 px × n, ikony 16 px × n.
    const ring = await box(page.locator('#meters canvas.ring'));
    expect(ring.width % 32, `pierścień ${ring.width}px`).toBe(0);
    expect(ring.height, 'pierścień okrągły').toBe(ring.width);
    for (const md of await page.locator('#meters .med').all()) expect((await box(md)).width % 16, 'medal progu w skali 16 px').toBe(0);
    for (const sel of ['#hTimeBox .px-ico--budzik', '#meters .val .px-ico--prezent', '#hSub .px-ico']) {
      const ib = await box(page.locator(sel));
      expect(ib.width % 16, `${sel}: ${ib.width}px poza skalą 16 px`).toBe(0);
    }
    // Pasek celu (klocki równe, medale na progach, koniec równo z liczbą) i podpisy progów 4 px pod paskiem, w jednym rzędzie.
    await checkGoalBar(page.locator('#meters .meter').first(), { cells: 15, lit: 9, marks: [12, 15] });
    const gb = bars[0]!;
    const under = await Promise.all((await page.locator('#meters .mlbl').all()).map(box));
    expect(under.length).toBe(2);
    for (const m of under) expect(Math.abs(m.y - (gb.y + gb.height) - 4), 'podpis progu 4 px pod paskiem').toBeLessThanOrEqual(1);
    expect(overlaps(under[0]!, under[1]!), 'podpisy progów nie na sobie').toBe(false);

    // Skala: rozmiary pisma HUD-u i komunikatów to wielokrotności 4 px; wnętrza ramek też.
    const sizes = await page.locator('#hPhase, #hProg, #hSub, #hTime, #meters .name, #meters .name .sub, #meters .val, #meters .mlbl, #meters .med, #toasts .toast')
      .evaluateAll((els) => els.map((el) => ({ who: el.id || el.className, fs: parseFloat(getComputedStyle(el).fontSize) })));
    for (const s of sizes) expect(s.fs % 4, `${s.who}: ${s.fs}px poza siatką 4 px`).toBe(0);
    const pads = await page.locator('#hLeft > .box:visible, #meters .meter, #toasts .toast:not(.out)').evaluateAll((els) => els.map((el) => {
      const c = getComputedStyle(el);
      return { who: el.id || el.className, t: parseFloat(c.paddingTop), b: parseFloat(c.paddingBottom), r: parseFloat(c.paddingRight) };
    }));
    for (const p of pads) for (const v of [p.t, p.b, p.r]) expect(v % 4, `${p.who}: wnętrze ${v}px poza siatką 4 px`).toBe(0);

    // Margines bezpieczny TV (2,5% ekranu): HUD i komunikaty nie przy samej krawędzi.
    const hb = await box(page.locator('#hud'));
    expect(hb.x, 'HUD: margines z lewej').toBeGreaterThanOrEqual(vp.width * 0.025 - 1);
    expect(hb.y, 'HUD: margines z góry').toBeGreaterThanOrEqual(vp.height * 0.025 - 1);
    const tb = await box(page.locator('#toasts'));
    expect(tb.x, 'komunikaty: margines z lewej').toBeGreaterThanOrEqual(vp.width * 0.025 - 1);
    expect(vp.height - (tb.y + tb.height), 'komunikaty: margines z dołu').toBeGreaterThanOrEqual(vp.height * 0.025 - 1);

    // Komunikaty: równe wnętrza (góra = dół), równe odstępy między nimi, ikona = kwadrat o boku jednej linii przy pierwszej linii.
    const ts = await liveToasts(page).evaluateAll((els) => els.map((el) => {
      const c = getComputedStyle(el);
      const ico = el.querySelector('.ico')?.getBoundingClientRect(), txt = el.querySelector('.txt')?.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      return { y: r.top, h: r.height, pt: parseFloat(c.paddingTop), pb: parseFloat(c.paddingBottom), line: parseFloat(c.lineHeight),
        ico: ico ? { y: ico.top, w: ico.width, h: ico.height } : null, txtY: txt?.top ?? 0, lines: txt ? Math.round(txt.height / parseFloat(c.lineHeight)) : 0 };
    }));
    expect(ts.length).toBe(3);
    expect(ts.map((t) => t.lines >= 2), 'tylko za długi komunikat łamie się na kilka linii').toEqual([true, false, false]);
    const gaps: number[] = [];
    ts.forEach((t, i) => {
      expect(t.pt, `komunikat ${i}: wnętrze góra = dół`).toBe(t.pb);
      expect(t.line % 4, `komunikat ${i}: wysokość linii na siatce 4 px`).toBe(0);
      expect(t.ico, `komunikat ${i}: ikona`).not.toBeNull();
      expect(Math.abs(t.ico!.h - t.line), `komunikat ${i}: ikona wysoka na jedną linię`).toBeLessThanOrEqual(1);
      expect(Math.abs(t.ico!.w - t.ico!.h), `komunikat ${i}: ikona kwadratowa`).toBeLessThanOrEqual(1);
      expect(Math.abs(t.ico!.y - t.txtY), `komunikat ${i}: ikona przy pierwszej linii tekstu`).toBeLessThanOrEqual(1);
      const next = ts[i + 1];
      if (next) gaps.push(next.y - (t.y + t.h));
    });
    for (const g of gaps) expect(Math.abs(g - gaps[0]!), `równe odstępy między komunikatami (${gaps.join(', ')})`).toBeLessThanOrEqual(1);
    expect(gaps[0]! % 4, 'odstęp między komunikatami na siatce 4 px').toBe(0);
    await shot(page, testInfo, `ekran-hud-rowny-${vp.width}`);

    inject = false;
    expect(errors, 'błędy w przeglądarce').toEqual([]);
    await admin(request, { cmd: 'reset' });
  });
}

test('panele wieczoru/werdyktu/Wigilii: tabela z kolumnami dla Wigilii, zwykłe wiersze dla reszty', async ({ page, request }, testInfo) => {
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });
  const inject = await hostWithInjected(page, errors);

  // Wigilia (#102): nagłówek kolumn w liniach, wartości wierszy „prezenty · Złoty Kilof · Premia · razem”.
  inject.panel = {
    title: 'WIGILIA – WYNIKI',
    lines: ['prezenty · Złoty Kilof · Premia · razem'],
    rows: [
      { label: '1. Bartek', value: '9 · +2 · +1 · 12 pkt', color: 'red' },
      { label: '2. Ala', value: '8 · – · +1 · 9 pkt', color: 'blue' },
      { label: '3. Celina', value: '5 · – · +1 · 6 pkt', color: 'green' },
      { label: '4. Darek', value: '0 · – · – · 0 pkt', color: 'yellow' },
    ],
    footer: 'S = nowa partia',
  };
  const table = page.locator('#center table.tbl');
  await expect(table).toBeVisible();
  await expect(page.locator('#center h2')).toHaveText('WIGILIA – WYNIKI');
  await expect(table.locator('thead th')).toHaveCount(5);
  // Tabela mieści się w ramce panelu (kolumna „razem” nie wychodzi poza prawą krawędź) – także na dużym ekranie.
  for (const vp of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }]) {
    await page.setViewportSize(vp);
    await page.waitForTimeout(150);
    const fit = await page.evaluate(() => {
      const box = document.querySelector('#center .box')!.getBoundingClientRect();
      const t = document.querySelector('#center table.tbl')!.getBoundingClientRect();
      return { boxR: box.right, tR: t.right, vw: innerWidth };
    });
    expect(fit.tR, `tabela w ramce panelu przy ${vp.width}px`).toBeLessThanOrEqual(fit.boxR + 0.5);
    expect(fit.boxR, `panel na ekranie przy ${vp.width}px`).toBeLessThanOrEqual(fit.vw);
  }
  await expect(table.locator('thead th.num')).toHaveText(['prezenty', 'Złoty Kilof', 'Premia', 'razem']);
  await expect(table.locator('tbody tr')).toHaveCount(4);
  for (const tr of await table.locator('tbody tr').all()) await expect(tr.locator('td')).toHaveCount(5);
  await expect(page.locator('#center .line')).toHaveText(['S = nowa partia']); // nagłówek kolumn nie jako zwykła linia, bez „Worki ujawnione!”

  const rows = table.locator('tbody tr');
  const first = rows.first();
  await expect(first).toHaveClass(/\bfirst\b/);
  await expect(rows.nth(1)).not.toHaveClass(/\bfirst\b/);
  await expect(first.locator('td').first()).toContainText('1. Bartek');
  await expect(first.locator('td').last()).toHaveText('12 pkt');
  expect(await bg(first.locator('td').first()), 'pierwsze miejsce wyróżnione').not.toBe(await bg(rows.nth(1).locator('td').first()));
  for (const td of await first.locator('td.num').all()) expect(await td.evaluate((el) => getComputedStyle(el).textAlign)).toBe('right');
  expect(await fontPx(first.locator('td').last()), 'liczby w tabeli czytelne').toBeGreaterThanOrEqual(22);
  // Kolumna „razem” wyrównana do jednej prawej krawędzi, tabela mieści się w panelu.
  const rights = await Promise.all((await table.locator('tbody td.tot').all()).map(async (td) => { const b = await box(td); return Math.round(b.x + b.width); }));
  expect(new Set(rights).size).toBe(1);
  const tb = await box(table), cb = await box(page.locator('#centerBox'));
  expect(tb.x + tb.width).toBeLessThanOrEqual(cb.x + cb.width);
  await shot(page, testInfo, 'ekran-tabela-wigilia');

  // Werdykt: wiersze bez „ · ” – zwykły panel, bez tabeli.
  inject.panel = {
    title: 'WERDYKT · DZIEŃ 2/4',
    lines: ['Wydany: Ala. Oddaje wszystkie swoje prezenty!'],
    rows: [{ label: 'Głosy na wydanego', value: '3/3' }, { label: 'Celina', value: '−1 (zły głos)', color: 'green' }],
    footer: 'Głos na kogoś, kto dziś nic nie schował = kara.',
  };
  await expect(page.locator('#center h2')).toHaveText('WERDYKT · DZIEŃ 2/4');
  await expect(table).toHaveCount(0);
  await expect(page.locator('#center .rank')).toHaveCount(2);
  await shot(page, testInfo, 'ekran-tabela-werdykt');

  // Wieczór: liczby w wierszach, głosy w stopce – też zwykły panel.
  inject.panel = {
    title: 'WIECZÓR · DZIEŃ 2/4', lines: ['Ponad normę! Ulepszenie: Drugi wagonik.'],
    rows: [{ label: 'Stos', value: '15' }, { label: 'Norma', value: '12' }, { label: 'Ponad normę', value: '15' }], footer: 'Głosy: 1/3',
  };
  await expect(page.locator('#center .rank')).toHaveCount(3);
  await expect(table).toHaveCount(0);
  await shot(page, testInfo, 'ekran-tabela-wieczor');

  expect(errors, 'błędy w przeglądarce').toEqual([]);
});

type Cue = { cue: string; audible: boolean };

type Probe = { cues: Cue[]; ctxCount: number; sources: number };

/** Atrapa Web Audio w stronie: liczy konteksty i uruchomione źródła, zapisuje zdarzenia `norma:sound`. */
function installAudioStub(): void {
  const probe: Probe = { cues: [], ctxCount: 0, sources: 0 };
  Object.assign(window, { __probe: probe });
  window.addEventListener('norma:sound', (e) => { if (e instanceof CustomEvent) probe.cues.push(e.detail as Cue); });
  const param = (): object => ({ value: 0, setValueAtTime() { /* atrapa */ }, exponentialRampToValueAtTime() { /* atrapa */ } });
  const node = (extra: object = {}): object => ({ connect: (n: object) => n, disconnect() { /* atrapa */ }, ...extra });
  const source = (extra: object): object => node({ start() { probe.sources++; }, stop() { /* atrapa */ }, ...extra });
  class FakeAudioContext {
    sampleRate = 8000;
    destination = node();
    constructor() { probe.ctxCount++; }
    get currentTime(): number { return performance.now() / 1000; }
    resume(): Promise<void> { return Promise.resolve(); }
    createGain(): object { return node({ gain: param() }); }
    createOscillator(): object { return source({ type: 'square', frequency: param() }); }
    createBiquadFilter(): object { return node({ type: 'bandpass', Q: param(), frequency: param() }); }
    createBufferSource(): object { return source({ buffer: null }); }
    createBuffer(_c: number, len: number): object { return { getChannelData: () => new Float32Array(len) }; }
  }
  Object.defineProperty(window, 'AudioContext', { value: FakeAudioContext, configurable: true, writable: true });
}

const probe = (page: Page): Promise<Probe> => page.evaluate(() => (window as unknown as { __probe: Probe }).__probe);

const cuesOf = async (page: Page): Promise<string[]> => (await probe(page)).cues.filter((c) => c.audible).map((c) => c.cue);

test('dźwięk na ekranie gry: efekty z różnicy stanów, start po geście, M wycisza', async ({ page, request }, testInfo) => {
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });
  await admin(request, { cmd: 'add_bot' });

  // Podmiana stanu: każda wiadomość `state` z serwera przechodzi przez `patch`.
  let patch: (s: HostState) => void = () => undefined;
  await page.routeWebSocket('**/ws', (ws) => {
    const server = ws.connectToServer();
    server.onMessage((m) => {
      if (typeof m !== 'string') { ws.send(m); return; }
      const msg = JSON.parse(m) as { t?: string; state?: HostState };
      if (msg.t === 'state' && msg.state) { patch(msg.state); ws.send(JSON.stringify(msg)); }
      else ws.send(m);
    });
  });
  await page.addInitScript(installAudioStub);

  collectErrors(page, 'ekran', errors);
  const musicReqs: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/assets/music/')) musicReqs.push(r.url()); });
  await page.goto('/host');
  await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');

  // Przed gestem: przycisk z samą ikoną przekreślonego głośnika (bez napisu), brak AudioContext, efekty nie grają.
  const btn = page.locator('#soundHint');
  await expect(btn).toHaveText('');
  await expect(btn.locator('.px-ico--wycisz')).toBeVisible();
  await expect(btn).toHaveAttribute('aria-label', 'Włącz dźwięk (M)');
  const bb = await box(btn);
  expect(Math.min(bb.width, bb.height), 'przycisk dźwięku ≥ 44 px').toBeGreaterThanOrEqual(44);
  await shot(page, testInfo, 'ekran-dzwiek-podpowiedz');
  patch = (s) => { s.toasts.push({ id: 7001, text: 'Uwaga! Lód pęka', tone: 'warn' }); };
  await expect.poll(async () => (await probe(page)).cues.length).toBeGreaterThan(0);
  expect(await probe(page)).toMatchObject({ ctxCount: 0, sources: 0, cues: [{ cue: 'alarm', audible: false }] });

  expect(musicReqs, 'plik muzyki (12 MB) nie jest pobierany przed gestem').toEqual([]);

  // Gest (kliknięcie) odblokowuje dźwięk: ikona głośnika z falami, gra cicha muzyka w tle.
  await page.mouse.click(400, 400);
  await expect(btn.locator('.px-ico--glosnik')).toBeVisible();
  await expect(btn).toHaveAttribute('aria-label', 'Wycisz (M)');
  expect((await probe(page)).ctxCount).toBe(1);
  await expect.poll(async () => (await probe(page)).sources, 'muzyka w tle').toBeGreaterThan(0);
  await expect.poll(() => musicReqs.length, 'muzyka z pliku pobrana po geście').toBe(1);

  // Suwak „Muzyka” rządzi całą muzyką: 0% = melodia stoi (żadnych nowych dźwięków), powrót = gra dalej.
  await openSettings(page);
  const volume = page.locator('#musicVolume');
  await volume.fill('0');
  await expect(page.locator('#musicVolumeVal')).toHaveText('0%');
  await page.waitForTimeout(500); // nuty zaplanowane z wyprzedzeniem dogrywają
  const quiet = (await probe(page)).sources;
  await page.waitForTimeout(500);
  expect((await probe(page)).sources, 'suwak na 0%: muzyka nie gra').toBe(quiet);
  await volume.fill('50');
  await expect.poll(async () => (await probe(page)).sources, 'suwak z powrotem: muzyka gra').toBeGreaterThan(quiet);

  // Każde zdarzenie w stanie = swój efekt.
  const expectCue = async (cue: string, p: (s: HostState) => void): Promise<void> => {
    const before = (await probe(page)).sources;
    patch = p;
    await expect.poll(() => cuesOf(page), cue).toContain(cue);
    expect((await probe(page)).sources, `${cue} uruchamia dźwięk`).toBeGreaterThan(before);
  };
  await expectCue('alarm', (s) => { s.toasts.push({ id: 7002, text: 'Zamieć nadciąga!', tone: 'warn' }); });
  await expectCue('kradziez', (s) => { s.toasts.push({ id: 7003, text: 'Ktoś ukradł prezent ze stosu!', tone: 'info' }); });
  await expectCue('pogoda', (s) => { s.weatherFx = 'blizzard'; });
  await expectCue('kopanie', (s) => { s.weatherFx = 'blizzard'; const p = s.players[0]; if (p) p.carrySprite = 'item.coal'; });
  let stack = 0;
  await expectCue('stos', (s) => {
    s.weatherFx = 'blizzard';
    s.hud.meters = [{ label: 'STOS', value: stack, max: 10, text: `${stack}/10`, marks: [], tone: 'good' }];
    stack = Math.min(10, stack + 1);
  });
  // Serwer oznacza kreskę „ponad normę” jako osiągniętą = fanfara.
  let goal = 6;
  await expectCue('ponadNorme', (s) => {
    s.weatherFx = 'blizzard';
    s.hud.meters = [{ label: 'CEL DNIA', value: goal, max: 10, text: `${goal}/10`, marks: [{ at: 5, label: 'NORMA' }, { at: 8, label: 'PONAD NORMĘ', reached: goal >= 8 }], tone: 'good' }];
    goal = Math.min(10, goal + 1);
  });
  await expectCue('werdykt', (s) => { s.weatherFx = 'blizzard'; s.phase = { ...s.phase, id: 'werdykt', title: 'WERDYKT' }; });
  await expectCue('faza', (s) => { s.weatherFx = 'blizzard'; s.phase = { ...s.phase, id: 'dzien', title: 'DZIEŃ' }; });

  // Klik w ikonę wycisza i drugi klik włącza z powrotem.
  await btn.click();
  await expect(btn.locator('.px-ico--wycisz')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('norma.mute'))).toBe('1');
  await btn.click();
  await expect(btn.locator('.px-ico--glosnik')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('norma.mute'))).toBe('0');

  // M wycisza: ikona przekreślona, zapamiętane w localStorage, cisza mimo zdarzeń.
  await page.keyboard.press('m');
  await expect(btn.locator('.px-ico--wycisz')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('norma.mute'))).toBe('1');
  await page.waitForTimeout(500); // muzyka zaplanowana z wyprzedzeniem dogrywa
  const silent = (await probe(page)).sources;
  patch = (s) => { s.weatherFx = 'blizzard'; s.toasts.push({ id: 7004, text: 'Uwaga! Mikołaj idzie', tone: 'warn' }); };
  await expect.poll(async () => (await probe(page)).cues.some((c) => c.cue === 'alarm' && !c.audible)).toBe(true);
  await page.waitForTimeout(400);
  expect((await probe(page)).sources, 'wyciszony ekran nic nie gra').toBe(silent);

  // Wyciszenie przetrwa przeładowanie; M (też jako pierwszy gest) włącza dźwięk z powrotem.
  patch = () => undefined;
  await page.reload();
  await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');
  await page.keyboard.press('m');
  await expect(btn.locator('.px-ico--glosnik')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('norma.mute'))).toBe('0');
  await expect.poll(async () => (await probe(page)).sources, 'muzyka po włączeniu').toBeGreaterThan(0);

  expect(errors, 'błędy w przeglądarce').toEqual([]);
  await admin(request, { cmd: 'reset' });
});

type LabelRect = { kind: string; text: string; x: number; y: number; w: number; h: number };

test('napisy na planszy nie nachodzą na siebie; podpowiedź dźwięku nie pod komunikatem; bez pustego timera', async ({ page, request }, testInfo) => {
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });

  // Cztery kopiące elfy ściśnięte obok siebie (sąsiednie pola), z daczami (nick właściciela pod budynkiem)
  // i długie komunikaty radia: najgorszy przypadek dla napisów, plakietek z kilofem i podpowiedzi dźwięku.
  let spawn: [number, number] = [5, 5];
  await page.routeWebSocket('**/ws', (ws) => {
    const server = ws.connectToServer();
    server.onMessage((m) => {
      if (typeof m !== 'string') { ws.send(m); return; }
      const msg = JSON.parse(m) as { t?: string; map?: { spawns?: [number, number][] }; state?: HostState };
      if (msg.t === 'world' && msg.map?.spawns?.[0]) spawn = msg.map.spawns[0];
      if (msg.t === 'state' && msg.state) {
        const [sx, sy] = spawn;
        const at: [number, number][] = [[sx, sy], [sx + 1, sy], [sx, sy + 1], [sx + 1, sy - 1]];
        const colors = ['red', 'blue', 'green', 'yellow'] as const;
        msg.state.weatherFx = 'thaw';
        msg.state.panel = null;
        msg.state.players = at.map(([x, y], i) => ({
          id: `e${i}`, nick: `Elfik-${i}`, color: colors[i] ?? 'red', role: 'elf', slot: i, x, y, facing: 'down',
          connected: true, isBot: false, rtt: null, carrySprite: null, badge: '[[kilof]]', progress: null, lastActionAt: 0, lastBumpAt: 0,
        }));
        msg.state.toasts = [
          { id: 9001, text: 'Radio Elfów: zaczyna padać śnieg, a Mikołaj liczy prezenty', tone: 'info' },
          { id: 9002, text: 'Uwaga! Lód na jeziorze pęka pod ciężarem norm', tone: 'warn' },
        ];
        ws.send(JSON.stringify(msg));
      } else ws.send(m);
    });
  });

  collectErrors(page, 'ekran', errors);
  await page.goto('/host');
  await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');

  // Poczekalnia nie ma limitu czasu: w ramce fazy nie ma kolumny czasu (zamiast pustego miejsca).
  await expect(page.locator('#hLeft > .box:visible'), 'w HUD-zie tylko ramka fazy').toHaveCount(1);
  await expect(page.locator('#hTimeBox')).toBeHidden();

  const rects = (): Promise<LabelRect[]> => page.evaluate(() => [...(window as unknown as { __normaLabels: LabelRect[] }).__normaLabels]);
  await expect.poll(async () => (await rects()).filter((r) => r.kind === 'plakietka').length).toBe(4);
  const all = await rects();
  expect(all.filter((r) => r.kind === 'budynek').length, 'podpisy budynków').toBeGreaterThan(3);
  expect(all.filter((r) => r.kind === 'nick').length).toBe(4);
  const hit = (a: LabelRect, b: LabelRect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const clashes: string[] = [];
  all.forEach((a, i) => all.slice(i + 1).forEach((b) => { if (hit(a, b)) clashes.push(`${a.kind} „${a.text}” × ${b.kind} „${b.text}”`); }));
  expect(clashes, 'napisy, paski i plakietki na planszy nie nachodzą na siebie').toEqual([]);

  // Przycisk dźwięku i komunikaty radia: osobno.
  const hint = page.locator('#soundHint');
  await expect(hint).toBeVisible();
  await expect(liveToasts(page)).toHaveCount(2);
  await page.waitForTimeout(600); // wjazd komunikatu z odbiciem (toastIn .35 s) – mierzymy pozycję spoczynkową
  const hb = await box(hint);
  for (const t of await liveToasts(page).all()) expect(overlaps(await box(t), hb), 'komunikat pod podpowiedzią dźwięku').toBe(false);
  await shot(page, testInfo, 'ekran-napisy-bez-nakladania');

  expect(errors, 'błędy w przeglądarce').toEqual([]);
  await admin(request, { cmd: 'reset' });
});

/** Fonty z tokenów pixel.css (pierwsza rodzina z --px-font / --px-font-head) i czy są wczytane jako webfonty z @font-face. */
const PIXEL_FONTS = () => {
  const css = getComputedStyle(document.documentElement);
  const first = (v: string) => (v.split(',')[0] ?? '').trim().replace(/^['"]|['"]$/g, '');
  const body = first(css.getPropertyValue('--px-font')), head = first(css.getPropertyValue('--px-font-head'));
  const loaded = (f: string) => { let ok = false; document.fonts.forEach((ff) => { if (ff.family.replace(/^['"]|['"]$/g, '') === f && ff.status === 'loaded') ok = true; }); return ok; };
  return { body, head, loaded: loaded(body) && loaded(head) && document.fonts.check(`16px "${body}"`) && document.fonts.check(`16px "${head}"`) };
};

test('pikselowy wygląd: font z pixel.css, kwadratowe rogi, grube ramki, twarde cienie bez rozmycia', async ({ page, request }, testInfo) => {
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });
  const inject = await hostWithInjected(page, errors);
  inject.hud = dayHud(9, 40, false);
  inject.panel = { title: 'WIECZÓR', lines: ['Plan wyrobiony'], rows: [{ label: 'Ala', value: '3', color: 'red' }], footer: 'S = dalej' };
  await expect(page.locator('#centerBox h2')).toHaveText('WIECZÓR');

  // Fonty pikselowe (pixel.css) wczytane i użyte: tekst – font z --px-font, liczby HUD-u – z --px-font-head.
  // Nazwy z tokenów, nie na sztywno: podmiana fontu w pixel.css (obszar grafika) nie wymaga zmiany testu.
  await page.evaluate(() => document.fonts.ready);
  const fonts = await page.evaluate(PIXEL_FONTS);
  for (const f of [fonts.body, fonts.head]) expect(f, 'font pikselowy, nie systemowy').not.toMatch(/^$|monospace|^ui-|Menlo|Consolas/);
  expect(fonts.loaded, `fonty pikselowe wczytane (${fonts.body}, ${fonts.head})`).toBe(true);
  expect(await page.locator('body').evaluate((el) => getComputedStyle(el).fontFamily)).toContain(fonts.body);
  expect(await page.locator('#meters .val').first().evaluate((el) => getComputedStyle(el).fontFamily)).toContain(fonts.head);

  // Ramki „okienek”: zero zaokrągleń, ramka ≥ 3 px, cienie twarde (rozmycie 0).
  const frames = ['#hLeft > .box:visible', '#meters .meter', '#meters .track', '#meters .gbar .seg', '#meters .med', '#centerBox', '#qr', '#soundHint'];
  for (const sel of frames) {
    for (const el of await page.locator(sel).all()) {
      const st = await el.evaluate((e) => {
        const c = getComputedStyle(e);
        return { r: c.borderTopLeftRadius, bw: parseFloat(c.borderTopWidth), sh: c.boxShadow };
      });
      expect(st.r, `${sel}: kwadratowe rogi`).toBe('0px');
      expect(st.bw, `${sel}: gruba ramka`).toBeGreaterThanOrEqual(3);
      // Każdy cień to „kolor x y rozmycie [rozrost]” – rozmycie musi być 0.
      for (const part of st.sh === 'none' ? [] : st.sh.split(/,(?![^(]*\))/)) {
        const px = (part.match(/-?[\d.]+px/g) ?? []).map(parseFloat);
        expect(px[2] ?? 0, `${sel}: cień bez rozmycia (${part.trim()})`).toBe(0);
      }
    }
  }
  await shot(page, testInfo, 'ekran-pikselowy');
  expect(errors, 'błędy w przeglądarce').toEqual([]);
});

/** Średni kolor i jasność fragmentu canvasa (piksele urządzenia). */
type Tone = { r: number; g: number; b: number; sum: number };

test('pogoda na TV: mróz (szron na brzegach), zamieć i odwilż (krople, pęknięty lód) wyglądają inaczej', async ({ page, request }, testInfo) => {
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });

  // Bez spadających cząstek klatki są nieruchome i porównywalne piksel w piksel (szron i pęknięcia zostają).
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let fx: HostState['weatherFx'] = 'none';
  await page.routeWebSocket('**/ws', (ws) => {
    const server = ws.connectToServer();
    server.onMessage((m) => {
      if (typeof m !== 'string') { ws.send(m); return; }
      const msg = JSON.parse(m) as { t?: string; map?: { ground?: string[] }; state?: HostState };
      if (msg.t === 'world' && msg.map?.ground) {
        // Mapa testowa nie ma jeziora: cztery środkowe wiersze stają się lodem (na nim pęknięcia przy odwilży).
        msg.map.ground = msg.map.ground.map((row, y) => (y >= 9 && y <= 12 ? row.replaceAll('.', '_') : row));
        ws.send(JSON.stringify(msg));
      } else if (msg.t === 'state' && msg.state) {
        msg.state.weatherFx = fx;
        msg.state.players = [];
        msg.state.toasts = [];
        ws.send(JSON.stringify(msg));
      } else ws.send(m);
    });
  });

  collectErrors(page, 'ekran', errors);
  await page.goto('/host');
  await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');
  await page.addStyleTag({ content: '#center { display: none !important; }' }); // panel poczekalni zasłania planszę

  await page.evaluate(() => { (window as unknown as { snaps: Record<string, ImageData> }).snaps = {}; });
  const snap = async (name: HostState['weatherFx']): Promise<void> => {
    fx = name;
    await page.waitForTimeout(400); // kilka stanów z serwera (20/s) i klatek
    await page.evaluate((n) => {
      const c = document.getElementById('c') as HTMLCanvasElement;
      (window as unknown as { snaps: Record<string, ImageData> }).snaps[n] = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
    }, name);
    await shot(page, testInfo, `ekran-pogoda-${name}`);
  };
  /** Kolor brzegu (pas 3% krótszego boku) i środka (środkowe 30% × 30%). */
  const tones = (name: string) => page.evaluate((n) => {
    const img = (window as unknown as { snaps: Record<string, ImageData> }).snaps[n]!;
    const band = Math.round(Math.min(img.width, img.height) * 0.03);
    const acc = () => ({ r: 0, g: 0, b: 0, n: 0 });
    const edge = acc(), mid = acc();
    for (let y = 0; y < img.height; y += 2) for (let x = 0; x < img.width; x += 2) {
      const i = (y * img.width + x) * 4;
      const isEdge = x < band || y < band || x >= img.width - band || y >= img.height - band;
      const isMid = Math.abs(x - img.width / 2) < img.width * 0.15 && Math.abs(y - img.height / 2) < img.height * 0.15;
      const t = isEdge ? edge : isMid ? mid : null;
      if (!t) continue;
      t.r += img.data[i]!; t.g += img.data[i + 1]!; t.b += img.data[i + 2]!; t.n++;
    }
    const avg = (t: typeof edge) => ({ r: t.r / t.n, g: t.g / t.n, b: t.b / t.n, sum: (t.r + t.g + t.b) / t.n });
    return { edge: avg(edge), mid: avg(mid) };
  }, name) as Promise<{ edge: Tone; mid: Tone }>;
  /** Ile pikseli jest w `b` wyraźnie ciemniejszych niż w `a` (rysy na lodzie). */
  const darker = (a: string, b: string) => page.evaluate(([na, nb]) => {
    const w = window as unknown as { snaps: Record<string, ImageData> };
    const A = w.snaps[na!]!.data, B = w.snaps[nb!]!.data;
    let n = 0;
    for (let i = 0; i < A.length; i += 4) if (A[i]! + A[i + 1]! + A[i + 2]! - (B[i]! + B[i + 1]! + B[i + 2]!) > 150) n++;
    return n;
  }, [a, b] as const);

  for (const name of ['none', 'frost', 'blizzard', 'thaw'] as const) await snap(name);
  const none = await tones('none'), frost = await tones('frost'), blizzard = await tones('blizzard'), thaw = await tones('thaw');

  // Mróz: szron jasny przy brzegach, środek planszy prawie bez zmian, ale chłodniejszy.
  expect(frost.edge.sum - none.edge.sum, 'mróz: brzegi jaśniejsze (szron)').toBeGreaterThan(90);
  expect((frost.edge.sum - none.edge.sum) - (frost.mid.sum - none.mid.sum), 'mróz: szron na brzegach, nie na środku').toBeGreaterThan(60);
  expect((frost.mid.b - frost.mid.r) - (none.mid.b - none.mid.r), 'mróz: chłodniejszy odcień').toBeGreaterThan(4);
  // Zamieć: biała mgiełka na całym ekranie, bez szronu na brzegach.
  expect(blizzard.mid.sum - none.mid.sum, 'zamieć: mgiełka na środku').toBeGreaterThan(20);
  expect(frost.edge.sum, 'mróz i zamieć da się odróżnić po brzegach').toBeGreaterThan(blizzard.edge.sum + 40);
  // Odwilż: cieplejszy odcień i rysy na lodzie.
  expect((thaw.mid.r - thaw.mid.b) - (none.mid.r - none.mid.b), 'odwilż: cieplejszy odcień').toBeGreaterThan(4);
  expect(await darker('none', 'thaw'), 'odwilż: pęknięcia na polach lodu').toBeGreaterThan(300);
  expect(await darker('none', 'frost'), 'bez odwilży lód cały').toBeLessThan(50);

  // Z animacją: krople odwilży spadają (dwie klatki się różnią) – zrzuty do obejrzenia.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await snap('thaw');
  const moved = await page.evaluate(() => {
    const c = document.getElementById('c') as HTMLCanvasElement;
    const a = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    return new Promise<number>((resolve) => setTimeout(() => {
      const b = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i]! - b[i]!) + Math.abs(a[i + 2]! - b[i + 2]!) > 40) n++;
      resolve(n);
    }, 120));
  });
  expect(moved, 'odwilż: krople się ruszają').toBeGreaterThan(100);
  await shot(page, testInfo, 'ekran-pogoda-thaw-krople');
  fx = 'frost';
  await page.waitForTimeout(2000); // szron narasta
  await shot(page, testInfo, 'ekran-pogoda-frost-animacja');

  expect(errors, 'błędy w przeglądarce').toEqual([]);
  await admin(request, { cmd: 'reset' });
});

test('lobby: klik w gracza na liście = „Wyrzucić NICK? [TAK] [NIE]”; TAK wyrzuca, NIE nie; w partii nie pyta', async ({ page, request }, testInfo) => {
  const since = Date.now();
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });
  await admin(request, { cmd: 'add_bot' });
  await admin(request, { cmd: 'add_bot' });
  await admin(request, { cmd: 'add_bot' });
  const bots = (await adminState(request)).game.players;
  const [a, b] = bots;
  if (!a || !b) throw new Error('brak botów');

  collectErrors(page, 'ekran', errors);
  await page.goto('/host');
  await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');
  const rows = page.locator('#players .p');
  await expect(rows).toHaveCount(3);
  const ask = page.locator('#kickAsk');
  await expect(ask).toBeHidden();

  // Okienko zawsze tuż pod klikniętym slotem (tej samej szerokości), niezależnie od miejsca kliknięcia w slocie.
  const slotA = rows.filter({ hasText: a.nick });
  const sa = await box(slotA);
  const places: Box[] = [];
  for (const pos of [{ x: 6, y: 6 }, { x: sa.width - 6, y: sa.height - 6 }, { x: sa.width / 2, y: sa.height / 2 }]) {
    await slotA.click({ position: pos });
    await expect(ask).toBeVisible();
    places.push(await box(ask));
    await ask.getByRole('button', { name: 'NIE' }).click();
    await expect(ask).toBeHidden();
  }
  for (const pl of places) expect(pl, 'okienko w tym samym miejscu, gdziekolwiek kliknięto slot').toEqual(places[0]);
  const p0 = places[0]!;
  expect(Math.abs(p0.y - (sa.y + sa.height) - 8), 'okienko 8 px pod slotem').toBeLessThanOrEqual(1);
  expect(Math.abs(p0.x - sa.x) + Math.abs(p0.width - sa.width), 'okienko równo ze slotem, tej samej szerokości').toBeLessThanOrEqual(1);
  // Ostatni slot przy 720p: okienko mieści się na ekranie (pod slotem albo, gdy brak miejsca, tuż nad nim).
  const slotC = rows.last(), sc = await box(slotC);
  await slotC.click({ position: { x: 6, y: 6 } });
  const pc = await box(ask);
  expect(pc.y + pc.height, 'okienko na ekranie').toBeLessThanOrEqual((page.viewportSize()?.height ?? 720));
  const under = Math.abs(pc.y - (sc.y + sc.height) - 8) <= 1, over = Math.abs(sc.y - (pc.y + pc.height) - 8) <= 1;
  expect(under || over, 'okienko przy ostatnim slocie: tuż pod albo tuż nad nim').toBe(true);
  expect(Math.abs(pc.x - sc.x), 'okienko równo ze slotem').toBeLessThanOrEqual(1);
  await ask.getByRole('button', { name: 'NIE' }).click();

  // NIE: pytanie znika, gracz zostaje.
  await rows.filter({ hasText: a.nick }).click();
  await expect(ask).toBeVisible();
  await expect(ask.locator('.q')).toHaveText(`Wyrzucić ${a.nick}?`);
  await shot(page, testInfo, 'ekran-wyrzuc-pytanie');
  await ask.getByRole('button', { name: 'NIE' }).click();
  await expect(ask).toBeHidden();
  await page.waitForTimeout(300);
  expect((await adminState(request)).game.players.some((p) => p.id === a.id), 'NIE = gracz zostaje').toBe(true);

  // TAK: gracz znika z serwera i z listy na TV.
  await rows.filter({ hasText: a.nick }).click();
  await ask.getByRole('button', { name: 'TAK' }).click();
  await expect(ask).toBeHidden();
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasText: a.nick })).toHaveCount(0);
  expect((await adminState(request)).game.players.some((p) => p.id === a.id), 'TAK = gracz wyrzucony').toBe(false);

  // W trakcie partii klik w gracza nic nie robi.
  await admin(request, { cmd: 'start' });
  await expect.poll(async () => (await adminState(request)).game.phase.id).toBe('dzien');
  await rows.filter({ hasText: b.nick }).click();
  await page.waitForTimeout(300);
  await expect(ask).toBeHidden();
  expect((await adminState(request)).game.players.some((p) => p.id === b.id)).toBe(true);

  expect(errors, 'błędy w przeglądarce').toEqual([]);
  expect(await serverErrors(request, since), 'błędy w logu serwera').toEqual([]);
  await admin(request, { cmd: 'reset' });
});

test('płynny ruch elfa: między polami w trakcie kroku, ciągły chód bez przystanków, poślizg po drodze, teleport bez animacji', async ({ page, request }, testInfo) => {
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });

  // Jeden elf sterowany z testu: pozycja liczona z czasu przy każdym stanie z serwera (20×/s), tak jak przy joysticku
  // (krok co 150 ms). `every: 0` = cały skok w jednym stanie (poślizg, teleport).
  type Facing = 'up' | 'down' | 'left' | 'right';
  type Route = { at: number; x: number; y: number; dx: number; steps: number; every: number; facing: Facing };
  let route: Route | null = null;
  let start: [number, number] = [5, 5];
  const pos = (): [number, number, Facing] => {
    if (!route) return [start[0], start[1], 'down'];
    const done = route.every === 0 ? route.steps : Math.min(route.steps, Math.floor((Date.now() - route.at) / route.every) + 1);
    return [route.x + route.dx * done, route.y, route.facing];
  };
  await page.routeWebSocket('**/ws', (ws) => {
    const server = ws.connectToServer();
    server.onMessage((m) => {
      if (typeof m !== 'string') { ws.send(m); return; }
      const msg = JSON.parse(m) as { t?: string; map?: { w: number; spawns?: [number, number][] }; state?: HostState };
      if (msg.t === 'world' && msg.map?.spawns?.[0]) { const [sx, sy] = msg.map.spawns[0]; start = [Math.max(1, Math.min(sx, msg.map.w - 8)), sy]; }
      if (msg.t === 'state' && msg.state) {
        const [x, y, facing] = pos();
        msg.state.weatherFx = 'none';
        msg.state.panel = null;
        msg.state.players = [{
          id: 'chodziarz', nick: 'Chodziarz', color: 'green', role: 'elf', slot: 0, x, y, facing,
          connected: true, isBot: false, rtt: null, carrySprite: null, badge: null, progress: null, lastActionAt: 0, lastBumpAt: 0,
        }];
        ws.send(JSON.stringify(msg));
      } else ws.send(m);
    });
  });

  collectErrors(page, 'ekran', errors);
  await page.goto('/host');
  await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');
  await page.addStyleTag({ content: '#center { display: none !important; }' });

  type Sample = { t: number; x: number; y: number; walking: boolean };
  type Elf = { id: string; x: number; y: number; walking: boolean };
  // Próbki rysowanej pozycji z każdej klatki (requestAnimationFrame w przeglądarce).
  const record = () => page.evaluate(() => {
    const w = window as unknown as { rec: Sample[]; recOn: boolean; __normaElves: () => Elf[] };
    w.rec = []; w.recOn = true;
    const tick = (t: number): void => {
      const e = w.__normaElves().find((p) => p.id === 'chodziarz');
      if (e) w.rec.push({ t, x: e.x, y: e.y, walking: e.walking });
      if (w.recOn) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const stop = (): Promise<Sample[]> => page.evaluate(() => {
    const w = window as unknown as { rec: Sample[]; recOn: boolean };
    w.recOn = false;
    return w.rec;
  });
  const elf = (): Promise<Elf | undefined> => page.evaluate(() => (window as unknown as { __normaElves: () => Elf[] }).__normaElves().find((p) => p.id === 'chodziarz'));
  const between = (v: number, a: number, b: number): boolean => v > Math.min(a, b) + 0.05 && v < Math.max(a, b) - 0.05;

  await expect.poll(async () => (await elf())?.x).toBe(start[0]);
  const [sx, sy] = start;

  // 1) Przytrzymany joystick: 4 kroki w prawo co 150 ms. Rysowany elf jest między polami, idzie tylko do przodu
  //    i nie staje między krokami (krótszy przystanek niż ziarno stanów serwera 50 ms + klatka).
  await record();
  route = { at: Date.now(), x: sx, y: sy, dx: 1, steps: 4, every: 150, facing: 'right' };
  await page.waitForTimeout(230);
  const mid = await elf();
  await shot(page, testInfo, 'ekran-ruch-w-trakcie-kroku');
  await expect.poll(async () => (await elf())?.x, { timeout: 3000 }).toBe(sx + 4);
  await page.waitForTimeout(200);
  const walk = await stop();
  expect(mid !== undefined && mid.x % 1 !== 0, `w trakcie kroku elf rysuje się między polami (x=${mid?.x})`).toBe(true);
  expect(mid?.walking, 'w trakcie kroku – animacja chodu').toBe(true);
  expect(walk.filter((s) => s.x % 1 !== 0).length, 'klatki między polami').toBeGreaterThan(8);
  expect(walk.every((s, i) => i === 0 || s.x >= walk[i - 1]!.x - 1e-9), 'elf nie cofa się w trakcie chodu').toBe(true);
  expect(walk.every((s) => s.y === sy), 'ruch tylko w osi x').toBe(true);
  const moving = walk.filter((s) => s.x > sx && s.x < sx + 4);
  let stall = 0, still = 0;
  for (let i = 1; i < moving.length; i++) {
    still = moving[i]!.x === moving[i - 1]!.x ? still + moving[i]!.t - moving[i - 1]!.t : 0;
    stall = Math.max(stall, still);
  }
  expect(stall, 'najdłuższy przystanek w trakcie ciągłego chodu (ms)').toBeLessThan(80);
  expect((await elf())?.walking, 'po dojściu elf stoi').toBe(false);

  // 2) Poślizg (ślizgawica): serwer przesuwa o 3 pola naraz w stronę patrzenia – elf jedzie po drodze, bez kroków.
  await record();
  route = { at: Date.now(), x: sx + 4, y: sy, dx: -1, steps: 3, every: 0, facing: 'left' };
  await expect.poll(async () => (await elf())?.x, { timeout: 3000 }).toBe(sx + 1);
  await page.waitForTimeout(100);
  const slide = await stop();
  expect(slide.filter((s) => between(s.x, sx + 4, sx + 1)).length, 'poślizg widać po drodze').toBeGreaterThan(5);
  expect(slide.some((s) => between(s.x, sx + 3, sx + 2)), 'poślizg przejeżdża przez środkowe pola').toBe(true);
  expect(slide.every((s) => !s.walking), 'poślizg bez kroków').toBe(true);

  // 3) Teleport (np. z /admin): skok dalszy niż poślizg = od razu na nowym polu, bez przejazdu przez planszę.
  await record();
  route = { at: Date.now(), x: sx + 1, y: sy, dx: 1, steps: 5, every: 0, facing: 'down' };
  await expect.poll(async () => (await elf())?.x, { timeout: 3000 }).toBe(sx + 6);
  await page.waitForTimeout(200);
  const tp = await stop();
  expect(tp.filter((s) => s.x !== sx + 1 && s.x !== sx + 6).map((s) => s.x), 'teleport bez pozycji pośrednich').toEqual([]);
  await shot(page, testInfo, 'ekran-ruch-po-teleporcie');

  expect(errors, 'błędy w przeglądarce').toEqual([]);
  await admin(request, { cmd: 'reset' });
});

test('dacza bez właściciela ma szary dach, nie surową magentę', async ({ page, request }) => {
  await admin(request, { cmd: 'reset' });
  await page.goto('/host');
  await page.waitForTimeout(1500); // mapa i grafiki wczytane, nikt nie dołączył → wszystkie dacze bez właściciela
  const magenta = await page.evaluate(() => {
    const c = document.querySelector('canvas') as HTMLCanvasElement;
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      const [r, g, b, a] = [d[i]!, d[i + 1]!, d[i + 2]!, d[i + 3]!];
      if (a > 0 && ((r === 255 && g === 0 && b === 255) || (r === 180 && g === 0 && b === 180))) n++;
    }
    return n;
  });
  expect(magenta, 'piksele surowej magenty (kolor gracza bez podmiany)').toBe(0);
});

test('animacje sprite\'ów: pasek klatek z manifestu gra w pętli, niepodzielna szerokość paska = błąd w logu', async ({ page, request }, testInfo) => {
  const since = Date.now();
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });
  // Manifest podmieniony w locie: kotłownia (PNG 64 px) jako 4 klatki po 16 px, pakowalnia (64 px) jako 3 klatki – źle wyeksportowany pasek.
  await page.route('**/assets/manifest.json*', async (route) => {
    const res = await route.fetch();
    const m = (await res.json()) as { sprites: Record<string, Record<string, unknown>> };
    m.sprites.kotlownia = { ...m.sprites.kotlownia, file: 'objects/kotlownia.png', anchor: [32, 56], frames: 4, fps: 8 };
    m.sprites.pakowalnia = { ...m.sprites.pakowalnia, frames: 3 };
    await route.fulfill({ response: res, json: m });
  });
  collectErrors(page, 'ekran', errors);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/host');
  await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');
  await page.addStyleTag({ content: '#center { display: none !important; }' }); // panel poczekalni zasłania budynki na zrzucie
  // Z prefers-reduced-motion animacje (ozdoba) stoją: nic nie trafia do __normaFrames. Potem normalnie – grają.
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => Object.keys((window as unknown as { __normaFrames: Record<string, number> }).__normaFrames)), 'reduced motion: bez animacji').toEqual([]);
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  // Kolejne klatki kotłowni: w ciągu ~1 s renderer rysuje wszystkie 4 (8 fps), po kolei w pętli.
  const seen = new Set<number>();
  const order: number[] = [];
  for (let i = 0; i < 40 && seen.size < 4; i++) {
    const f = await page.evaluate(() => (window as unknown as { __normaFrames: Record<string, number> }).__normaFrames['objects/kotlownia.png']);
    if (typeof f === 'number') { seen.add(f); if (order.at(-1) !== f) order.push(f); }
    await page.waitForTimeout(40);
  }
  expect([...seen].sort(), 'wszystkie 4 klatki kotłowni narysowane').toEqual([0, 1, 2, 3]);
  for (let i = 1; i < order.length; i++) expect((order[i]! - order[i - 1]! + 4) % 4, `klatki po kolei: ${order.join(',')}`).toBe(1);
  // Pakowalnia ze złym paskiem: rysuje się dalej jako jedna klatka (nie animowana), a log ma czytelny błąd.
  expect(await page.evaluate(() => 'objects/pakowalnia.png' in (window as unknown as { __normaFrames: Record<string, number> }).__normaFrames)).toBe(false);
  await shot(page, testInfo, 'ekran-animacje');
  await expect.poll(async () => (await serverErrors(request, since)).join('\n')).toMatch(/pakowalnia.*64 px nie dzieli się przez 3 klatek/);
  // Jedyny oczekiwany błąd to ten o pasku pakowalni (trafia też do konsoli przeglądarki).
  expect(errors.filter((e) => !/nie dzieli się/.test(e)), 'błędy w przeglądarce').toEqual([]);
  expect((await serverErrors(request, since)).filter((e) => !/nie dzieli się/.test(e)), 'inne błędy w logu serwera').toEqual([]);
  await admin(request, { cmd: 'reset' });
});

test('logo NORMA: sam napis bez gwiazdek, wyśrodkowany w panelu bocznym, linia pod spodem na całą szerokość', async ({ page, request }, testInfo) => {
  const errors: string[] = [];
  collectErrors(page, 'ekran', errors);
  await admin(request, { cmd: 'reset' });
  for (const vp of [{ width: 1920, height: 1080 }, { width: 1280, height: 720 }]) {
    await page.setViewportSize(vp);
    await page.goto('/host');
    await page.evaluate(() => document.fonts.ready);
    const logo = page.locator('aside h1');
    await expect(logo).toHaveText('NORMA');
    await expect(logo.locator('.px-ico'), `${vp.width}: bez gwiazdek przy napisie`).toHaveCount(0);
    expect(await fontPx(logo), `${vp.width}: napis NORMA 1,5 × dawne 36 px`).toBe(54);
    const text = await box(logo.locator('.t'));

    // Wyśrodkowanie: odstęp napis ↔ brzeg treści panelu po lewej i po prawej prawie równy.
    const inner = await page.locator('aside').evaluate((el) => {
      const b = el.getBoundingClientRect(), c = getComputedStyle(el);
      return { left: b.left + el.clientLeft + parseFloat(c.paddingLeft), right: b.left + el.clientLeft + el.clientWidth - parseFloat(c.paddingRight) };
    });
    // Pudełko napisu kończy się odstępem liter za ostatnim „A” (niewidocznym) – liczymy do końca litery.
    const spacing = await logo.locator('.t').evaluate((el) => parseFloat(getComputedStyle(el).letterSpacing) || 0);
    const gapL = text.x - inner.left, gapR = inner.right - (text.x + text.width - spacing);
    expect(gapL, `${vp.width}: miejsce po lewej`).toBeGreaterThan(0);
    expect(Math.abs(gapL - gapR), `${vp.width}: logo wyśrodkowane (lewo ${gapL.toFixed(1)}, prawo ${gapR.toFixed(1)})`).toBeLessThanOrEqual(3);

    // Linia pod logo: nagłówek na całą szerokość, a linia niżej niż napis.
    const h1 = await box(logo);
    expect(h1.width, `${vp.width}: nagłówek na całą szerokość`).toBeGreaterThanOrEqual(inner.right - inner.left - 1);
    expect(h1.y + h1.height, `${vp.width}: linia pod napisem`).toBeGreaterThan(text.y + text.height + 4);
    await shot(page, testInfo, `ekran-logo-${vp.width}`);
  }
  expect(errors, 'błędy w przeglądarce').toEqual([]);
});

/** Linia pod nagłówkiem (::after, 48 px na dole elementu) z pikseli zrzutu: ile pikseli na wysokości linii poza kokardą
 *  nie jest bursztynowych (przerwy) i jaki kolor ma środek kokardy (węzeł) oraz miejsce tuż nad linią obok kokardy. */
async function bowLine(page: Page, el: Locator, ribbon: [number, number, number]): Promise<{ width: number; gaps: number; thick: number; knot: number[]; beside: number[] }> {
  const b = await box(el);
  const clip = { x: Math.round(b.x), y: Math.round(b.y + b.height - 48), width: Math.round(b.width), height: 48 };
  const png = await page.screenshot({ clip });
  return page.evaluate(async ({ src, ribbon }) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0);
    const at = (x: number, y: number): number[] => [...g.getImageData(x, y, 1, 1).data];
    const amber = (p: number[]): boolean => ribbon.every((v, i) => Math.abs((p[i] ?? 0) - v) <= 16); // kolor wstęgi
    const mid = Math.floor(c.width / 2);
    let gaps = 0, thick = 0;
    for (let x = 0; x < c.width; x++) if (Math.abs(x - mid) > 26 && !amber(at(x, 21))) gaps++;
    for (let y = 0; y < c.height; y++) if (amber(at(4, y))) thick++;
    return { width: c.width, gaps, thick, knot: at(mid, 16), beside: at(mid - 40, 12) };
  }, { src: `data:image/png;base64,${png.toString('base64')}`, ribbon });
}

test('linia pod logo i nagłówkiem panelu: czerwona wstęga jak wszędzie przy kokardzie, ciągła, gruba na 6 px, z kokardą na środku', async ({ page, request }, testInfo) => {
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });
  const inject = await hostWithInjected(page, errors);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.evaluate(() => document.fonts.ready);
  // Kokarda naprawdę ma obrazek (ikona 16x16), a nie pusty kwadrat.
  expect(await page.locator('aside h1').evaluate(async (el) => {
    const url = /url\("?([^")]+)"?\)/.exec(getComputedStyle(el, '::after').backgroundImage)?.[1] ?? '';
    const img = new Image();
    img.src = url;
    await img.decode();
    return img.naturalWidth;
  }), 'kokarda wczytana').toBe(16);

  inject.panel = { title: 'WIECZÓR · DZIEŃ 2/4', lines: ['Norma wykonana.'], rows: [{ label: 'Stos', value: '15' }], footer: 'Głosy: 1/3' };
  await expect(page.locator('#center h2')).toHaveText('WIECZÓR · DZIEŃ 2/4');
  await page.waitForTimeout(300); // panel wjeżdża

  // Wszędzie, gdzie jest kokarda, wstęga czerwona (#C8372D): pod logo NORMA i pod nagłówkiem panelu.
  for (const [name, el, ribbon] of [['logo', page.locator('aside h1'), [200, 55, 45]], ['panel', page.locator('#center h2'), [200, 55, 45]]] as const) {
    const l = await bowLine(page, el, [...ribbon]);
    expect(l.width, `${name}: linia na szerokość nagłówka`).toBeGreaterThan(200);
    expect(l.gaps, `${name}: linia ciągła – bez przerw poza kokardą`).toBe(0);
    // 6 px (panel może stać na ułamkowym pikselu: wtedy 5 pełnych wierszy + brzegi wygładzone) – grubsza niż dawne 4 px.
    expect(l.thick, `${name}: linia gruba na 6 px`).toBeGreaterThanOrEqual(5);
    expect(l.thick, `${name}: linia gruba na 6 px`).toBeLessThanOrEqual(7);
    // Złoty węzeł kokardy (wiersz 5 ikony, kolumny 7–8: #FFD34D) na środku, nad linią obok kokardy – tło, nie bursztyn.
    const [r = 0, g = 0, b = 0] = l.knot;
    expect(r > 230 && g > 190 && b > 40 && b < 120, `${name}: złoty węzeł kokardy na środku (rgb ${l.knot.join(',')})`).toBe(true);
    expect(ribbon.every((v, i) => Math.abs((l.beside[i] ?? 0) - v) <= 16), `${name}: nad linią obok kokardy nic nie ma`).toBe(false);
  }
  await shot(page, testInfo, 'ekran-linia-kokarda');
  expect(errors, 'błędy w przeglądarce').toEqual([]);
});

test('panel boczny: skróty w równej siatce (klawisz + podpis w jednej linii), suwak muzyki na jednej osi', async ({ page, request }, testInfo) => {
  const errors: string[] = [];
  collectErrors(page, 'ekran', errors);
  await admin(request, { cmd: 'reset' });
  for (const players of [0, 4]) { // 4 = pełna lista elfów (balance.maxElves)
    for (let i = 0; i < players; i++) await admin(request, { cmd: 'add_bot' });
    for (const vp of [{ width: 1920, height: 1080 }, { width: 1280, height: 720 }]) {
      await page.setViewportSize(vp);
      await page.goto('/host');
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');
      if (players) await expect(page.locator('#players .p')).toHaveCount(players);
      const tag = `${vp.width}/${players} graczy`;

      const items = await page.locator('#keys .key').evaluateAll((els) => els.map((el) => {
        const kbd = el.querySelector('kbd')!, span = el.querySelector('span')!;
        const k = kbd.getBoundingClientRect(), l = span.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(span);
        return { key: kbd.textContent ?? '', k: { x: k.x, y: k.y, w: k.width, h: k.height }, l: { x: l.x, y: l.y, h: l.height },
          lines: range.getClientRects().length, right: el.getBoundingClientRect().right };
      }));
      expect(items.map((i) => i.key).sort(), tag).toEqual(['D', 'Enter', 'F', 'K', 'M', 'P', 'R']);
      // Start: szeroki klawisz „Enter” w osobnym wierszu – tej samej wysokości co litery, podpis w jednej linii obok.
      const enter = items.find((i) => i.key === 'Enter')!;
      expect(enter.k.w, `${tag}: klawisz Enter szerszy niż litery`).toBeGreaterThan(enter.k.h);
      expect(enter.lines, `${tag}: podpis Entera w jednej linii`).toBe(1);
      expect(Math.abs(enter.k.y + enter.k.h / 2 - (enter.l.y + enter.l.h / 2)), `${tag}: podpis na wysokości Entera`).toBeLessThanOrEqual(2);
      expect(enter.l.x, `${tag}: podpis za klawiszem Enter`).toBeGreaterThan(enter.k.x + enter.k.w);
      const letters = items.filter((i) => i.key !== 'Enter');
      expect(new Set(letters.map((i) => i.k.h)).size === 1 && letters[0]?.k.h === enter.k.h, `${tag}: Enter tej samej wysokości co litery`).toBe(true);
      const asideRight = await page.locator('aside').evaluate((el) => el.getBoundingClientRect().left + el.clientLeft + el.clientWidth - parseFloat(getComputedStyle(el).paddingRight));
      for (const it of letters) {
        expect(Math.abs(it.k.w - it.k.h), `${tag}: klawisz ${it.key} kwadratowy`).toBeLessThanOrEqual(0.5);
        expect(Math.abs(it.k.y + it.k.h / 2 - (it.l.y + it.l.h / 2)), `${tag}: ${it.key} – podpis na wysokości klawisza`).toBeLessThanOrEqual(2);
        expect(it.lines, `${tag}: ${it.key} – podpis w jednej linii`).toBe(1);
        expect(it.right, `${tag}: ${it.key} – mieści się w panelu`).toBeLessThanOrEqual(asideRight + 0.5);
      }
      expect(enter.right, `${tag}: Enter – mieści się w panelu`).toBeLessThanOrEqual(asideRight + 0.5);
      expect(new Set(letters.map((i) => i.k.w)).size, `${tag}: klawisze jednakowej szerokości`).toBe(1);
      // Kolumny: klawisze stoją na co najwyżej dwóch x, w rzędzie najwyżej dwa skróty, podpisy w kolumnie od jednego x.
      const xs = [...new Set(letters.map((i) => Math.round(i.k.x)))];
      expect(xs.length, `${tag}: klawisze w 1–2 kolumnach (x: ${xs.join(', ')})`).toBeLessThanOrEqual(2);
      const rows = new Map<number, number>();
      for (const i of letters) rows.set(Math.round(i.k.y), (rows.get(Math.round(i.k.y)) ?? 0) + 1);
      for (const n of rows.values()) expect(n, `${tag}: w rzędzie najwyżej 2 skróty`).toBeLessThanOrEqual(2);
      for (const c of xs) {
        const lx = new Set(letters.filter((i) => Math.round(i.k.x) === c).map((i) => Math.round(i.l.x)));
        expect(lx.size, `${tag}: podpisy w kolumnie ${c} od jednego x`).toBe(1);
      }

      // Suwak muzyki: ikona, napis, suwak i procent wyśrodkowane na jednej osi; suwak bierze resztę szerokości.
      await openSettings(page);
      const vol = await page.locator('.vol label:has(#musicVolume)').evaluate((el) => {
        const r = (s: string): { y: number; w: number; right: number } => {
          const b = (s ? el.querySelector(s)! : el).getBoundingClientRect();
          return { y: b.y + b.height / 2, w: b.width, right: b.right };
        };
        return { ikona: r('.px-ico--muzyka'), napis: r('.nm'), suwak: r('input'), v: r('.v'), label: r('') };
      });
      for (const n of ['ikona', 'napis', 'suwak'] as const) {
        expect(Math.abs(vol[n].y - vol.v.y), `${tag}: ${n} na osi procentu`).toBeLessThanOrEqual(2);
      }
      expect(vol.suwak.w, `${tag}: suwak szeroki`).toBeGreaterThan(80);
      expect(Math.abs(vol.v.right - vol.label.right), `${tag}: procent przy prawej krawędzi`).toBeLessThanOrEqual(1);
      await page.locator('.vol label:has(#musicVolume)').scrollIntoViewIfNeeded(); // przy 720 px i pełnej liście panel się przewija
      await shot(page, testInfo, `ekran-panel-skroty-${vp.width}-${players}`);
    }
  }
  // Procent o stałej szerokości: 5% i 100% zajmują tyle samo miejsca, suwak nie skacze.
  const width = async (v: number): Promise<number> => {
    await page.locator('#musicVolume').fill(String(v));
    await expect(page.locator('#musicVolumeVal')).toHaveText(`${v}%`);
    return (await box(page.locator('#musicVolumeVal'))).width;
  };
  expect(Math.abs(await width(5) - await width(100)), 'procent o stałej szerokości').toBeLessThanOrEqual(0.5);
  expect(errors, 'błędy w przeglądarce').toEqual([]);
});

test('kupka prezentów przy pakowalni: izometryczny stos paczek rośnie z liczbą; niesiony prezent stoi na czapce elfa, nad nim nick', async ({ page, request }, testInfo) => {
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const inj = { pile: 0, carry: null as string | null };
  let spawn: [number, number] = [0, 0];
  let pak = '';
  await page.routeWebSocket('**/ws', (ws) => {
    const server = ws.connectToServer();
    server.onMessage((m) => {
      if (typeof m !== 'string') { ws.send(m); return; }
      const msg = JSON.parse(m) as { t?: string; map?: { spawns?: [number, number][]; objects?: { id: string; type: string }[] }; state?: Record<string, unknown> };
      if (msg.t === 'world' && msg.map) {
        spawn = msg.map.spawns?.at(-1) ?? spawn;
        pak = msg.map.objects?.find((o) => o.type === 'pakowalnia')?.id ?? pak;
      }
      if (msg.t === 'state' && msg.state) {
        msg.state.weatherFx = 'none';
        msg.state.overlays = [{ id: pak, pile: { sprite: 'item.gift', count: inj.pile } }];
        msg.state.players = [{
          id: 'niosacy', nick: 'Niosący', color: 'green', role: 'elf', slot: 0, x: spawn[0], y: spawn[1], facing: 'right',
          connected: true, isBot: false, rtt: null, carrySprite: inj.carry, badge: null, progress: null, lastActionAt: 0, lastBumpAt: 0,
        }];
        ws.send(JSON.stringify(msg));
      } else ws.send(m);
    });
  });
  collectErrors(page, 'ekran', errors);
  await page.goto('/host');
  await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');
  await page.addStyleTag({ content: '#center { display: none !important; }' });
  expect(pak, 'pakowalnia na mapie').not.toBe('');

  type Rect = { kind: string; x: number; y: number; w: number; h: number };
  const snap = (name: string) => page.evaluate((n) => {
    const w = window as unknown as { snaps?: Record<string, ImageData> };
    const c = document.getElementById('c') as HTMLCanvasElement;
    (w.snaps ??= {})[n] = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
  }, name);
  // Ramka zmienionych pikseli (piksele urządzenia). warm = tylko piksele w kolorach paczki (czerwień / złoto) – nick,
  // który idzie w górę, gdy elf coś niesie, ma inne kolory i nie wlicza się do ramki prezentu.
  const diff = (a: string, b: string, warm = false) => page.evaluate(([na, nb, wm]) => {
    const w = window as unknown as { snaps: Record<string, ImageData> };
    const A = w.snaps[na as string]!, B = w.snaps[nb as string]!;
    let n = 0, x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
    for (let i = 0; i < A.data.length; i += 4) {
      if (Math.abs(A.data[i]! - B.data[i]!) + Math.abs(A.data[i + 1]! - B.data[i + 1]!) + Math.abs(A.data[i + 2]! - B.data[i + 2]!) < 30) continue;
      if (wm && !(B.data[i]! > 150 && B.data[i]! > B.data[i + 2]! + 80)) continue;
      const px = (i / 4) % A.width, py = Math.floor(i / 4 / A.width);
      n++; x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py);
    }
    return { n, x0, y0, x1, y1, w: n ? x1 - x0 + 1 : 0, h: n ? y1 - y0 + 1 : 0 };
  }, [a, b, warm] as const);
  const settle = (): Promise<void> => page.waitForTimeout(400);

  // Kupka: 0 → 1 → 4 → 6 paczek. 4 = romb 2×2 (szerszy i wyższy od jednej paczki), 6 = druga warstwa na wierzchu.
  await settle(); await snap('p0');
  const sizes: Record<number, { n: number; w: number; h: number; y0: number }> = {};
  for (const c of [1, 4, 6]) {
    inj.pile = c; await settle(); await snap(`p${c}`);
    sizes[c] = await diff('p0', `p${c}`);
    await shot(page, testInfo, `ekran-kupka-prezentow-${c}`);
  }
  const one = sizes[1]!, four = sizes[4]!, six = sizes[6]!;
  expect(one.n, 'jedna paczka narysowana').toBeGreaterThan(30);
  expect(four.n, '4 paczki > 1 paczka').toBeGreaterThan(one.n * 2.5);
  expect(six.n, '6 paczek > 4 paczki').toBeGreaterThan(four.n);
  expect(four.w, 'romb 2×2: dwie paczki wszerz').toBeGreaterThanOrEqual(one.w * 1.8);
  expect(four.h, 'romb 2×2: wyższy od jednej paczki').toBeGreaterThan(one.h * 1.3);
  expect(six.y0, 'druga warstwa wystaje ponad pierwszą').toBeLessThan(four.y0);
  expect(six.w, 'druga warstwa na pierwszej, nie obok').toBeLessThanOrEqual(four.w + 2);

  // Niesiony prezent: nad elfem, wyśrodkowany, bez nachodzenia na nick.
  inj.pile = 0; await settle(); await snap('bez');
  inj.carry = 'item.gift'; await settle(); await snap('z');
  await shot(page, testInfo, 'ekran-niesiony-prezent');
  const g = await diff('bez', 'z', true);
  const nick = await page.evaluate(() => (window as unknown as { __normaLabels: Rect[] }).__normaLabels.find((l) => l.kind === 'nick'));
  expect(g.n, 'prezent nad głową narysowany').toBeGreaterThan(30);
  if (!nick) throw new Error('brak nicka elfa');
  expect(g.y0, 'prezent pod nickiem, nie na nim').toBeGreaterThanOrEqual(nick.y + nick.h);
  expect(Math.abs((g.x0 + g.x1) / 2 - (nick.x + nick.w / 2)), 'prezent wyśrodkowany nad elfem').toBeLessThan(g.w * 0.25);
  expect(g.h, 'prezent to bryłka, nie kreska').toBeGreaterThan(g.w * 0.6);

  expect(errors, 'błędy w przeglądarce').toEqual([]);
  await admin(request, { cmd: 'reset' });
});

for (const vp of [{ width: 1920, height: 1080 }, { width: 1280, height: 720 }]) {
  test(`pasek ciepła nad kotłownią ${vp.width}×${vp.height}: obrys, cień, płomyk, wypełnienie proporcjonalne do ciepła`, async ({ page, request }, testInfo) => {
    const errors: string[] = [];
    await admin(request, { cmd: 'reset' });
    await page.setViewportSize(vp);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const inj = { heat: 100, color: '#ff5a36', show: false };
    let kot = '';
    await page.routeWebSocket('**/ws', (ws) => {
      const server = ws.connectToServer();
      server.onMessage((m) => {
        if (typeof m !== 'string') { ws.send(m); return; }
        const msg = JSON.parse(m) as { t?: string; map?: { objects?: { id: string; type: string }[] }; state?: Record<string, unknown> };
        if (msg.t === 'world' && msg.map) kot = msg.map.objects?.find((o) => o.type === 'kotlownia')?.id ?? kot;
        if (msg.t === 'state' && msg.state) {
          msg.state.weatherFx = 'none';
          msg.state.overlays = inj.show ? [{ id: kot, bar: { value: inj.heat, max: 100, color: inj.color } }] : [];
          ws.send(JSON.stringify(msg));
        } else ws.send(m);
      });
    });
    collectErrors(page, 'ekran', errors);
    await page.goto('/host');
    await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');
    await page.addStyleTag({ content: '#center { display: none !important; }' });
    expect(kot, 'kotłownia na mapie').not.toBe('');

    // Plansza bez paska – do porównania cienia (ten sam piksel z paskiem ma być ciemniejszy).
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      const c = document.getElementById('c') as HTMLCanvasElement;
      (window as unknown as { base: ImageData }).base = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
    });
    inj.show = true;
    type Bar = { x: number; y: number; w: number; h: number; u: number; frac: number; fillW: number; flame: boolean };
    type Px = [number, number, number, number];
    const look = () => page.evaluate(() => {
      const b = (window as unknown as { __normaBars: () => Bar[] }).__normaBars()[0];
      if (!b) return null;
      const c = document.getElementById('c') as HTMLCanvasElement;
      const g = c.getContext('2d')!;
      const at = (x: number, y: number): Px => [...g.getImageData(x, y, 1, 1).data] as Px;
      const base = (window as unknown as { base: ImageData }).base;
      const was = (x: number, y: number): Px => { const i = (y * base.width + x) * 4; return [base.data[i]!, base.data[i + 1]!, base.data[i + 2]!, 255]; };
      // Piksel cienia (pasek u w prawo i u w dół za obrysem), na którym tło bez paska było najjaśniejsze – tam cień widać.
      let sx = 0, sy = 0, best = -1;
      const cand: [number, number][] = [];
      for (let yy = b.y + b.u; yy < b.y + b.h + 2 * b.u; yy += b.u) cand.push([b.x + b.w + b.u + Math.floor(b.u / 2), yy + Math.floor(b.u / 2)]);
      for (let xx = b.x + b.u; xx < b.x + b.w + 2 * b.u; xx += b.u) cand.push([xx + Math.floor(b.u / 2), b.y + b.h + b.u + Math.floor(b.u / 2)]);
      for (const [cx, cy] of cand) { const p = was(cx, cy); const l = p[0] + p[1] + p[2]; if (l > best) { best = l; sx = cx; sy = cy; } }
      const mid = b.y + Math.floor(b.h / 2);
      // Długość wypełnienia z pikseli: od lewej krawędzi toru, dopóki kolor jest jasny (tor jest ciemny #2a1c0e).
      let painted = 0;
      for (let x = b.x; x < b.x + b.w; x++) { const [r, gg, bb] = at(x, mid); if (r + gg + bb > 200) painted = x - b.x + 1; }
      return {
        bar: b, painted,
        outline: at(b.x - 1, mid), // obrys z lewej (u px)
        shadow: at(sx, sy),
        shadowRef: was(sx, sy), // ten sam piksel bez paska
        top: at(b.x + 2 * b.u, b.y + Math.floor(b.u / 2)), // jasny wierzch wypełnienia
        body: at(b.x + 2 * b.u, mid),
        bottom: at(b.x + 2 * b.u, b.y + b.h - 1 - Math.floor(b.u / 2)), // ciemny spód wypełnienia
        flame: at(b.x - 6 * b.u + Math.floor(b.u / 2), b.y + b.h - 3 * b.u + Math.floor(b.u / 2)),
      };
    });
    const lum = (p: Px): number => p[0] + p[1] + p[2];
    const results: Record<number, NonNullable<Awaited<ReturnType<typeof look>>>> = {};
    for (const [heat, color] of [[100, '#ff5a36'], [50, '#ffb347'], [10, '#6ec6ff']] as const) {
      inj.heat = heat; inj.color = color;
      await expect.poll(async () => (await look())?.bar.frac).toBeCloseTo(heat / 100, 2);
      const r = (await look())!;
      results[heat] = r;
      await shot(page, testInfo, `ekran-pasek-ciepla-${vp.width}-${heat}`);
      // Zbliżenie paska (do obejrzenia): 4× wokół paska z płomykiem.
      const dpr = await page.evaluate(() => devicePixelRatio);
      await page.screenshot({ path: testInfo.outputPath(`pasek-${heat}.png`), clip: { x: (r.bar.x - 14 * r.bar.u) / dpr, y: (r.bar.y - 8 * r.bar.u) / dpr, width: (r.bar.w + 24 * r.bar.u) / dpr, height: (r.bar.h + 16 * r.bar.u) / dpr } });
      await testInfo.attach(`pasek-${heat}`, { path: testInfo.outputPath(`pasek-${heat}.png`) });

      expect(r.bar.u, 'piksel paska ≥ 2 px urządzenia').toBeGreaterThanOrEqual(2);
      expect(r.bar.flame, 'płomyk przy pasku ciepła').toBe(true);
      expect(lum(r.outline), 'ciemny obrys').toBeLessThan(80);
      expect(lum(r.shadow), 'cień w prawo-dół ciemniejszy od tła').toBeLessThan(lum(r.shadowRef) * 0.75 + 1);
      expect(Math.abs(r.painted - r.bar.w * heat / 100), 'wypełnienie proporcjonalne do ciepła').toBeLessThanOrEqual(r.bar.u * 3 + 1);
      expect(lum(r.top), 'jasny wierzch wypełnienia').toBeGreaterThan(lum(r.body));
      expect(lum(r.bottom), 'ciemny spód wypełnienia').toBeLessThan(lum(r.body));
      expect(lum(r.flame), 'płomyk narysowany (jasny)').toBeGreaterThan(200);
    }
    expect(results[100]!.painted).toBeGreaterThan(results[50]!.painted);
    expect(results[50]!.painted).toBeGreaterThan(results[10]!.painted);
    // Kolor wg poziomu (z serwera): wysokie = czerwono-pomarańczowe, niskie = zimne niebieskie.
    expect(results[100]!.body[0] - results[100]!.body[2], '100: ciepły').toBeGreaterThan(100);
    expect(results[10]!.body[2] - results[10]!.body[0], '10: zimny').toBeGreaterThan(60);

    expect(errors, 'błędy w przeglądarce').toEqual([]);
    await admin(request, { cmd: 'reset' });
  });
}

for (const vp of [{ width: 1920, height: 1080 }, { width: 1280, height: 720 }]) {
  test(`pasek nad kotłownią ${vp.width}×${vp.height}: tuż nad dachem własnego budynku, nie nad dymem i nie obok flagi stosu`, async ({ page, request }, testInfo) => {
    const errors: string[] = [];
    await admin(request, { cmd: 'reset' });
    await page.setViewportSize(vp);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const inj = { mode: 'none' as 'none' | 'hidden' | 'bar' };
    let kot = '';
    await page.routeWebSocket('**/ws', (ws) => {
      const server = ws.connectToServer();
      server.onMessage((m) => {
        if (typeof m !== 'string') { ws.send(m); return; }
        const msg = JSON.parse(m) as { t?: string; map?: { objects?: { id: string; type: string }[] }; state?: Record<string, unknown> };
        if (msg.t === 'world' && msg.map) kot = msg.map.objects?.find((o) => o.type === 'kotlownia')?.id ?? kot;
        if (msg.t === 'state' && msg.state) {
          msg.state.weatherFx = 'none';
          msg.state.overlays = inj.mode === 'none' ? [] : inj.mode === 'hidden' ? [{ id: kot, hidden: true }] : [{ id: kot, bar: { value: 60, max: 100, color: '#ffb347' } }];
          ws.send(JSON.stringify(msg));
        } else ws.send(m);
      });
    });
    collectErrors(page, 'ekran', errors);
    await page.goto('/host');
    await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');
    await page.addStyleTag({ content: '#center { display: none !important; }' });
    expect(kot, 'kotłownia na mapie').not.toBe('');
    const snap = (n: string) => page.evaluate((name) => {
      const c = document.getElementById('c') as HTMLCanvasElement;
      const w = window as unknown as { snaps?: Record<string, ImageData> };
      (w.snaps ??= {})[name] = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
    }, n);

    // Bryła kotłowni z pikseli: różnica plansza z budynkiem / bez niego. Dach = pierwszy wiersz, w którym budynek
    // zajmuje ≥ 60% swojej największej szerokości (wąski dym i komin nad dachem się nie liczą).
    await page.waitForTimeout(400); await snap('z');
    inj.mode = 'hidden'; await page.waitForTimeout(400); await snap('bez');
    const body = await page.evaluate(() => {
      const w = window as unknown as { snaps: Record<string, ImageData> };
      const A = w.snaps.z!, B = w.snaps.bez!;
      const rows: { y: number; n: number; x0: number; x1: number }[] = [];
      for (let y = 0; y < A.height; y++) {
        let n = 0, x0 = Infinity, x1 = -1;
        for (let x = 0; x < A.width; x++) {
          const i = (y * A.width + x) * 4;
          if (Math.abs(A.data[i]! - B.data[i]!) + Math.abs(A.data[i + 1]! - B.data[i + 1]!) + Math.abs(A.data[i + 2]! - B.data[i + 2]!) < 30) continue;
          n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x);
        }
        if (n) rows.push({ y, n, x0, x1 });
      }
      const widest = Math.max(...rows.map((r) => r.x1 - r.x0 + 1));
      const roof = rows.find((r) => r.x1 - r.x0 + 1 >= widest * 0.6)!;
      return { top: rows[0]!.y, roof: roof.y, x0: Math.min(...rows.map((r) => r.x0)), x1: Math.max(...rows.map((r) => r.x1)) };
    });
    inj.mode = 'bar';
    await expect.poll(() => page.evaluate(() => (window as unknown as { __normaBars: () => unknown[] }).__normaBars().length)).toBe(1);
    const b = await page.evaluate(() => (window as unknown as { __normaBars: () => { x: number; y: number; w: number; h: number; u: number }[] }).__normaBars()[0]!);
    await shot(page, testInfo, `ekran-pasek-nad-dachem-${vp.width}`);
    const dpr = await page.evaluate(() => devicePixelRatio);
    await page.screenshot({ path: testInfo.outputPath('kotlownia.png'), clip: { x: (body.x0 - 20) / dpr, y: (b.y - 30) / dpr, width: (body.x1 - body.x0 + 40) / dpr, height: (Math.max(body.roof, b.y) - b.y + 200) / dpr } });

    const cx = b.x + b.w / 2, bottom = b.y + b.h + b.u; // dolna krawędź obrysu
    expect(body.roof - body.top, 'nad dachem kotłowni jest wysoki dym (inaczej test niczego nie sprawdza)').toBeGreaterThan(10 * b.u);
    expect(cx, 'środek paska nad budynkiem (x)').toBeGreaterThanOrEqual(body.x0);
    expect(cx, 'środek paska nad budynkiem (x)').toBeLessThanOrEqual(body.x1);
    expect(bottom, 'pasek nad dachem, nie na nim').toBeLessThanOrEqual(body.roof);
    expect(body.roof - bottom, 'pasek tuż nad dachem (mała szczelina)').toBeLessThanOrEqual(4 * b.u);
    expect(b.y, 'pasek niżej niż czubek dymu').toBeGreaterThan(body.top);

    expect(errors, 'błędy w przeglądarce').toEqual([]);
    await admin(request, { cmd: 'reset' });
  });
}

test('ruch ciągły: TV rysuje elfa płynnie między polami (fx/fy z serwera) i elf staje przy budynku', async ({ page, browser, request }, testInfo) => {
  const errors: string[] = [];
  const since = Date.now();
  await admin(request, { cmd: 'reset' });
  collectErrors(page, 'ekran', errors);
  await page.goto('/host');
  await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');

  // „Telefon” bez interfejsu: surowy WebSocket z tej samej strony serwera, wiadomości jak z joysticka (`stick` co 100 ms).
  const phone = await browser.newPage();
  await phone.goto('/health');
  await phone.evaluate(() => new Promise<void>((resolve, reject) => {
    const ws = new WebSocket(`ws://${location.host}/ws`);
    (window as unknown as { ws: WebSocket }).ws = ws;
    ws.onopen = () => {
      ws.send(JSON.stringify({ t: 'hello', role: 'player', token: 'ruchciagly01', ua: 'e2e' }));
      ws.send(JSON.stringify({ t: 'profile', nick: 'Ciagly', color: 'red', role: 'elf' }));
      resolve();
    };
    ws.onerror = () => reject(new Error('ws'));
  }));
  await admin(request, { cmd: 'add_bot' });
  await admin(request, { cmd: 'start' });
  await expect.poll(async () => (await adminState(request)).game.phase.id).toBe('dzien');
  await admin(request, { cmd: 'remove_bots' });
  const me = async () => {
    const p = (await adminState(request)).game.players.find((x) => x.nick === 'Ciagly');
    if (!p) throw new Error('brak elfa');
    return p;
  };
  // Mapa e2e = content/map.json: kopalnia na polach x 0–1, y 9–10; wiersz 9 od x = 2 do 11 wolny.
  await admin(request, { cmd: 'teleport', pid: (await me()).id, x: 11, y: 9 });
  await expect.poll(async () => { const p = await me(); return `${p.x},${p.y}`; }).toBe('11,9');
  await page.waitForTimeout(300);

  type Sample = { t: number; x: number; y: number };
  await page.evaluate((id) => {
    const w = window as unknown as { rec: Sample[]; recOn: boolean; __normaElves: () => { id: string; x: number; y: number }[] };
    w.rec = []; w.recOn = true;
    const tick = (t: number): void => {
      const e = w.__normaElves().find((p) => p.id === id);
      if (e) w.rec.push({ t, x: e.x, y: e.y });
      if (w.recOn) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, (await me()).id);

  // Joystick w stronę kopalni (oś x mapy) przez 2 s: ~13 pól przy 150 ms/pole, a do ściany jest 9 – elf musi się zatrzymać.
  await phone.evaluate(() => new Promise<void>((resolve) => {
    const ws = (window as unknown as { ws: WebSocket }).ws;
    const send = (x: number): void => ws.send(JSON.stringify({ t: 'stick', x, y: 0 }));
    send(-1);
    const iv = setInterval(() => send(-1), 100);
    setTimeout(() => { clearInterval(iv); send(0); resolve(); }, 2000);
  }));
  await shot(page, testInfo, 'ekran-ruch-ciagly-przy-budynku');
  await page.waitForTimeout(300);
  const rec = await page.evaluate(() => { const w = window as unknown as { rec: Sample[]; recOn: boolean }; w.recOn = false; return w.rec; });

  const p = await me();
  expect(`${p.x},${p.y}`, 'serwer: elf na polu obok kopalni').toBe('2,9');
  const moving = rec.filter((s) => s.x < 11 - 0.01 && s.x > 1.8 + 0.01);
  expect(moving.filter((s) => Math.abs(s.x - Math.round(s.x)) > 0.1).length, 'w ruchu elf jest między środkami pól (nie skacze po polach)').toBeGreaterThan(10);
  expect(rec.every((s, i) => i === 0 || s.x <= rec[i - 1]!.x + 1e-9), 'elf nie cofa się').toBe(true);
  expect(rec.every((s) => Math.abs(s.y - 9) < 1e-9), 'tylko w osi x').toBe(true);
  // Ściana kopalni: krawędź pola x = 1 to 1,5 w układzie TV (środek pola = liczba całkowita), promień elfa 0,3.
  expect(Math.min(...rec.map((s) => s.x)), 'elf nie wchodzi w budynek').toBeGreaterThanOrEqual(1.8 - 1e-6);
  expect(rec.at(-1)?.x, 'elf stoi przy ścianie').toBeCloseTo(1.8, 5);
  let stall = 0, still = 0;
  for (let i = 1; i < moving.length; i++) {
    still = moving[i]!.x === moving[i - 1]!.x ? still + moving[i]!.t - moving[i - 1]!.t : 0;
    stall = Math.max(stall, still);
  }
  expect(stall, 'najdłuższy przystanek w trakcie ruchu (ms)').toBeLessThan(80);
  // Gładkość (#gladszy-ruch): w ustalonym chodzie (bez rozpędu i hamowania) prędkość rysowana klatka po klatce ma być
  // równa – bez szarpnięć „dogonić stan z serwera”, bez stojących klatek i bez cofania. Pola/s z kolejnych klatek.
  const t0 = moving[0]!.t + 150, t1 = moving.at(-1)!.t - 150;
  const steady = rec.filter((s) => s.t >= t0 && s.t <= t1);
  const vs: number[] = [];
  let stalls = 0, back = 0;
  for (let i = 1; i < steady.length; i++) {
    const dt = steady[i]!.t - steady[i - 1]!.t, dx = steady[i - 1]!.x - steady[i]!.x;
    if (dt <= 0) continue;
    if (dx === 0) stalls++;
    if (dx < 0) back++;
    vs.push((dx / dt) * 1000);
  }
  const mean = vs.reduce((a, b) => a + b, 0) / vs.length;
  const cv = Math.sqrt(vs.reduce((a, b) => a + (b - mean) ** 2, 0) / vs.length) / mean;
  const ruch = { klatek: vs.length, srednia: +mean.toFixed(2), cv: +cv.toFixed(3), stalls, back, maxV: +Math.max(...vs).toFixed(2), minV: +Math.min(...vs).toFixed(2) };
  console.log('gładkość ruchu', JSON.stringify(ruch));
  expect(stalls, 'stojące klatki w ustalonym chodzie').toBe(0);
  expect(back, 'klatki z cofnięciem').toBe(0);
  expect(cv, 'zmienność prędkości klatka po klatce (odchylenie / średnia)').toBeLessThan(0.15);
  await testInfo.attach('gladkosc-ruchu.json', { body: JSON.stringify({ ruch, rec }), contentType: 'application/json' });

  expect(errors, 'błędy w przeglądarce').toEqual([]);
  expect(await serverErrors(request, since), 'błędy w logu serwera').toEqual([]);
  await phone.close();
  await admin(request, { cmd: 'reset' });
});

test('poczekalnia „plansza na żywo”: dołączający na liście i w radiu, Lud z imionami, wolne miejsca, START, zasady w rogu', async ({ page, browser, request }, testInfo) => {
  // Decyzja: docs/decisions/design/2026-12-07-poczekalnia-plansza-na-zywo.md
  const since = Date.now();
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });
  await admin(request, { cmd: 'add_bot' }); // był już przed otwarciem ekranu – nie jest „nowy”
  collectErrors(page, 'ekran', errors);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/host');
  await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');
  await expect(page.locator('#hSub')).toHaveText(''); // sam tytuł, bez podtytułu

  // Jeden elf: trzy wolne miejsca, START jeszcze niedostępny, Lud pusty.
  const rows = page.locator('#players .p');
  await expect(rows).toHaveCount(1);
  await expect(page.locator('#players .free')).toHaveCount(3);
  await expect(page.locator('#elvesCount')).toHaveText('1/4');
  await expect(rows.first()).not.toHaveClass(/\bnew\b/);
  await expect(page.locator('#start')).toBeVisible();
  await expect(page.locator('#start')).not.toHaveClass(/\bready\b/);
  await expect(page.locator('#startHint')).toHaveText('Potrzeba co najmniej 2 elfów (teraz: 1).');
  await expect(page.locator('#lud')).toHaveText('nikt jeszcze nie ogląda');

  // Drugi elf dołącza przy otwartym ekranie: wyróżniony na liście, ogłoszony w radiu, START gotowy.
  await admin(request, { cmd: 'add_bot' });
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toHaveClass(/\bnew\b/);
  await expect(rows.nth(1).locator('.s')).toHaveText('NOWY!');
  await expect(rows.nth(1).locator('canvas.av')).toBeVisible(); // avatar: sprite elfa w kolorze gracza
  const bot2 = (await adminState(request)).game.players[1];
  await expect(liveToasts(page).last()).toContainText(`${bot2?.nick ?? '?'} wchodzi do gry!`);
  await expect(page.locator('#start')).toHaveClass(/\bready\b/);
  await expect(page.locator('#startHint')).toHaveText('Aby rozpocząć, kliknij Enter.');
  await expect(page.locator('#start kbd'), 'ramka startu bez kwadracika z literą').toHaveCount(0);
  // Ramka startu nad sekcją ELFY: widoczna bez przewijania panelu (legenda klawiszy na dole jest przy 720p pod krawędzią).
  const sb = await box(page.locator('#start'));
  expect(sb.y + sb.height, 'ramka startu nad sekcją ELFY').toBeLessThanOrEqual((await box(page.locator('aside .sec').first())).y);
  expect(sb.y + sb.height, 'ramka startu na ekranie bez przewijania').toBeLessThanOrEqual(720);
  expect(await page.locator('aside').evaluate((el) => el.scrollTop), 'panel nieprzewinięty').toBe(0);
  await shot(page, testInfo, 'ekran-start-gotowy');

  // Osoba z Ludu dołącza telefonem: imię na liście Ludu (wyróżnione) i komunikat radia.
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 } });
  const phone = await ctx.newPage();
  await phone.goto('/join');
  await phone.fill('#nick', 'Staś');
  await phone.locator('#colors button:not([disabled])').first().click(); // pierwsze kolory zajęły boty
  await phone.locator('#goLud').click();
  await expect(page.locator('#ludCount')).toHaveText('1');
  await expect(page.locator('#lud .new')).toHaveText('+ Staś');
  await expect(liveToasts(page).last()).toContainText('Staś dołącza do widzów');

  // Zasady widać od razu (bez klikania) w okienku pod przyciskiem „JAK GRAĆ” w prawym górnym rogu planszy.
  const center = page.locator('#center');
  const rulesBtn = page.locator('#rulesBtn');
  await expect(rulesBtn).toBeVisible();
  await expect(rulesBtn).toHaveText('JAK GRAĆ');
  await expect(center, 'zasady widoczne od razu').toBeVisible();
  await expect(rulesBtn).toHaveAttribute('aria-expanded', 'true');
  const rb = await box(rulesBtn), st0 = await box(page.locator('#stage'));
  expect(rb.x + rb.width / 2, 'przycisk po prawej').toBeGreaterThan(st0.x + st0.width / 2);
  expect(rb.y - st0.y, 'przycisk u góry').toBeLessThan(st0.height * 0.1);
  expect(rb.height, 'przycisk łatwy do kliknięcia').toBeGreaterThanOrEqual(44);
  const arrow = (): Promise<string> => rulesBtn.evaluate((el) => getComputedStyle(el, '::after').transform);
  expect(await arrow(), 'zasady widoczne: strzałka do góry').toBe('matrix(1, 0, 0, -1, 0, 0)');
  await expect(center).toHaveClass(/\bcorner\b/);
  await expect(center.locator('h2')).toHaveText('JAK GRAĆ');
  await expect(center.locator('.line')).toHaveCount(3);
  await expect(center.locator('.line .px-ico')).toHaveCount(3); // każda zasada z ikoną, bez surowych [[id]]
  await expect(center.locator('.line').nth(1).locator('.px-ico--prezent'), 'podbieranie prezentów: ikona prezentu').toBeVisible();
  await expect(center.locator('.px-ico--gwiazda'), 'bez gwiazdki w zasadach').toHaveCount(0);
  await expect(center).not.toContainText('[[');
  const cb = await box(center), stage = await box(page.locator('#stage'));
  expect(cb.width, 'okienko zasad wąskie').toBeLessThan(stage.width / 2);
  expect(cb.x + cb.width / 2, 'okienko zasad po prawej').toBeGreaterThan(stage.x + stage.width / 2);
  expect(cb.y, 'okienko pod przyciskiem').toBeGreaterThanOrEqual(rb.y + rb.height);
  expect(Math.abs(cb.x + cb.width - (rb.x + rb.width)), 'okienko równo z prawą krawędzią przycisku').toBeLessThanOrEqual(1);
  await page.waitForTimeout(600); // koniec wjazdu komunikatów
  for (const hb of await Promise.all((await page.locator('#hLeft > .box:visible').all()).map(box))) expect(overlaps(cb, hb), 'zasady na ramce HUD-u').toBe(false);
  for (const tb of await Promise.all((await liveToasts(page).all()).map(box))) expect(overlaps(tb, cb), 'komunikat na zasadach').toBe(false);
  // Oba ogłoszenia widoczne naraz (panel w rogu nie zabiera miejsca pod HUD-em).
  await expect(liveToasts(page).filter({ hasText: 'wchodzi do gry!' }).last()).toBeVisible();
  await expect(liveToasts(page).filter({ hasText: 'Staś dołącza do widzów' })).toBeVisible();
  await shot(page, testInfo, 'ekran-poczekalnia-na-zywo');
  // Kliknięcie chowa zasady (strzałka V w dół), drugie znowu je pokazuje; fokus nie zostaje na przycisku (Enter startuje partię).
  await rulesBtn.click();
  await expect(center).toBeHidden();
  await expect(rulesBtn).toHaveAttribute('aria-expanded', 'false');
  expect(await arrow(), 'schowane: strzałka V w dół').toBe('none');
  await expect(rulesBtn, 'po kliknięciu fokus nie zostaje na przycisku').not.toBeFocused();
  await shot(page, testInfo, 'ekran-poczekalnia-zasady-zwiniete');
  await rulesBtn.click();
  await expect(center).toBeVisible();
  await expect(rulesBtn).toHaveAttribute('aria-expanded', 'true');

  // Po kilku sekundach wyróżnienie znika (lista nie „krzyczy” bez końca).
  await expect(rows.nth(1)).not.toHaveClass(/\bnew\b/, { timeout: 12_000 });
  await expect(page.locator('#lud .new')).toHaveCount(0);

  // Klawisz S już nie startuje (start tylko Enterem).
  await page.keyboard.press('s');
  await page.waitForTimeout(500);
  expect((await adminState(request)).game.phase.id, 'S nie startuje partii').toBe('lobby');
  // Start klawiszem Enter: zasady znikają z rogu, START i wolne miejsca też, widzowie zostają na liście.
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await adminState(request)).game.phase.id).toBe('dzien');
  await expect(page.locator('#start')).toBeHidden();
  await expect(page.locator('#players .free')).toHaveCount(0);
  await expect(center).not.toHaveClass(/\bcorner\b/);
  await expect(page.locator('#lud')).toHaveText('Staś');
  await shot(page, testInfo, 'ekran-pasek-boczny-dzien');

  await ctx.close();
  expect(errors, 'błędy w przeglądarce').toEqual([]);
  expect(await serverErrors(request, since), 'błędy w logu serwera').toEqual([]);
  await admin(request, { cmd: 'reset' });
});

test('poczekalnia: pole „losowa mapa (test)” – domyślnie mapa wzorcowa, zaznaczenie losuje mapę na TV, odznaczenie wraca', async ({ page, request }, testInfo) => {
  // Decyzja: docs/decisions/design/2026-12-07-mapa-wzorcowa-domyslnie.md
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });
  collectErrors(page, 'ekran', errors);
  // Mapy, które TV dostaje od serwera (wiadomość `world`), w kolejności.
  const worlds: string[] = [];
  page.on('websocket', (ws) => ws.on('framereceived', (f) => {
    if (typeof f.payload !== 'string') return;
    const m: unknown = JSON.parse(f.payload);
    if (typeof m === 'object' && m !== null && 't' in m && m.t === 'world' && 'map' in m) worlds.push(JSON.stringify(m.map));
  }));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/host');
  await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');

  await openSettings(page);
  const label = page.locator('#randomMapBox'), input = page.locator('#randomMap');
  await expect(label).toBeVisible();
  await expect(label).toHaveText('losowa mapa (test)');
  await expect(input, 'domyślnie mapa wzorcowa').not.toBeChecked();
  expect((await box(label)).height, 'wiersz pola ≥ 44 px').toBeGreaterThanOrEqual(44);
  await expect.poll(() => worlds.length).toBeGreaterThan(0);
  const reference = worlds[worlds.length - 1];

  // Zaznaczenie: od razu nowa mapa na TV.
  await label.click();
  await expect(input).toBeChecked();
  await expect.poll(() => worlds[worlds.length - 1] !== reference, 'TV dostaje losową mapę').toBe(true);
  await expect(input, 'pole nie trzyma fokusu (klawisze prowadzącego)').not.toBeFocused();
  await page.waitForTimeout(300); // klatka z nową mapą
  await shot(page, testInfo, 'ekran-poczekalnia-losowa-mapa');

  // Odznaczenie: z powrotem mapa wzorcowa.
  await label.click();
  await expect(input).not.toBeChecked();
  await expect.poll(() => worlds[worlds.length - 1] === reference, 'TV wraca do mapy wzorcowej').toBe(true);

  // W trakcie partii pola nie ma.
  await admin(request, { cmd: 'add_bot' });
  await admin(request, { cmd: 'add_bot' });
  await admin(request, { cmd: 'start' });
  await expect.poll(async () => (await adminState(request)).game.phase.id).toBe('dzien');
  await expect(label).toBeHidden();

  expect(errors, 'błędy w przeglądarce').toEqual([]);
  await admin(request, { cmd: 'reset' });
});

// USTAWIENIA na dole paska (decyzja: docs/decisions/design/2026-12-07-ustawienia-na-tv.md): partia tylko w poczekalni
// (długość dnia, liczba dni, bot), ekran zapamiętany w przeglądarce (głośność efektów, legenda klawiszy, animacje).
test('USTAWIENIA: krótszy dzień i bot z poczekalni, ustawienia ekranu zostają po odświeżeniu', async ({ page, request }, testInfo) => {
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });
  collectErrors(page, 'ekran', errors);
  await page.goto('/host');
  await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');

  const settings = page.locator('#settings');
  await expect(settings.locator('.set-body')).toBeHidden(); // zwinięte, dopóki ktoś nie kliknie
  await settings.locator('summary').click();
  await expect(page.locator('#setMatch')).toBeVisible();
  const daySec = page.locator('#matchSettings [data-setting="daySec"]');
  await expect(daySec.locator('button.sel')).toHaveText('90 s');
  await expect(page.locator('#matchSettings [data-setting="days"] button.sel')).toHaveText('4');
  await daySec.getByRole('button', { name: '60 s' }).click();
  await expect(daySec.locator('button.sel'), 'wybór potwierdzony przez serwer').toHaveText('60 s');

  await page.locator('#addBot').click();
  await page.locator('#addBot').click();
  await expect(page.locator('#players .p').filter({ hasText: 'bot' })).toHaveCount(2);

  // Ekran: efekty ściszone, legenda klawiszy schowana, animacje planszy wyłączone.
  await page.locator('#sfxVolume').fill('0');
  await expect(page.locator('#sfxVolumeVal')).toHaveText('0%');
  await page.locator('label:has(#setKeys)').click();
  await expect(page.locator('#keys')).toBeHidden();
  await page.locator('label:has(#setAnim)').click();
  await expect(page.locator('#setAnim')).not.toBeChecked();
  // Równe odstępy: każda opcja to wiersz tej samej wysokości, a odstępy między wierszami w grupie są takie same.
  for (const grp of await page.locator('#settings .set-grp:visible').all()) {
    const rows = await grp.locator('.chk:visible, .set-row:visible, .vol label:visible').evaluateAll((els) =>
      els.map((e) => e.getBoundingClientRect()).sort((a, b) => a.top - b.top).map((r) => ({ top: r.top, h: r.height })));
    expect(rows.length, 'opcje w grupie').toBeGreaterThanOrEqual(4);
    for (const r of rows) expect(Math.abs(r.h - (rows[0]?.h ?? 0)), 'wiersze opcji tej samej wysokości').toBeLessThanOrEqual(1);
    const gaps = rows.slice(1).map((r, i) => r.top - ((rows[i]?.top ?? 0) + (rows[i]?.h ?? 0)));
    expect(Math.max(...gaps) - Math.min(...gaps), `równe odstępy między opcjami: ${gaps.join(', ')}`).toBeLessThanOrEqual(1);
  }
  // „+ dodaj bota” w wierszu „boty”, przy prawej krawędzi – jak przyciski wyboru nad nim.
  const botBtn = await box(page.locator('#addBot')), segEnd = await box(page.locator('#matchSettings .seg').first());
  expect(Math.abs(botBtn.x + botBtn.width - (segEnd.x + segEnd.width)), 'przycisk bota równo z prawą krawędzią wyborów').toBeLessThanOrEqual(1);
  await shot(page, testInfo, 'ekran-ustawienia');

  // Start: dzień trwa minutę, a część PARTIA znika (zmiana tylko w poczekalni).
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await adminState(request)).game.phase.id).toBe('dzien');
  await expect(page.locator('#hTime')).toHaveText(/^(1:00|0:5\d)$/);
  await expect(page.locator('#setMatch')).toBeHidden();

  // Po odświeżeniu: sekcja otwarta, efekty 0%, legenda schowana, animacje wyłączone.
  await page.reload();
  await expect(page.locator('#settings .set-body')).toBeVisible();
  await expect(page.locator('#sfxVolumeVal')).toHaveText('0%');
  await expect(page.locator('#keys')).toBeHidden();
  await expect(page.locator('#setAnim')).not.toBeChecked();

  expect(errors, 'błędy w przeglądarce').toEqual([]);
  await admin(request, { cmd: 'reset' });
});
