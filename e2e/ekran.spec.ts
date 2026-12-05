// E2E ekranu gry: komunikaty radia (toasty) czytelne z 3 m – duża czcionka, ikona typu, wjazd z boku,
// limit naraz, bez nachodzenia na HUD i panel fazy, płynne zniknięcie. Zrzuty: test-results/zrzuty/ekran-komunikaty*.png
import { test, expect, type Locator, type Page } from '@playwright/test';
import type { Toast } from '../src/shared/screens.ts';
import { admin, adminState, collectErrors, serverErrors, shot } from './util.ts';

const MIN_FONT_PX = 24; // przy 1280×720 – na TV 1080p czcionka rośnie (clamp w host.html)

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
  await expect(toast.locator('.ico')).toHaveText('📻');
  expect(await fontPx(toast), 'czcionka komunikatu czytelna z 3 m').toBeGreaterThanOrEqual(MIN_FONT_PX);

  // Wjazd z boku: zaraz po pojawieniu się element jest przesunięty w lewo, po animacji stoi przy lewej krawędzi.
  const anim = await toast.evaluate((el) => getComputedStyle(el).animationName);
  expect(anim).toBe('toastIn');
  await page.waitForTimeout(600);
  const b = await box(toast);
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(overlaps(b, await box(page.locator('#hud'))), 'komunikat nie zasłania HUD-u').toBe(false);
  await shot(page, testInfo, 'ekran-komunikat-dzien');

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
    { id: 9003, text: 'Radio Elfów: zaczyna padać śnieg', tone: 'info' },
    { id: 9004, text: 'Uwaga! Lód na jeziorze pęka', tone: 'warn' },
    { id: 9005, text: 'Brawo! Norma wyrobiona w 80%', tone: 'good' },
  ];

  // Poczekalnia: duży panel fazy na środku – mieści się tylko najnowszy komunikat, pod panelem.
  extra = five;
  await expect(liveToasts(page)).toHaveCount(1);
  await expect(liveToasts(page)).toContainText('Norma wyrobiona');
  await expect(page.locator('#center')).toBeVisible();
  await page.waitForTimeout(600);
  expect(overlaps(await box(liveToasts(page)), await box(page.locator('#center'))), 'komunikat na panelu fazy').toBe(false);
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

  const icons = { info: '📻', warn: '⚠️', good: '✅' } as const;
  for (const tone of ['info', 'warn', 'good'] as const) {
    const t = page.locator(`#toasts .toast.${tone}`);
    await expect(t).toBeVisible();
    await expect(t.locator('.ico')).toHaveText(icons[tone]);
    expect(await fontPx(t), `czcionka komunikatu ${tone}`).toBeGreaterThanOrEqual(MIN_FONT_PX);
  }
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

test('kopiący elf: duży, animowany ⛏️ nad głową – widać z daleka, kto nie patrzy na TV', async ({ page, request }, testInfo) => {
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });

  // Jeden elf na stałym polu (spawn z mapy), bez śniegu: na planszy rusza się wtedy tylko plakietka nad głową.
  let busy = false;
  let spawn: [number, number] = [0, 0];
  await page.routeWebSocket('**/ws', (ws) => {
    const server = ws.connectToServer();
    server.onMessage((m) => {
      if (typeof m !== 'string') { ws.send(m); return; }
      const msg = JSON.parse(m) as { t?: string; map?: { spawns?: [number, number][] }; state?: Record<string, unknown> };
      if (msg.t === 'world' && msg.map?.spawns?.length) spawn = msg.map.spawns.at(-1) ?? spawn;
      if (msg.t === 'state' && msg.state) {
        msg.state.weatherFx = 'thaw';
        msg.state.players = [{
          id: 'kopacz', nick: 'Kopacz', color: 'red', role: 'elf', slot: 0, x: spawn[0], y: spawn[1], facing: 'down',
          connected: true, isBot: false, rtt: null, carrySprite: null, badge: busy ? '⛏️' : null, progress: null, lastActionAt: 0, lastBumpAt: 0,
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
    return { n, w: n ? (x1 - x0 + 1) / dpr : 0, h: n ? (y1 - y0 + 1) / dpr : 0 };
  }, [a, b] as const);

  await page.waitForTimeout(500);
  await snap('idle');
  busy = true;
  await page.waitForTimeout(500);
  await snap('busy1');
  await shot(page, testInfo, 'ekran-kopiacy-elf');
  await page.waitForTimeout(110); // ~1/4 zamachu kilofa
  await snap('busy2');

  const big = await diff('idle', 'busy1');
  expect(big.n, 'plakietka w ogóle się narysowała').toBeGreaterThan(200);
  expect(big.w, 'szerokość plakietki (px CSS)').toBeGreaterThanOrEqual(30);
  expect(big.h, 'wysokość plakietki (px CSS)').toBeGreaterThanOrEqual(30);

  const moving = await diff('busy1', 'busy2');
  expect(moving.n, 'plakietka się rusza (kilof macha, poświata pulsuje)').toBeGreaterThan(50);

  // Koniec minigierki: plakietka znika, plansza wraca do stanu sprzed.
  busy = false;
  await page.waitForTimeout(500);
  await snap('after');
  expect((await diff('idle', 'after')).n, 'po minigierce nic nie zostaje nad głową').toBeLessThan(20);

  expect(errors, 'błędy w przeglądarce').toEqual([]);
  await admin(request, { cmd: 'reset' });
});
