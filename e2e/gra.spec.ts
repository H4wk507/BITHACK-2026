// E2E: ekran gry + 2 telefony w prawdziwej przeglądarce. Dołączenie, krzyżak, AKCJA przy stacji, minigierka
// (palcem), koniec partii (Wigilia). Sprawdza brak błędów w przeglądarkach i na serwerze, zapisuje zrzuty ekranu.
import { test, expect, devices, type Page } from '@playwright/test';
import { BLOCKING_GROUND, type MapObject } from '../src/shared/map.ts';
import { isStationType } from '../src/server/game/ids.ts';
import { loadMapFile } from '../src/server/game/map.ts';
import { admin, adminState, collectErrors, serverErrors, shot } from './util.ts';

const MAP = loadMapFile('content/map.json');
const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]] as const;

/** Wolne pole obok stacji (bez obiektów, wody, skał i innych elfów). */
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

/** Graj w minigierkę jak niecierpliwy gracz: tapaj w przyciski i losowe miejsca, aż minigierka zniknie. */
async function playMinigame(phone: Page, maxMs: number): Promise<boolean> {
  const mg = phone.locator('#c-minigame');
  const root = phone.locator('#mgRoot');
  const t0 = Date.now();
  let i = 0;
  while (Date.now() - t0 < maxMs) {
    if (!(await mg.isVisible())) return true;
    const targets = root.locator('button, [data-target], canvas');
    const n = await targets.count();
    const box = await root.boundingBox();
    if (n && i % 3 !== 2) {
      const tb = await targets.nth(i % n).boundingBox().catch(() => null);
      if (tb) await phone.touchscreen.tap(tb.x + tb.width / 2, tb.y + tb.height / 2);
    } else if (box) {
      await phone.touchscreen.tap(box.x + ((i * 37) % 100) / 100 * box.width, box.y + ((i * 53) % 100) / 100 * box.height);
    }
    i++;
    await phone.waitForTimeout(280); // tempo człowieka; serwer odrzuca minigierki krótsze niż minigameMinMs
  }
  return !(await mg.isVisible());
}

test('ekran gry + 2 telefony: dołączenie, ruch, AKCJA przy stacji, minigierka, Wigilia', async ({ browser, page, request }, testInfo) => {
  const since = Date.now();
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });

  collectErrors(page, 'ekran', errors);
  await page.goto('/host');
  await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');

  const phones: Page[] = [];
  for (let i = 0; i < 2; i++) {
    const ctx = await browser.newContext({ ...devices['Pixel 7'] });
    const ph = await ctx.newPage();
    collectErrors(ph, `telefon${i}`, errors);
    await ph.goto('/join');
    await ph.locator('#nick').fill(`E2E${i}`);
    await ph.locator('#colors button:not([disabled])').first().click();
    await ph.locator('#go').click();
    await expect(ph.locator('#s-game')).toBeVisible();
    await expect(ph.locator('#act')).toBeVisible();
    phones.push(ph);
  }
  const [p0] = phones;
  if (!p0) throw new Error('brak telefonu');
  await shot(p0, testInfo, 'telefon-poczekalnia');

  await admin(request, { cmd: 'start' });
  await expect.poll(async () => (await adminState(request)).game.phase.id).not.toBe('lobby');
  await expect(page.locator('#hPhase')).not.toHaveText('POCZEKALNIA');
  await page.waitForTimeout(500);
  await shot(page, testInfo, 'ekran-gra');

  // Krzyżak: któryś kierunek musi przesunąć elfa.
  const me = async () => {
    const p = (await adminState(request)).game.players.find((x) => x.nick === 'E2E0');
    if (!p) throw new Error('brak gracza E2E0');
    return p;
  };
  const start = await me();
  for (const dir of ['right', 'down', 'left', 'up']) {
    await p0.locator(`#dpad [data-dir="${dir}"]`).tap();
    await p0.waitForTimeout(250);
    const now = await me();
    if (now.x !== start.x || now.y !== start.y) break;
  }
  const moved = await me();
  expect(moved.x !== start.x || moved.y !== start.y, 'elf ruszył się po tapnięciu krzyżaka').toBe(true);

  // AKCJA przy każdym typie stacji (teleport z /admin), minigierka palcem.
  const types = new Set<string>();
  for (const obj of MAP.objects.filter((o) => isStationType(o.type))) {
    if (types.has(obj.type)) continue;
    types.add(obj.type);
    const st = await adminState(request);
    const taken = new Set(st.game.players.filter((p) => p.nick !== 'E2E0').map((p) => `${p.x},${p.y}`));
    const tile = freeTileNextTo(obj, taken);
    if (!tile) continue;
    await admin(request, { cmd: 'teleport', pid: (await me()).id, x: tile[0], y: tile[1] });
    await p0.waitForTimeout(300);
    await shot(p0, testInfo, `telefon-przy-${obj.type}`);
    await p0.locator('#act').tap();
    await p0.waitForTimeout(400);
    if (await p0.locator('#c-minigame').isVisible()) {
      await shot(p0, testInfo, `telefon-minigierka-przy-${obj.type}`);
      const finished = await playMinigame(p0, 15_000);
      if (!finished) await p0.locator('#mgCancel').tap();
      await expect(p0.locator('#c-minigame')).toBeHidden();
      // Wygrana minigierka w kopalni = węgiel w rękach (niesiony dalej do kotłowni, która jest następna na liście).
      if (finished && obj.type === 'kopalnia') await expect.poll(async () => (await me()).carry).toBe('coal');
    }
  }

  // Do Wigilii (pomijamy fazy), panel wyników na ekranie gry.
  for (let i = 0; i < 20 && (await adminState(request)).game.phase.id !== 'wigilia'; i++) await admin(request, { cmd: 'skip' });
  expect((await adminState(request)).game.phase.id).toBe('wigilia');
  await expect(page.locator('#centerBox')).toBeVisible();
  await page.waitForTimeout(500);
  await shot(page, testInfo, 'ekran-wigilia');
  await shot(p0, testInfo, 'telefon-wigilia');

  // Enter na ekranie gry w Wigilii = nowa partia (powrót do poczekalni).
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await adminState(request)).game.phase.id).toBe('lobby');
  await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');

  expect(errors, 'błędy w przeglądarkach').toEqual([]);
  expect(await serverErrors(request, since), 'błędy w logu serwera').toEqual([]);
});
