// E2E ekranu gry: komunikaty radia (toasty) czytelne z 3 m – duża czcionka, ikona typu, wjazd z boku,
// limit naraz, bez nachodzenia na HUD i panel fazy, płynne zniknięcie. Zrzuty: test-results/zrzuty/ekran-komunikaty*.png
import { test, expect, type Locator, type Page } from '@playwright/test';
import type { Toast } from '../src/shared/screens.ts';
import type { HostState } from '../src/shared/protocol.ts';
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
  await expect.poll(async () => (await adminState(request)).game.phase.id).toBe('runda');

  const toast = liveToasts(page).first();
  await expect(toast).toBeVisible();
  await expect(toast).toContainText('Runda 1');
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
  await shot(page, testInfo, 'ekran-komunikat-runda');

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
  await expect.poll(async () => (await adminState(request)).game.phase.id).toBe('runda');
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

  // Bez dołożonych zostaje „Runda 1” z serwera – znika po swoich 6 s.
  extra = [];
  await expect(page.locator('#toasts .toast')).toHaveCount(0, { timeout: 12_000 });
  expect(errors, 'błędy w przeglądarce').toEqual([]);
  await admin(request, { cmd: 'reset' });
});

// ------------------------------------------------------------------ E6: dźwięk
// Efekty 8-bit z różnicy stanów, odblokowanie po geście, wyciszenie klawiszem M.
// AudioContext podmieniamy na atrapę liczącą uruchomione źródła dźwięku; stany z serwera podmieniamy przez routeWebSocket.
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
  await page.goto('/host');
  await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');

  // Przed gestem: podpowiedź, brak AudioContext, efekty nie grają (i nic nie wybucha).
  await expect(page.locator('#soundHint')).toHaveText('🔇 kliknij, aby włączyć dźwięk');
  await shot(page, testInfo, 'ekran-dzwiek-podpowiedz');
  patch = (s) => { s.toasts.push({ id: 7001, text: 'Uwaga! Lód pęka', tone: 'warn' }); };
  await expect.poll(async () => (await probe(page)).cues.length).toBeGreaterThan(0);
  expect(await probe(page)).toMatchObject({ ctxCount: 0, sources: 0, cues: [{ cue: 'alarm', audible: false }] });

  // Gest (kliknięcie) odblokowuje dźwięk: podpowiedź znika, gra cicha muzyka w tle.
  await page.mouse.click(400, 400);
  await expect(page.locator('#soundHint')).toBeHidden();
  expect((await probe(page)).ctxCount).toBe(1);
  await expect.poll(async () => (await probe(page)).sources, 'muzyka w tle').toBeGreaterThan(0);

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
  await expectCue('werdykt', (s) => { s.weatherFx = 'blizzard'; s.phase = { ...s.phase, id: 'werdykt', title: 'WERDYKT' }; });
  await expectCue('faza', (s) => { s.weatherFx = 'blizzard'; s.phase = { ...s.phase, id: 'dzien', title: 'DZIEŃ' }; });

  // M wycisza: podpowiedź, zapamiętane w localStorage, cisza mimo zdarzeń.
  await page.keyboard.press('m');
  await expect(page.locator('#soundHint')).toHaveText('🔇 dźwięk wyłączony (M)');
  expect(await page.evaluate(() => localStorage.getItem('norma.mute'))).toBe('1');
  await page.waitForTimeout(500); // muzyka zaplanowana z wyprzedzeniem dogrywa
  const silent = (await probe(page)).sources;
  patch = (s) => { s.weatherFx = 'blizzard'; s.toasts.push({ id: 7004, text: 'Uwaga! Komisarz idzie', tone: 'warn' }); };
  await expect.poll(async () => (await probe(page)).cues.some((c) => c.cue === 'alarm' && !c.audible)).toBe(true);
  await page.waitForTimeout(400);
  expect((await probe(page)).sources, 'wyciszony ekran nic nie gra').toBe(silent);

  // Wyciszenie przetrwa przeładowanie; M (też jako pierwszy gest) włącza dźwięk z powrotem.
  patch = () => undefined;
  await page.reload();
  await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');
  await page.keyboard.press('m');
  await expect(page.locator('#soundHint')).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('norma.mute'))).toBe('0');
  await expect.poll(async () => (await probe(page)).sources, 'muzyka po włączeniu').toBeGreaterThan(0);

  expect(errors, 'błędy w przeglądarce').toEqual([]);
  await admin(request, { cmd: 'reset' });
});
