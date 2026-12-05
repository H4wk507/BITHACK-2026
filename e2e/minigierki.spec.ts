// E2E minigierek: KAŻDA minigierka z rejestru telefonu, automatycznie, w przeglądarce z ekranem dotykowym.
// Sprawdza: rysuje się, przeżywa chaotyczne tapnięcia i przeciągnięcia bez błędów, przyciski są na palec,
// po sprzątaniu nie zostawia timerów, pętli animacji ani nasłuchiwaczy na window/document i nie woła już done().
// Zrzuty: test-results/zrzuty/minigierka-<id>-poziom<N>.png
import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';
import { test, expect, devices, type Page } from '@playwright/test';
import { collectErrors, shot } from './util.ts';

const pixel = devices['Pixel 7'];
test.use({ viewport: pixel.viewport, userAgent: pixel.userAgent, deviceScaleFactor: pixel.deviceScaleFactor, isMobile: true, hasTouch: true });

const DIR = 'src/client/phone/minigames';
const IDS = fs.readdirSync(DIR)
  .filter((f) => f.endsWith('.ts') && !f.startsWith('_') && f !== 'index.ts' && f !== 'types.ts')
  .map((f) => /\bid:\s*'([^']+)'/.exec(fs.readFileSync(path.join(DIR, f), 'utf8'))?.[1])
  .filter((id): id is string => !!id);
const LEVELS = [1, 3];
const MIN_TOUCH_PX = 44;

let bundle = '';
let css = '';
test.beforeAll(async () => {
  const r = await esbuild.build({ entryPoints: ['e2e/harness/minigierki.ts'], bundle: true, write: false, format: 'iife', target: 'es2020', logLevel: 'silent' });
  bundle = r.outputFiles[0]?.text ?? '';
  css = /<style>([\s\S]*?)<\/style>/.exec(fs.readFileSync('public/join.html', 'utf8'))?.[1] ?? '';
});

async function open(page: Page): Promise<void> {
  // Ten sam CSS i układ co ekran minigierki w join.html.
  await page.setContent(`<!doctype html><html><head><style>${css}</style></head><body>
    <section id="s-game" class="screen on"><div id="c-minigame" style="display:flex; flex-direction:column; gap:10px; flex:1; min-height:0">
    <h2 id="mgTitle"></h2><div id="mgRoot"></div></div></section></body></html>`);
  await page.addScriptTag({ content: bundle });
}

/** Chaotyczny gracz: tapnięcia w elementy i w losowe miejsca, przeciągnięcia palcem (Pointer Events z myszy). */
async function fuzz(page: Page, steps: number): Promise<void> {
  const root = page.locator('#mgRoot');
  const box = await root.boundingBox();
  if (!box) throw new Error('#mgRoot niewidoczny');
  for (let i = 0; i < steps; i++) {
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
}

test('rejestr minigierek na telefonie = pliki w src/client/phone/minigames', async ({ page }) => {
  await open(page);
  expect((await page.evaluate(() => window.__mg.ids)).sort()).toEqual([...IDS].sort());
});

for (const id of IDS) {
  for (const level of LEVELS) {
    test(`minigierka „${id}” (poziom ${level}): rysuje się, przeżywa chaos, sprząta po sobie`, async ({ page }, testInfo) => {
      const errors: string[] = [];
      collectErrors(page, id, errors);
      await open(page);
      const title = await page.evaluate(([i, l]) => window.__mg.mount(i, l, 4242), [id, level] as const);
      expect(title.length, 'tytuł minigierki').toBeGreaterThan(0);
      expect(await page.locator('#mgRoot > *').count(), 'minigierka coś narysowała w #mgRoot').toBeGreaterThan(0);

      // Przyciski na palec, nie na mysz (szablon minigierki: duże elementy).
      for (const b of await page.locator('#mgRoot button').all()) {
        const bb = await b.boundingBox();
        if (bb) expect.soft(Math.min(bb.width, bb.height), `przycisk „${await b.innerText()}” za mały na palec`).toBeGreaterThanOrEqual(MIN_TOUCH_PX);
      }
      await page.waitForTimeout(200);
      await shot(page, testInfo, `minigierka-${id}-poziom${level}`);

      await fuzz(page, 45);
      expect(errors, 'błędy w trakcie gry').toEqual([]);

      await page.evaluate(() => window.__mg.cleanup());
      const doneAtCleanup = await page.evaluate(() => window.__mg.doneCalls());
      await page.waitForTimeout(1200);
      const leaks = await page.evaluate(() => window.__mg.leaks());
      expect.soft(leaks.intervals, 'setInterval bez clearInterval po sprzątaniu').toBe(0);
      expect.soft(leaks.frames, 'pętla requestAnimationFrame działa po sprzątaniu').toBe(0);
      expect.soft(leaks.timeouts, 'setTimeout wciąż czeka 1,2 s po sprzątaniu').toBe(0);
      expect.soft(leaks.listeners, 'nasłuchiwacze na window/document po sprzątaniu').toEqual([]);
      expect.soft(await page.evaluate(() => window.__mg.doneCalls()), 'done() po sprzątaniu').toBe(doneAtCleanup);
      expect(errors, 'błędy po sprzątaniu').toEqual([]);
    });
  }
}
