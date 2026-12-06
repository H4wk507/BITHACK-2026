// Nagrywa zwiastun (/teaser) do docs/media/teaser.webm (1280×720, BEZ dźwięku – Playwright nagrywa sam obraz)
// i zapisuje plakat docs/media/teaser.png (zatrzymana klatka ?t=…). Zwiastun z dźwiękiem: otwórz /teaser w przeglądarce.
// Uruchom przy włączonym serwerze: npm start (albo npm run lan), potem: npx tsx tools/teaser-video.ts [--url http://localhost:8788]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs', 'media');
const i = process.argv.indexOf('--url');
const BASE = (i >= 0 ? process.argv[i + 1] : undefined) ?? 'http://localhost:8788';
const POSTER_T = 13.9; // „KTO … NAJWIĘCEJ?” nad planszą
const SIZE = { width: 1280, height: 720 };
// Playwright liczy bitrate z rozmiaru i kl./s (1280×720 przy 25 kl./s ≈ 2,6 Mb/s); 18 kl./s mieści ~45 s w 10 MB.
const FPS = 18;

const browser = await chromium.launch();
try {
  const tmp = fs.mkdtempSync(path.join(ROOT, 'logs', 'teaser-'));
  const ctx = await browser.newContext({ viewport: SIZE, recordVideo: { dir: tmp, size: SIZE, fps: FPS } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/teaser?nagranie`);
  await page.waitForFunction(() => {
    const s = (globalThis as unknown as { __teaser?: { t: number } }).__teaser;
    return !!s && s.t > 44.6;
  }, undefined, { timeout: 60_000, polling: 200 });
  const video = page.video();
  await ctx.close();
  if (!video) throw new Error('brak nagrania');
  fs.copyFileSync(await video.path(), path.join(OUT, 'teaser.webm'));
  fs.rmSync(tmp, { recursive: true, force: true });

  const still = await browser.newPage({ viewport: SIZE });
  await still.goto(`${BASE}/teaser?t=${POSTER_T}`);
  await still.waitForFunction(() => (globalThis as unknown as { __teaser?: { ready?: boolean } }).__teaser?.ready === true);
  await still.locator('#c').screenshot({ path: path.join(OUT, 'teaser.png') });
  const mb = fs.statSync(path.join(OUT, 'teaser.webm')).size / 1024 / 1024;
  console.log(`docs/media/teaser.webm (${mb.toFixed(1)} MB), docs/media/teaser.png`);
} finally {
  await browser.close();
}
