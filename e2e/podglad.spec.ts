// E2E strony /podglad (podgląd grafik bez gry): mapa z prawdziwym rendererem TV, galeria wszystkich sprite'ów z manifestu,
// animacje, odświeżanie na żywo po zmianie pliku w public/assets. Zrzuty: test-results/zrzuty/podglad-*.png
import fs from 'node:fs';
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { collectErrors, shot } from './util.ts';

interface Dbg { reloads: number; cards: Record<string, number>; logs: string[] }
const dbg = (page: Page): Promise<Dbg> => page.evaluate(() => (window as unknown as { __podglad: Dbg }).__podglad);

test('podgląd: mapa rysuje wszystkie obiekty, galeria ma kartę na każdy sprite, animacje grają, zmiana PNG odświeża', async ({ page, request }, testInfo) => {
  const errors: string[] = [];
  collectErrors(page, 'podglad', errors);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/podglad');
  await expect.poll(async () => (await dbg(page)).reloads).toBeGreaterThan(0);

  // MAPA: niepusty canvas, napisy budynków z renderera TV, animowana kotłownia zmienia klatki.
  const nonEmpty = (): Promise<number> => page.evaluate(() => {
    const c = document.getElementById('mapa') as HTMLCanvasElement;
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    const colors = new Set<number>();
    for (let i = 0; i < d.length; i += 4 * 97) colors.add((d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!);
    return colors.size;
  });
  await expect.poll(nonEmpty, 'mapa narysowana (wiele kolorów)').toBeGreaterThan(40);
  const labels = await page.evaluate(() => (window as unknown as { __normaLabels: { kind: string; text: string }[] }).__normaLabels.map((l) => l.text));
  for (const t of ['KOPALNIA', 'KOTŁOWNIA', 'PAKOWALNIA', 'STOS MIKOŁAJA', 'AWARIA']) expect(labels, `napis ${t} na mapie`).toContain(t);
  const mapFrames = new Set<number>();
  for (let i = 0; i < 40 && mapFrames.size < 4; i++) {
    const f = await page.evaluate(() => (window as unknown as { __normaFrames: Record<string, number> }).__normaFrames['objects/kotlownia_anim.png']);
    if (typeof f === 'number') mapFrames.add(f);
    await page.waitForTimeout(50);
  }
  expect(mapFrames.size, 'kotłownia na mapie się animuje').toBeGreaterThan(1);
  await shot(page, testInfo, 'podglad-mapa');
  await page.locator('#mapScale [data-v="1"]').click();
  await page.locator('#grid').click();
  await shot(page, testInfo, 'podglad-mapa-1x-siatka');

  // GALERIA: jedna karta na sprite z manifestu.
  const manifest = (await (await request.get('/assets/manifest.json')).json()) as { sprites: Record<string, { frames?: number }> };
  const names = Object.keys(manifest.sprites);
  await page.locator('#tabs [data-v="galeria"]').click();
  await expect(page.locator('#cards .card')).toHaveCount(names.length);
  for (const n of names) await expect(page.locator(`#cards .card[data-sprite="${n}"]`), n).toHaveCount(1);
  const animated = names.filter((n) => (manifest.sprites[n]?.frames ?? 1) > 1);
  expect(animated.length, 'jest co najmniej jedna animacja').toBeGreaterThan(0);
  const a = animated[0]!;
  const seen = new Set<number>();
  for (let i = 0; i < 40 && seen.size < 2; i++) { const f = (await dbg(page)).cards[a]; if (f !== undefined) seen.add(f); await page.waitForTimeout(60); }
  expect(seen.size, `karta ${a}: klatki się zmieniają`).toBeGreaterThan(1);
  // Pauza + krok: klatka stoi, „klatka +1” przesuwa o jedną.
  await page.locator('#play').click();
  await page.waitForTimeout(100);
  const f0 = (await dbg(page)).cards[a]!;
  await page.waitForTimeout(400);
  expect((await dbg(page)).cards[a], 'pauza: klatka stoi').toBe(f0);
  await page.locator('#step').click();
  await expect.poll(async () => (await dbg(page)).cards[a]).toBe((f0 + 1) % (manifest.sprites[a]?.frames ?? 1));
  await page.locator('#colors [data-v="blue"]').click();
  await shot(page, testInfo, 'podglad-galeria');

  // Na żywo: „zapis” PNG (nowy czas modyfikacji) → strona wczytuje grafiki od nowa bez przeładowania.
  const before = (await dbg(page)).reloads;
  const file = path.resolve('public/assets/items/coal.png');
  const now = new Date();
  fs.utimesSync(file, now, now);
  await expect.poll(async () => (await dbg(page)).reloads, { timeout: 5000 }).toBeGreaterThan(before);
  await expect(page.locator('#live')).toContainText('items/coal.png');

  expect(errors, 'błędy w przeglądarce').toEqual([]);
});

test('podgląd: ostrzeżenia w galerii – brak pliku, zły pasek, tint bez magenty, nietypowe płótno', async ({ page }, testInfo) => {
  const errors: string[] = [];
  collectErrors(page, 'podglad', errors);
  await page.route('**/assets/manifest.json*', async (route) => {
    const res = await route.fetch();
    const m = (await res.json()) as { sprites: Record<string, Record<string, unknown>> };
    m.sprites['test.brak'] = { file: 'objects/nie_ma_takiego.png', anchor: [0, 0] };
    m.sprites['test.pasek'] = { file: 'objects/pakowalnia.png', anchor: [32, 56], frames: 3 }; // 64 px na 3 klatki
    m.sprites['test.tint'] = { file: 'items/coal.png', anchor: [4, 8], tint: true };
    m.sprites['kopalnia_test'] = { file: 'objects/zaspa.png', anchor: [16, 16] }; // „budynek” na płótnie zaspy
    await route.fulfill({ response: res, json: m });
  });
  await page.goto('/podglad#galeria');
  const card = (n: string) => page.locator(`#cards .card[data-sprite="${n}"]`);
  await expect(card('test.brak')).toContainText('brak pliku objects/nie_ma_takiego.png');
  await expect(card('test.pasek')).toContainText('64 px nie dzieli się przez 3');
  await expect(card('test.tint')).toContainText('brak magenty');
  await expect(card('elf')).not.toContainText('brak magenty');
  await expect(card('kopalnia_test')).toContainText('nietypowe płótno 32×24 (zwykle 64×72)');
  await expect(card('test.brak')).toHaveClass(/is-err/);
  await card('test.brak').scrollIntoViewIfNeeded();
  await shot(page, testInfo, 'podglad-ostrzezenia');
  // Brak pliku = nieudane żądanie obrazka (to celowe w tym teście), inne błędy nie.
  expect(errors.filter((e) => !e.includes('nie_ma_takiego') && !e.includes('status of 404')), 'błędy w przeglądarce').toEqual([]);
});
