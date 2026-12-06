// Wspólne dla testów na kilku silnikach (e2e/przegladarki.spec.ts, e2e/przegladarki-porownanie.spec.ts):
// profil telefonu dla Chromium / Firefoksa / WebKitu (Safari) i „odcisk układu” – prostokąty ważnych elementów strony.
import { devices, type BrowserContextOptions, type Page } from '@playwright/test';

export const ENGINES = ['chromium', 'firefox', 'webkit'] as const;
export type Engine = (typeof ENGINES)[number];

export function isEngine(name: string): name is Engine {
  return (ENGINES as readonly string[]).includes(name);
}

/** Wspólny ekran telefonu: ten sam rozmiar CSS na każdym silniku, żeby układy dało się porównać 1:1. */
export const PHONE_VIEWPORT = { width: 390, height: 664 } as const;

/**
 * Telefon na danym silniku: Chromium = Android (Chrome), WebKit = iPhone (Safari), Firefox = Firefox na Androidzie.
 * Firefox w Playwright nie obsługuje `isMobile`, więc ma tylko dotyk i rozmiar ekranu (meta viewport i tak daje width=device-width).
 */
export function phoneOptions(engine: Engine, landscape = false): BrowserContextOptions {
  const viewport = landscape ? { width: PHONE_VIEWPORT.height, height: PHONE_VIEWPORT.width } : { ...PHONE_VIEWPORT };
  const base = { viewport, screen: viewport, deviceScaleFactor: 3, hasTouch: true };
  switch (engine) {
    case 'chromium': return { ...base, userAgent: devices['Pixel 7'].userAgent, isMobile: true };
    case 'webkit': return { ...base, userAgent: devices['iPhone 13'].userAgent, isMobile: true };
    case 'firefox': return { ...base, userAgent: 'Mozilla/5.0 (Android 14; Mobile; rv:159.0) Gecko/159.0 Firefox/159.0' };
  }
}

export type Box = { x: number; y: number; w: number; h: number };
/** Odcisk układu: selektor → prostokąt (null = elementu nie ma albo jest niewidoczny). */
export type Layout = Record<string, Box | null>;

/** Prostokąty elementów po załadowaniu fontów (font pikselowy z pixel.css zmienia szerokość napisów). */
export async function layoutOf(page: Page, selectors: readonly string[]): Promise<Layout> {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  return page.evaluate((sels) => {
    const out: Record<string, { x: number; y: number; w: number; h: number } | null> = {};
    for (const s of sels) {
      const el = document.querySelector(s);
      const r = el?.getBoundingClientRect();
      out[s] = el && r && r.width > 0 && r.height > 0 ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null;
    }
    return out;
  }, selectors);
}

/** Rozmiar strony do przewinięcia (0 = nic się nie przewija). */
export async function overflow(page: Page): Promise<{ x: number; y: number }> {
  return page.evaluate(() => {
    const el = document.scrollingElement ?? document.documentElement;
    return { x: el.scrollWidth - innerWidth, y: el.scrollHeight - innerHeight };
  });
}

/** Dołącz telefonem jako elf (profil: nick, pierwszy wolny kolor, „Dołącz”) – tapnięciami palca. */
export async function joinAsElf(phone: Page, nick: string): Promise<void> {
  await phone.goto('/join');
  await phone.locator('#nick').fill(nick);
  await phone.locator('#colors button:not([disabled])').first().tap();
  await phone.locator('#go').tap();
  await phone.locator('#s-game').waitFor({ state: 'visible' });
}
