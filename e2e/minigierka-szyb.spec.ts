// E2E „Otwórz szyb” na małych telefonach: prawdziwy układ join.html (z <meta viewport> i pixel.css), pion i poziom.
// Sprawdza: 5/6/7 liczb, kafelki ≥ 64 px, duże liczby, napisy ≥ 14 px, nic nie wystaje z pola minigierki ani nie przewija strony,
// podpowiedź następnej liczby na każdym poziomie, kara: poziom 1 bez blokady, 2–3 blokada 1 s.
// Zrzuty: test-results/zrzuty/minigierka-szyb-<szer>x<wys>-poziom<N>.png
import fs from 'node:fs';
import * as esbuild from 'esbuild';
import { test, expect, type Page } from '@playwright/test';
import { collectErrors, shot } from './util.ts';

const SCREENS = [[320, 568], [360, 640], [375, 667]] as const;
const COUNT = [5, 6, 7];
const MIN_TILE_PX = 64;

let bundle = '';
let html = '';
test.beforeAll(async () => {
  const r = await esbuild.build({ entryPoints: ['e2e/harness/minigierki.ts'], bundle: true, write: false, format: 'iife', target: 'es2020', logLevel: 'silent' });
  bundle = r.outputFiles[0]?.text ?? '';
  // Strona telefonu bez skryptu gry: od razu ekran gry z minigierką (nagłówek dnia i pasek tytułu zajmują miejsce jak w grze).
  html = fs.readFileSync('public/join.html', 'utf8')
    .replace(/<script type="module"[^>]*><\/script>/, '')
    .replace('<section id="s-profile" class="screen">', '<section id="s-profile" class="screen" style="display:none">')
    .replace('<section id="s-game" class="screen">', '<section id="s-game" class="screen on">')
    .replace('id="c-minigame" style="display:none;', 'id="c-minigame" style="display:flex;');
});

async function open(page: Page): Promise<void> {
  await page.goto('/health'); // origin serwera: względne assets/ui/pixel.css i fonty się wczytają
  await page.setContent(html);
  await page.evaluate(() => {
    const set = (id: string, t: string): void => { const el = document.getElementById(id); if (el) el.textContent = t; };
    set('hPhase', 'DZIEŃ 3'); set('hInfo', 'kopalnia · węgiel 3'); set('hTime', '42'); set('mgTitle', 'OTWÓRZ SZYB');
  });
  await page.addScriptTag({ content: bundle });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

/** Co widzi gracz: kafelki, najmniejszy napis, elementy wystające z pola minigierki, przewijanie strony. */
async function measure(page: Page): Promise<{ tiles: { w: number; h: number; font: number }[]; minFont: number; outside: string[]; scroll: boolean }> {
  return page.evaluate(() => {
    const rootEl = document.getElementById('mgRoot');
    if (!rootEl) throw new Error('brak #mgRoot');
    const root = rootEl.getBoundingClientRect();
    const tiles = [...rootEl.querySelectorAll<HTMLElement>('button[data-v]')].map((b) => {
      const r = b.getBoundingClientRect();
      return { w: r.width, h: r.height, font: parseFloat(getComputedStyle(b).fontSize) };
    });
    let minFont = Infinity;
    const outside: string[] = [];
    for (const el of rootEl.querySelectorAll<HTMLElement>('*')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.left < root.left - 1 || r.right > root.right + 1 || r.top < root.top - 1 || r.bottom > root.bottom + 1) outside.push(el.className || el.tagName);
      if ([...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim())) minFont = Math.min(minFont, parseFloat(getComputedStyle(el).fontSize));
    }
    const de = document.documentElement;
    return { tiles, minFont, outside, scroll: de.scrollWidth > de.clientWidth || de.scrollHeight > de.clientHeight };
  });
}

for (const [w, h] of SCREENS) {
  for (const land of [false, true]) {
    const vw = land ? h : w, vh = land ? w : h;
    test(`szyb na ${vw}×${vh}: czytelny, mieści się, 5/6/7 liczb z podpowiedzią`, async ({ browser }, testInfo) => {
      const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      const page = await ctx.newPage();
      const errors: string[] = [];
      collectErrors(page, 'telefon', errors);
      await open(page);
      for (const level of [1, 2, 3]) {
        await page.evaluate((l) => window.__mg.mount('szyb', l, 4242), level);
        await page.waitForTimeout(100);
        const m = await measure(page);
        expect(m.tiles.length, `poziom ${level}: liczb`).toBe(COUNT[level - 1]);
        for (const t of m.tiles) {
          expect(Math.min(t.w, t.h), `poziom ${level}: kafelek ≥ ${MIN_TILE_PX} px`).toBeGreaterThanOrEqual(MIN_TILE_PX);
          expect(t.font, `poziom ${level}: liczba duża`).toBeGreaterThanOrEqual(40);
        }
        expect(m.minFont, `poziom ${level}: najmniejszy napis ≥ 14 px`).toBeGreaterThanOrEqual(14);
        expect(m.outside, `poziom ${level}: nic nie wystaje z pola minigierki`).toEqual([]);
        expect(m.scroll, `poziom ${level}: strona się nie przewija`).toBe(false);
        // Podpowiedź na każdym poziomie: świeci dokładnie „1”.
        await expect(page.locator('#mgRoot button.hint')).toHaveAttribute('aria-label', '1');
        await expect(page.locator('#mgRoot .szb-next b')).toHaveAttribute('aria-label', '1');
        await shot(page, testInfo, `minigierka-szyb-${vw}x${vh}-poziom${level}`);

        // Pomyłka (tapnięcie ostatniej liczby): poziom 1 bez blokady, 2–3 blokada ok. 1 s.
        const wrong = await page.locator(`#mgRoot button[data-v="${COUNT[level - 1]}"]`).boundingBox();
        if (!wrong) throw new Error('brak kafelka');
        await page.touchscreen.tap(wrong.x + wrong.width / 2, wrong.y + wrong.height / 2);
        if (level === 1) {
          await expect(page.locator('#mgRoot .szb-lock')).toBeHidden();
        } else {
          await expect(page.locator('#mgRoot .szb-lock')).toBeVisible();
          expect((await measure(page)).outside, `poziom ${level}: kara mieści się w polu`).toEqual([]);
          if (level === 2) await shot(page, testInfo, `minigierka-szyb-${vw}x${vh}-kara`);
          await expect(page.locator('#mgRoot .szb-lock')).toBeHidden({ timeout: 1500 });
        }
        // Po karze dalej da się grać: 1…N po kolei kończy minigierkę.
        for (let v = 1; v <= (COUNT[level - 1] ?? 0); v++) {
          const b = await page.locator(`#mgRoot button[data-v="${v}"]`).boundingBox();
          if (!b) throw new Error(`brak kafelka ${v}`);
          await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
        }
        await expect.poll(() => page.evaluate(() => window.__mg.doneCalls()), { timeout: 3000 }).toBe(1);
        await page.evaluate(() => window.__mg.cleanup());
      }
      expect(errors).toEqual([]);
      await ctx.close();
    });
  }
}
