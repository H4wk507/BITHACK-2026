// E2E panelu /admin: wyrzucanie wybranego gracza z lobby (przycisk „wyrzuć” z potwierdzeniem) i ikony pikselowe
// zamiast emoji. Zrzut: test-results/zrzuty/admin-*.png
import { test, expect } from '@playwright/test';
import { admin, adminState, collectErrors, serverErrors, shot } from './util.ts';

test('admin: „wyrzuć” w lobby usuwa gracza po potwierdzeniu; w partii przycisk wyłączony', async ({ page, request }, testInfo) => {
  const since = Date.now();
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });
  await admin(request, { cmd: 'add_bot' });
  await admin(request, { cmd: 'add_bot' });
  await admin(request, { cmd: 'add_bot' });
  const [a, b] = (await adminState(request)).game.players;
  if (!a || !b) throw new Error('brak botów');

  collectErrors(page, 'admin', errors);
  await page.goto('/admin');
  const kickA = page.locator(`#players button[data-act="kick"][data-pid="${a.id}"]`);
  await expect(kickA).toBeEnabled();
  await expect(kickA).toHaveText('wyrzuć');

  // Anuluj w okienku potwierdzenia = gracz zostaje.
  page.once('dialog', (d) => { expect(d.message()).toContain(a.nick); void d.dismiss(); });
  await kickA.click();
  await page.waitForTimeout(300);
  expect((await adminState(request)).game.players.some((p) => p.id === a.id), 'anulowane = gracz zostaje').toBe(true);

  // OK = gracz wyrzucony.
  page.once('dialog', (d) => void d.accept());
  await kickA.click();
  await expect.poll(async () => (await adminState(request)).game.players.some((p) => p.id === a.id)).toBe(false);
  await expect(page.locator('#players tr')).toHaveCount(3); // nagłówek + 2 boty
  await shot(page, testInfo, 'admin-lobby');

  // W trakcie partii przycisk jest wyłączony.
  await admin(request, { cmd: 'start' });
  await expect(page.locator(`#players button[data-act="kick"][data-pid="${b.id}"]`)).toBeDisabled();

  expect(errors, 'błędy w przeglądarce').toEqual([]);
  expect(await serverErrors(request, since), 'błędy w logu serwera').toEqual([]);
  await admin(request, { cmd: 'reset' });
});

test('admin: ikony pikselowe zamiast emoji w przyciskach i komunikatach', async ({ page, request }, testInfo) => {
  const errors: string[] = [];
  await admin(request, { cmd: 'reset' });
  collectErrors(page, 'admin', errors);
  await page.goto('/admin');
  for (const [sel, id] of [['[data-cmd="start"]', 'start'], ['[data-cmd="pause"]', 'pauza'], ['[data-cmd="resume"]', 'start'], ['[data-cmd="lobby"]', 'powrot'],
    ['[data-cmd="reset"]', 'zamknij'], ['#shot', 'aparat'], ['[data-cmd="new_map"]', 'mapa']] as const) {
    const ico = page.locator(`${sel} .px-ico--${id}`);
    await expect(ico, `${sel}: ikona ${id}`).toBeVisible();
    expect(await ico.evaluate((el) => getComputedStyle(el).backgroundImage), `${sel}: obrazek ikony`).toContain(`icons/${id}.png`);
  }
  await page.locator('[data-cmd="add_bot"]').click();
  await expect(page.locator('#msg .px-ico--ok')).toBeVisible();
  await expect(page.locator('#msg')).toContainText('add_bot');
  const text = await page.locator('body').innerText();
  expect(text.match(/\p{Extended_Pictographic}/gu) ?? [], 'bez emoji na stronie').toEqual([]);
  await shot(page, testInfo, 'admin-ikony');
  expect(errors, 'błędy w przeglądarce').toEqual([]);
  await admin(request, { cmd: 'reset' });
});
