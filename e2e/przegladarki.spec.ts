// E2E na trzech silnikach przeglądarek: Chromium (Chrome, Android), Firefox (Gecko), WebKit (Safari, iPhone).
// Ten plik uruchamia każdy projekt z playwright.config.ts – te same asercje muszą przejść na każdym silniku,
// czyli gracz widzi i robi to samo niezależnie od przeglądarki. Porównanie układów między silnikami „obok siebie”:
// e2e/przegladarki-porownanie.spec.ts. Uruchom tylko te testy: npx playwright test przegladarki
// Zrzuty: test-results/zrzuty/przegladarki-<silnik>-*.png
import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';
import { test, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { BLOCKING_GROUND, type MapObject } from '../src/shared/map.ts';
import { loadMapFile } from '../src/server/game/map.ts';
import { admin, adminState, collectErrors, serverErrors, shot } from './util.ts';
import { isEngine, joinAsElf, layoutOf, overflow, phoneOptions, type Engine } from './przegladarki-wspolne.ts';

const MAP = loadMapFile('content/map.json');
const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]] as const;
const MIN_TOUCH_PX = 44;

function engineOf(browserName: string): Engine {
  if (!isEngine(browserName)) throw new Error(`nieznany silnik: ${browserName}`);
  return browserName;
}

async function phoneContext(browser: Browser, engine: Engine, landscape = false): Promise<BrowserContext> {
  return browser.newContext(phoneOptions(engine, landscape));
}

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

// ------------------------------------------------------------------ ekran gry (TV)
test('ekran gry: poczekalnia z kodem QR, plansza się rysuje, klawisze S i P prowadzącego', async ({ page, request, browserName }, testInfo) => {
  const engine = engineOf(browserName);
  const since = Date.now();
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });
  await admin(request, { cmd: 'add_bot' });
  await admin(request, { cmd: 'add_bot' });

  collectErrors(page, `ekran ${engine}`, errors);
  await page.goto('/host');
  await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');
  await expect(page.locator('#qr svg')).toBeVisible(); // kod QR (SVG z serwera) do zeskanowania telefonem
  await expect(page.locator('#players')).toContainText((await adminState(request)).game.players[0]?.nick ?? '?');

  // Plansza na <canvas>: po chwili ma dużo różnych kolorów (mapa, budynki), a nie jednolite tło.
  await expect.poll(() => page.evaluate(() => {
    const c = document.getElementById('c');
    if (!(c instanceof HTMLCanvasElement) || !c.width || !c.height) return 0;
    const ctx = c.getContext('2d');
    if (!ctx) return 0;
    const colors = new Set<number>();
    for (let gy = 1; gy < 24; gy++) for (let gx = 1; gx < 32; gx++) {
      const d = ctx.getImageData(Math.floor(c.width * gx / 32), Math.floor(c.height * gy / 24), 1, 1).data;
      colors.add(((d[0] ?? 0) << 16) | ((d[1] ?? 0) << 8) | (d[2] ?? 0));
    }
    return colors.size;
  }), { message: 'różne kolory na planszy (plansza się rysuje)' }).toBeGreaterThan(8);
  const canvas = await page.locator('#c').boundingBox();
  expect(canvas?.width ?? 0, 'plansza na całą szerokość okna').toBeGreaterThan(1280 * 0.5);
  expect(await overflow(page), 'ekran gry bez paska przewijania').toEqual({ x: 0, y: 0 });
  await shot(page, testInfo, `przegladarki-${engine}-ekran-poczekalnia`);

  // Enter = start partii (klawiatura prowadzącego), P = pauza i wznowienie.
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await adminState(request)).game.phase.id).toBe('dzien');
  await expect(page.locator('#hPhase')).not.toHaveText('POCZEKALNIA');
  await page.keyboard.press('p');
  await expect(page.locator('#pause')).toBeVisible();
  await expect.poll(async () => (await adminState(request)).game.phase.paused).toBe(true);
  await shot(page, testInfo, `przegladarki-${engine}-ekran-pauza`);
  await page.keyboard.press('p');
  await expect(page.locator('#pause')).toBeHidden();
  await expect.poll(async () => (await adminState(request)).game.phase.paused).toBe(false);
  await shot(page, testInfo, `przegladarki-${engine}-ekran-gra`);

  expect(errors, 'błędy w przeglądarce').toEqual([]);
  expect(await serverErrors(request, since), 'błędy w logu serwera').toEqual([]);
});

// ------------------------------------------------------------------ telefon: cała ścieżka gracza
test('telefon: dołączenie palcem, joystick rusza elfem, AKCJA w kopalni otwiera minigierkę, ankieta w Wigilii', async ({ browser, request, browserName }, testInfo) => {
  const engine = engineOf(browserName);
  const since = Date.now();
  const errors: string[] = [];
  const nick = `X${engine.slice(0, 5).toUpperCase()}`;
  await admin(request, { cmd: 'reset' });
  await admin(request, { cmd: 'add_bot' });

  const ctx = await phoneContext(browser, engine);
  const phone = await ctx.newPage();
  collectErrors(phone, `telefon ${engine}`, errors);
  await joinAsElf(phone, nick);
  await expect(phone.locator('#dpad')).toBeVisible();
  await expect(phone.locator('#act')).toBeVisible();

  await admin(request, { cmd: 'start' });
  await expect.poll(async () => (await adminState(request)).game.phase.id).toBe('dzien');
  await expect(phone.locator('#hPhase')).not.toBeEmpty();
  const me = async () => {
    const p = (await adminState(request)).game.players.find((x) => x.nick === nick);
    if (!p) throw new Error(`brak gracza ${nick}`);
    return p;
  };
  const taken = async () => new Set((await adminState(request)).game.players.filter((p) => p.nick !== nick).map((p) => `${p.x},${p.y}`));

  // Joystick (Pointer Events + setPointerCapture): wychylenie w dół-w prawo i przytrzymanie = elf idzie 'right' (x rośnie).
  const run = freeRunRight(5, await taken());
  if (!run) throw new Error('brak wolnego pasa na mapie');
  await admin(request, { cmd: 'teleport', pid: (await me()).id, x: run[0], y: run[1] });
  await expect.poll(async () => (await me()).x).toBe(run[0]);
  const pad = await phone.locator('#dpad').boundingBox();
  if (!pad) throw new Error('brak joysticka');
  const c = { x: pad.x + pad.width / 2, y: pad.y + pad.height / 2 };
  const reach = pad.width * 0.32 * 1.4 / Math.SQRT2;
  await phone.mouse.move(c.x, c.y);
  await phone.mouse.down();
  await phone.mouse.move(c.x + reach, c.y + reach, { steps: 5 });
  await phone.waitForTimeout(900);
  await shot(phone, testInfo, `przegladarki-${engine}-telefon-joystick`);
  await phone.mouse.up();
  await expect.poll(async () => (await me()).x - run[0], { message: 'elf poszedł w prawo po wychyleniu joysticka', timeout: 3000 }).toBeGreaterThanOrEqual(2);
  expect((await me()).y, 'ruch tylko w jednej osi serwera').toBe(run[1]);
  // Po puszczeniu gałki elf stoi.
  await phone.waitForTimeout(400);
  const stopped = await me();
  await phone.waitForTimeout(600);
  expect(await me(), 'po puszczeniu joysticka elf stoi').toMatchObject({ x: stopped.x, y: stopped.y });

  // AKCJA palcem przy kopalni = minigierka z serwera rysuje się w telefonie; zamknięcie wraca do joysticka.
  const mine = MAP.objects.find((o) => o.type === 'kopalnia');
  if (!mine) throw new Error('brak kopalni na mapie');
  const tile = freeTileNextTo(mine, await taken());
  if (!tile) throw new Error('brak wolnego pola przy kopalni');
  await admin(request, { cmd: 'teleport', pid: (await me()).id, x: tile[0], y: tile[1] });
  await expect.poll(async () => (await me()).x).toBe(tile[0]);
  await expect(phone.locator('#act')).not.toHaveClass(/\boff\b/);
  await phone.locator('#act').tap();
  await expect(phone.locator('#c-minigame')).toBeVisible();
  await expect(phone.locator('#mgTitle')).not.toBeEmpty();
  expect(await phone.locator('#mgRoot > *').count(), 'minigierka narysowała się w telefonie').toBeGreaterThan(0);
  expect(await overflow(phone), 'minigierka bez przewijania strony').toEqual({ x: 0, y: 0 });
  await shot(phone, testInfo, `przegladarki-${engine}-telefon-minigierka`);
  await phone.locator('#mgCancel').tap();
  await expect(phone.locator('#c-minigame')).toBeHidden();
  await expect(phone.locator('#dpad')).toBeVisible();

  // Koniec partii (dzień bez prezentów = Lista niegrzecznych → Wigilia): ankieta na telefonie to ekran wyboru.
  // Tapnięcie odpowiedzi = wiadomość do serwera i następne pytanie od serwera.
  for (let i = 0; i < 10 && (await adminState(request)).game.phase.id !== 'wigilia'; i++) await admin(request, { cmd: 'skip' });
  expect((await adminState(request)).game.phase.id).toBe('wigilia');
  await expect(phone.locator('#c-choice')).toBeVisible();
  await expect(phone.locator('#chText')).toContainText('1/');
  const options = phone.locator('#options button');
  await expect.poll(() => options.count(), { message: 'odpowiedzi w ankiecie' }).toBeGreaterThan(1);
  for (const b of await options.all()) {
    const bb = await b.boundingBox();
    expect.soft(Math.min(bb?.width ?? 0, bb?.height ?? 0), `przycisk „${await b.innerText()}” na palec`).toBeGreaterThanOrEqual(MIN_TOUCH_PX);
  }
  expect(await overflow(phone), 'ekran wyboru bez przewijania w bok').toMatchObject({ x: 0 });
  await shot(phone, testInfo, `przegladarki-${engine}-telefon-ankieta`);
  await options.last().tap();
  await expect(phone.locator('#chText'), 'po odpowiedzi następne pytanie').toContainText('2/');

  await ctx.close();
  expect(errors, 'błędy w przeglądarce').toEqual([]);
  expect(await serverErrors(request, since), 'błędy w logu serwera').toEqual([]);
});

// ------------------------------------------------------------------ telefon: układ w pionie i poziomie
for (const landscape of [false, true]) {
  const orient = landscape ? 'poziom' : 'pion';
  test(`telefon (${orient}): profil i ekran gry mieszczą się bez przewijania, kontrolki na palec i nie nachodzą na siebie`, async ({ browser, request, browserName }, testInfo) => {
    const engine = engineOf(browserName);
    const errors: string[] = [];
    await admin(request, { cmd: 'reset' });
    const ctx = await phoneContext(browser, engine, landscape);
    const phone = await ctx.newPage();
    collectErrors(phone, `telefon ${engine}`, errors);
    const vw = phone.viewportSize();
    if (!vw) throw new Error('brak rozmiaru ekranu');
    const inside = (b: { x: number; y: number; w: number; h: number } | null | undefined, what: string): void => {
      expect(b, `${what} widoczny`).toBeTruthy();
      if (!b) return;
      expect.soft(b.x, `${what}: lewa krawędź na ekranie`).toBeGreaterThanOrEqual(-1);
      expect.soft(b.y, `${what}: górna krawędź na ekranie`).toBeGreaterThanOrEqual(-1);
      expect.soft(b.x + b.w, `${what}: prawa krawędź na ekranie`).toBeLessThanOrEqual(vw.width + 1);
      expect.soft(b.y + b.h, `${what}: dolna krawędź na ekranie`).toBeLessThanOrEqual(vw.height + 1);
    };

    if (!landscape) {
      await phone.goto('/join');
      await phone.locator('#colors button').first().waitFor();
      const prof = await layoutOf(phone, ['#nick', '#colors', '#go', '#goLud']);
      // Profil to formularz: może się przewijać w pionie (mały iPhone), ale nic nie wystaje w bok.
      for (const [sel, b] of Object.entries(prof)) inside(b && { ...b, y: 0, h: Math.min(b.h, vw.height) }, sel);
      expect.soft(prof['#go']?.h ?? 0, '„Dołącz” na palec').toBeGreaterThanOrEqual(MIN_TOUCH_PX);
      for (const b of await phone.locator('#colors button').all()) {
        const bb = await b.boundingBox();
        expect.soft(Math.min(bb?.width ?? 0, bb?.height ?? 0), 'kolor do wyboru na palec').toBeGreaterThanOrEqual(MIN_TOUCH_PX * 0.75);
      }
      expect(await overflow(phone), 'profil bez przewijania w bok').toMatchObject({ x: 0 });
      await shot(phone, testInfo, `przegladarki-${engine}-telefon-profil`);
    }

    await joinAsElf(phone, `U${engine.slice(0, 4).toUpperCase()}`);
    await expect(phone.locator('#act')).toBeVisible();
    const game = await layoutOf(phone, ['#head', '#dpad', '#act']);
    for (const [sel, b] of Object.entries(game)) inside(b, sel);
    const pad = game['#dpad'], act = game['#act'];
    expect(Math.min(pad?.w ?? 0, pad?.h ?? 0), 'joystick duży').toBeGreaterThanOrEqual(MIN_TOUCH_PX * 2);
    expect(Math.min(act?.w ?? 0, act?.h ?? 0), 'AKCJA na palec').toBeGreaterThanOrEqual(MIN_TOUCH_PX);
    if (pad && act) {
      const overlap = pad.x < act.x + act.w && act.x < pad.x + pad.w && pad.y < act.y + act.h && act.y < pad.y + pad.h;
      expect(overlap, 'joystick i AKCJA nie nachodzą na siebie').toBe(false);
    }
    expect(Math.abs((pad?.w ?? 0) - (pad?.h ?? 0)), 'podstawa joysticka jest okrągła/kwadratowa').toBeLessThanOrEqual(2);
    expect(await overflow(phone), 'ekran gry bez przewijania').toEqual({ x: 0, y: 0 });
    // Ekran gry nie przewija się ani nie powiększa dotykiem (touch-action z join.html działa w każdym silniku).
    expect(await phone.evaluate(() => getComputedStyle(document.getElementById('s-game') ?? document.body).touchAction)).toBe('none');
    await shot(phone, testInfo, `przegladarki-${engine}-telefon-gra-${orient}`);

    await ctx.close();
    expect(errors, 'błędy w przeglądarce').toEqual([]);
  });
}

// ------------------------------------------------------------------ minigierki
// Każda minigierka z rejestru na tym silniku: rysuje się, przeżywa tapnięcia i przeciągnięcia, sprząta timery i nasłuchiwacze.
// Pełniejsza wersja tylko na Chromium: e2e/minigierki.spec.ts (oba poziomy, dłuższy chaos).
const MG_DIR = 'src/client/phone/minigames';
const MG_IDS = fs.readdirSync(MG_DIR)
  .filter((f) => f.endsWith('.ts') && !f.startsWith('_') && f !== 'index.ts' && f !== 'types.ts')
  .map((f) => /\bid:\s*'([^']+)'/.exec(fs.readFileSync(path.join(MG_DIR, f), 'utf8'))?.[1])
  .filter((id): id is string => !!id);

let mgBundle = '';
let mgCss = '';
async function mgHarness(page: Page): Promise<void> {
  if (!mgBundle) {
    const r = await esbuild.build({ entryPoints: ['e2e/harness/minigierki.ts'], bundle: true, write: false, format: 'iife', target: 'es2020', logLevel: 'silent' });
    mgBundle = r.outputFiles[0]?.text ?? '';
    mgCss = /<style>([\s\S]*?)<\/style>/.exec(fs.readFileSync('public/join.html', 'utf8'))?.[1] ?? '';
  }
  // Strona podstawiona pod adres serwera gry: ten sam origin, więc fonty i pixel.css jak u gracza, ale bez kodu telefonu.
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">
    <link rel="stylesheet" href="/assets/ui/pixel.css"><style>${mgCss}</style></head>
    <body class="px-ui"><section id="s-game" class="screen on"><div id="c-minigame" style="display:flex; flex-direction:column; gap:10px; flex:1; min-height:0">
    <h2 id="mgTitle"></h2><div id="mgRoot"></div></div></section></body></html>`;
  await page.route('**/__minigierki', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
  await page.goto('/__minigierki');
  await page.addScriptTag({ content: mgBundle });
}

for (const id of MG_IDS) {
  test(`minigierka „${id}”: rysuje się, działa palcem i przeciąganiem, sprząta po sobie`, async ({ browser, browserName }, testInfo) => {
    const engine = engineOf(browserName);
    const errors: string[] = [];
    const ctx = await phoneContext(browser, engine);
    const page = await ctx.newPage();
    collectErrors(page, `${id} ${engine}`, errors);
    await mgHarness(page);
    const title = await page.evaluate((i) => window.__mg.mount(i, 1, 4242), id);
    expect(title.length, 'tytuł minigierki').toBeGreaterThan(0);
    expect(await page.locator('#mgRoot > *').count(), 'minigierka coś narysowała').toBeGreaterThan(0);
    const root = page.locator('#mgRoot');
    const box = await root.boundingBox();
    if (!box) throw new Error('#mgRoot niewidoczny');
    expect(box.width, 'minigierka ma szerokość').toBeGreaterThan(100);
    expect(box.height, 'minigierka ma wysokość').toBeGreaterThan(100);
    for (const b of await root.locator('button').all()) {
      const bb = await b.boundingBox();
      if (bb) expect.soft(Math.min(bb.width, bb.height), `przycisk „${await b.innerText()}” na palec`).toBeGreaterThanOrEqual(MIN_TOUCH_PX);
    }
    await page.waitForTimeout(200);
    await shot(page, testInfo, `przegladarki-${engine}-minigierka-${id}`);

    for (let i = 0; i < 24; i++) {
      const rx = box.x + (((i * 37) % 97) / 97) * box.width;
      const ry = box.y + (((i * 53) % 89) / 89) * box.height;
      if (i % 3 === 0) {
        const t = root.locator('button, [data-target], canvas, svg');
        const n = await t.count();
        const tb = n ? await t.nth(i % n).boundingBox().catch(() => null) : null;
        await page.touchscreen.tap(tb ? tb.x + tb.width / 2 : rx, tb ? tb.y + tb.height / 2 : ry);
      } else if (i % 3 === 1) {
        await page.touchscreen.tap(rx, ry);
      } else {
        await page.mouse.move(rx, ry);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width - (rx - box.x), box.y + box.height - (ry - box.y), { steps: 6 });
        await page.mouse.up();
      }
      await page.waitForTimeout(60);
    }
    expect(errors, 'błędy w trakcie gry').toEqual([]);

    await page.evaluate(() => window.__mg.cleanup());
    await page.waitForTimeout(1200);
    const leaks = await page.evaluate(() => window.__mg.leaks());
    expect.soft(leaks, 'po sprzątaniu nic nie zostaje (timery, pętla animacji, nasłuchiwacze)').toEqual({ timeouts: 0, intervals: 0, frames: 0, listeners: [] });
    await ctx.close();
    expect(errors, 'błędy po sprzątaniu').toEqual([]);
  });
}

// ------------------------------------------------------------------ panel admina
test('panel admina: lista graczy i komendy działają', async ({ page, request, browserName }) => {
  const engine = engineOf(browserName);
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });
  await admin(request, { cmd: 'add_bot' });
  await admin(request, { cmd: 'add_bot' });
  collectErrors(page, `admin ${engine}`, errors);
  await page.goto('/admin');
  await expect(page.locator('#players tr')).toHaveCount(3); // nagłówek + 2 boty
  const [bot] = (await adminState(request)).game.players;
  if (!bot) throw new Error('brak bota');
  page.once('dialog', (d) => void d.accept());
  await page.locator(`#players button[data-act="kick"][data-pid="${bot.id}"]`).click();
  await expect.poll(async () => (await adminState(request)).game.players.length).toBe(1);
  await expect(page.locator('#players tr')).toHaveCount(2);
  expect(errors, 'błędy w przeglądarce').toEqual([]);
});
