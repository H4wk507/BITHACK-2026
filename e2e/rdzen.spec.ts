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
