// E2E grafik: każdy sprite z manifestu się wczytuje, paski animacji dzielą się na klatki, kotłownia na TV dymi (4 klatki w pętli).
// Zrzut: test-results/zrzuty/grafika-kotlownia.png
import { test, expect } from '@playwright/test';
import { admin, collectErrors, serverErrors, shot } from './util.ts';

test('grafiki: pliki z manifestu są, paski klatek dzielą się równo, kotłownia na TV gra 4 klatki dymu', async ({ page, request }, testInfo) => {
  const since = Date.now();
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });
  collectErrors(page, 'ekran', errors);
  await page.goto('/host');
  await expect(page.locator('#hPhase')).toHaveText('POCZEKALNIA');
  await page.addStyleTag({ content: '#center { display: none !important; }' });

  // Rozmiary wszystkich PNG z manifestu (w przeglądarce): brak pliku albo pasek niepodzielny przez frames = błąd.
  const report = await page.evaluate(async () => {
    const m = (await (await fetch('assets/manifest.json')).json()) as { sprites: Record<string, { file: string; frames?: number }> };
    return Promise.all(Object.entries(m.sprites).map(([name, d]) => new Promise<{ name: string; ok: boolean; w: number; frames: number }>((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ name, ok: true, w: img.naturalWidth, frames: d.frames ?? 1 });
      img.onerror = () => resolve({ name, ok: false, w: 0, frames: d.frames ?? 1 });
      img.src = `assets/${d.file}`;
    })));
  });
  expect(report.filter((r) => !r.ok).map((r) => r.name), 'brakujące pliki').toEqual([]);
  expect(report.filter((r) => r.w % r.frames !== 0).map((r) => `${r.name}: ${r.w} px / ${r.frames}`), 'paski niepodzielne przez frames').toEqual([]);
  expect(report.find((r) => r.name === 'kotlownia'), 'kotłownia animowana').toMatchObject({ frames: 4, w: 256 });

  const seen = new Set<number>();
  for (let i = 0; i < 60 && seen.size < 4; i++) {
    const f = await page.evaluate(() => (window as unknown as { __normaFrames: Record<string, number> }).__normaFrames['objects/kotlownia_anim.png']);
    if (typeof f === 'number') seen.add(f);
    await page.waitForTimeout(50);
  }
  expect([...seen].sort(), 'wszystkie 4 klatki dymu narysowane').toEqual([0, 1, 2, 3]);
  await shot(page, testInfo, 'grafika-kotlownia');
  expect(errors, 'błędy w przeglądarce').toEqual([]);
  expect(await serverErrors(request, since), 'błędy w logu serwera').toEqual([]);
});
