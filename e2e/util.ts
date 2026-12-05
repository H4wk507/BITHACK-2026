// Pomocnicy testów e2e: błędy z przeglądarek, komendy admina, zrzuty ekranu w stałym miejscu.
import fs from 'node:fs';
import path from 'node:path';
import { expect, type APIRequestContext, type Page, type TestInfo } from '@playwright/test';
import { AdminStateSchema, type AdminCmd, type AdminState } from '../src/shared/protocol.ts';

export const SHOTS_DIR = path.resolve('test-results', 'zrzuty');

/** Zbieraj błędy strony: wyjątki JS, console.error, nieudane żądania. Na koniec testu: expect(errors).toEqual([]). */
export function collectErrors(page: Page, who: string, errors: string[]): void {
  page.on('pageerror', (e) => errors.push(`[${who}] wyjątek: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${who}] console.error: ${m.text()}`); });
  page.on('requestfailed', (r) => errors.push(`[${who}] żądanie nieudane: ${r.url()} ${r.failure()?.errorText ?? ''}`));
}

export async function admin(request: APIRequestContext, cmd: AdminCmd): Promise<void> {
  const r = await request.post('/admin/cmd', { data: cmd });
  expect(r.ok(), `admin ${cmd.cmd}: ${await r.text()}`).toBe(true);
}

export async function adminState(request: APIRequestContext): Promise<AdminState> {
  const r = await request.get('/admin/state');
  return AdminStateSchema.parse(await r.json());
}

/** Zrzut ekranu: załącznik w raporcie + plik test-results/zrzuty/<nazwa>.png (do obejrzenia bez raportu). */
export async function shot(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  const file = path.join(SHOTS_DIR, `${name}.png`);
  await page.screenshot({ path: file });
  await testInfo.attach(name, { path: file, contentType: 'image/png' });
}

/** Błędy z logu serwera od chwili `since` (problems z /admin/state). */
export async function serverErrors(request: APIRequestContext, since: number): Promise<string[]> {
  const st = await adminState(request);
  return st.problems.filter((p) => p.level === 'error' && Date.parse(p.ts) >= since).map((p) => `[serwer ${p.src}] ${p.msg}`);
}
