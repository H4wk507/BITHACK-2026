// E2E: czy aplikacja WYGLĄDA tak samo w Chromium, Firefoksie i WebKicie (Safari). Jeden test uruchamia wszystkie trzy
// silniki obok siebie (ten sam serwer, ten sam rozmiar ekranu), mierzy prostokąty ważnych elementów i porównuje je
// z Chromium. Rozjazd = inny układ CSS na danym silniku (flex, jednostki dvh, aspect-ratio, fonty…).
// Uruchamia go tylko projekt „chromium” (playwright.config.ts) – sam otwiera pozostałe przeglądarki.
// Zrzuty obok siebie: test-results/zrzuty/porownanie-<silnik>-<ekran>.png
import { test, expect, chromium, firefox, webkit, type Browser, type BrowserType } from '@playwright/test';
import { admin, collectErrors, shot } from './util.ts';
import { ENGINES, joinAsElf, layoutOf, phoneOptions, type Box, type Engine, type Layout } from './przegladarki-wspolne.ts';

const LAUNCHERS: Record<Engine, BrowserType> = { chromium, firefox, webkit };
/**
 * Dopuszczalna różnica (px CSS) położenia i rozmiaru względem Chromium. Font jest ten sam (woff2 z pixel.css),
 * ale silniki inaczej zaokrąglają metryki tekstu i wysokość linii – kilka pikseli to szum, nie inny układ.
 */
const TOLERANCE_PX = 6;

const SCREENS = {
  'telefon-profil': ['#nick', '#colors', '#go', '#goLud', '#count'],
  'telefon-gra': ['#head', '#hPhase', '#pad', '#dpad', '#act'],
  'ekran-poczekalnia': ['#stage', '#c', '#hud', '#hPhase', '#qr', '#players'],
} as const;
type ScreenId = keyof typeof SCREENS;

function diff(ref: Box | null, got: Box | null): string | null {
  if (!ref || !got) return ref === got ? null : `jest: ${got ? 'widoczny' : 'brak'}, w chromium: ${ref ? 'widoczny' : 'brak'}`;
  const d = { x: got.x - ref.x, y: got.y - ref.y, w: got.w - ref.w, h: got.h - ref.h };
  const bad = Object.entries(d).filter(([, v]) => Math.abs(v) > TOLERANCE_PX);
  return bad.length ? `${bad.map(([k, v]) => `${k} ${v > 0 ? '+' : ''}${v}`).join(', ')} px (chromium: ${JSON.stringify(ref)}, tu: ${JSON.stringify(got)})` : null;
}

test('ten sam układ ekranu gry i telefonu w Chromium, Firefoksie i WebKicie (Safari)', async ({ request }, testInfo) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  const layouts: Partial<Record<Engine, Partial<Record<ScreenId, Layout>>>> = {};
  const browsers: Browser[] = [];
  const baseURL = testInfo.project.use.baseURL;
  if (!baseURL) throw new Error('brak baseURL w playwright.config.ts');
  await admin(request, { cmd: 'reset' });

  try {
    const launch = async (engine: Engine): Promise<Browser> => {
      const b = await LAUNCHERS[engine].launch().catch((e: Error) => {
        throw new Error(`Nie da się uruchomić ${engine}: ${e.message.split('\n')[0] ?? ''}\nZainstaluj: npx playwright install chromium firefox webkit`);
      });
      browsers.push(b);
      return b;
    };
    const opened: Partial<Record<Engine, Browser>> = {};
    for (const engine of ENGINES) { opened[engine] = await launch(engine); layouts[engine] = {}; }
    const of = (engine: Engine): { browser: Browser; got: Partial<Record<ScreenId, Layout>> } => {
      const browser = opened[engine], got = layouts[engine];
      if (!browser || !got) throw new Error(`brak przeglądarki ${engine}`);
      return { browser, got };
    };

    // Najpierw ekran gry (TV) w poczekalni na każdym silniku, zanim ktokolwiek dołączy – ta sama (pusta) lista graczy.
    for (const engine of ENGINES) {
      const { browser, got } = of(engine);
      const tv = await browser.newPage({ baseURL, viewport: { width: 1280, height: 720 } });
      collectErrors(tv, `ekran ${engine}`, errors);
      await tv.goto('/host');
      await expect(tv.locator('#hPhase')).toHaveText('POCZEKALNIA');
      await expect(tv.locator('#qr svg')).toBeVisible();
      got['ekran-poczekalnia'] = await layoutOf(tv, SCREENS['ekran-poczekalnia']);
      await shot(tv, testInfo, `porownanie-${engine}-ekran-poczekalnia`);
      await tv.close();
    }

    // Telefon: profil, potem ekran gry (joystick + AKCJA) po dołączeniu.
    for (const engine of ENGINES) {
      const { browser, got } = of(engine);
      const ctx = await browser.newContext({ ...phoneOptions(engine), baseURL });
      const phone = await ctx.newPage();
      collectErrors(phone, `telefon ${engine}`, errors);
      await phone.goto('/join');
      await phone.locator('#colors button').first().waitFor();
      got['telefon-profil'] = await layoutOf(phone, SCREENS['telefon-profil']);
      await shot(phone, testInfo, `porownanie-${engine}-telefon-profil`);
      await joinAsElf(phone, `P${engine.slice(0, 4).toUpperCase()}`);
      await expect(phone.locator('#act')).toBeVisible();
      await phone.waitForTimeout(200); // układ joysticka liczy się po pierwszym ekranie od serwera
      got['telefon-gra'] = await layoutOf(phone, SCREENS['telefon-gra']);
      await shot(phone, testInfo, `porownanie-${engine}-telefon-gra`);
      await ctx.close();
    }
  } finally {
    for (const b of browsers) await b.close();
  }

  const ref = layouts.chromium;
  if (!ref) throw new Error('brak pomiarów z chromium');
  const problems: string[] = [];
  for (const engine of ENGINES.filter((e) => e !== 'chromium')) {
    for (const [screen, sels] of Object.entries(SCREENS) as [ScreenId, readonly string[]][]) {
      for (const sel of sels) {
        const d = diff(ref[screen]?.[sel] ?? null, layouts[engine]?.[screen]?.[sel] ?? null);
        if (d) problems.push(`${engine} › ${screen} › ${sel}: ${d}`);
      }
    }
  }
  await testInfo.attach('uklady.json', { body: JSON.stringify(layouts, null, 2), contentType: 'application/json' });
  expect(problems, `układ różni się od Chromium o więcej niż ${TOLERANCE_PX} px`).toEqual([]);
  expect(errors, 'błędy w przeglądarkach').toEqual([]);
});
