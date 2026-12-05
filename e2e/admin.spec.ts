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
