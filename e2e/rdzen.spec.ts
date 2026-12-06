// E2E rdzenia: po powrocie połączenia strona przeładowuje się, gdy serwer ma nowszą budowę klientów (public/build/version.json).
// Bez tego TV i telefony po restarcie serwera grały dalej starym JS-em (np. z emoji sprzed poprawki) – połączenie wraca samo.
import { test, expect, devices, type Page } from '@playwright/test';

/** Zapamiętuje WebSocket strony w window.__ws, żeby test mógł zerwać połączenie jak restart serwera. */
const TRACK_WS = `(() => {
  const Orig = window.WebSocket;
  window.WebSocket = class extends Orig { constructor(...a) { super(...a); window.__ws = this; } };
})();`;

async function dropConnection(page: Page): Promise<void> {
  await page.evaluate(() => { (window as unknown as { __ws: WebSocket }).__ws.close(); });
}

for (const [who, url] of [['telefon', '/join'], ['ekran', '/host']] as const) {
  test(`${who}: po powrocie połączenia przeładowuje się tylko przy nowej budowie klientów`, async ({ browser }) => {
    const ctx = await browser.newContext(who === 'telefon' ? { ...devices['Pixel 7'] } : {});
    await ctx.addInitScript(TRACK_WS);
    const page = await ctx.newPage();
    let buildId = 'stara';
    await page.route('**/build/version.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ id: buildId }) }));
    await page.goto(url);
    await expect.poll(() => page.evaluate(() => Boolean((window as unknown as { __ws?: WebSocket }).__ws?.readyState === 1))).toBe(true);
    await page.evaluate(() => { (window as unknown as { __znacznik: string }).__znacznik = 'ta sama strona'; });

    // Zerwane połączenie, ta sama budowa: wraca bez przeładowania.
    await dropConnection(page);
    await expect.poll(() => page.evaluate(() => (window as unknown as { __ws: WebSocket }).__ws.readyState)).toBe(1);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as unknown as { __znacznik?: string }).__znacznik)).toBe('ta sama strona');

    // Serwer ma nową budowę (restart po zmianie kodu): po powrocie połączenia strona się przeładowuje.
    buildId = 'nowa';
    const reloaded = page.waitForEvent('load');
    await dropConnection(page);
    await reloaded;
    expect(await page.evaluate(() => (window as unknown as { __znacznik?: string }).__znacznik)).toBeUndefined();
    await ctx.close();
  });
}

// Zwiastun /teaser (docs/PREZENTACJA.md): strona wczytuje się bez błędów, czeka na gest (dźwięk), po kliknięciu rusza.
interface Teaser { ready?: boolean; started: boolean; t: number }
const teaser = (page: Page): Promise<Teaser> => page.evaluate(() => (window as unknown as { __teaser: Teaser }).__teaser);

test('zwiastun /teaser: wczytuje się bez błędów i startuje po kliknięciu', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/teaser');
  await expect(page.locator('#start')).toBeVisible();
  await expect.poll(async () => (await teaser(page)).ready).toBe(true);
  expect((await teaser(page)).started).toBe(false);
  await page.locator('#start').click();
  await expect(page.locator('#start')).toBeHidden();
  await expect.poll(async () => (await teaser(page)).t).toBeGreaterThan(0.5);
  await page.screenshot({ path: 'test-results/zrzuty/zwiastun.png' });
  expect(errors).toEqual([]);
});
