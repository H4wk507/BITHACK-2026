// Ikony pikselowe zamiast emoji. W każdym tekście z serwera (HUD, toasty, karty, plakietki) ikona to token `[[id]]`,
// np. „[[pogoda_mroz]] mróz”. Klient zamienia token na obrazek: HTML – appendIconText z src/client/common/icons.ts
// (klasa .px-ico--<id> z public/assets/ui/pixel.css), canvas – sprite `icon.<id>` z manifest.json.
// Pliki: public/assets/icons/<id>.png (16x16), lista z opisem: public/assets/README.md („Ikony do podmiany”).

export const ICON_IDS = [
  'pauza', 'start', 'powrot', 'zamknij', 'aparat', 'mapa', 'uwaga', 'muzyka', 'ok', 'radio',
  'kilof', 'wycisz', 'glosnik', 'gwiazda', 'zaspa', 'awaria', 'zawal', 'slizgawica', 'pogoda_mroz', 'pogoda_zamiec', 'pogoda_odwilz',
  'prezent', 'budzik', 'zebatka', 'ptaszek',
] as const;
export type IconId = (typeof ICON_IDS)[number];

/** Token ikony w tekście: `[[id]]` (id = małe litery, cyfry, `_`). Flaga `g` – do `replace`/`matchAll`. */
export const ICON_TOKEN_RE = /\[\[([a-z0-9_]+)\]\]/g;

const KNOWN: ReadonlySet<string> = new Set(ICON_IDS);
export const isIconId = (id: string): id is IconId => KNOWN.has(id);

/** Token dla id – do składania tekstów na serwerze: `${icon('kilof')} 3`. */
export const icon = (id: IconId): string => `[[${id}]]`;

export type IconPart = string | { icon: IconId };

/**
 * Dzieli tekst na kawałki tekstu i ikony: „a [[ok]] b” → ['a ', { icon: 'ok' }, ' b'].
 * Nieznany token zostaje tekstem (sklejonym z sąsiednim), puste kawałki tekstu są pomijane.
 */
export function splitIcons(text: string): IconPart[] {
  const out: IconPart[] = [];
  let buf = '';
  let last = 0;
  for (const m of text.matchAll(ICON_TOKEN_RE)) {
    const id = m[1] ?? '';
    const at = m.index;
    buf += text.slice(last, at);
    last = at + m[0].length;
    if (isIconId(id)) {
      if (buf) out.push(buf);
      buf = '';
      out.push({ icon: id });
    } else buf += m[0];
  }
  buf += text.slice(last);
  if (buf) out.push(buf);
  return out;
}

/** Tekst bez tokenów ikon (np. do logów, `title`, czytników ekranu). Nieznane tokeny zostają. */
export const stripIcons = (text: string): string =>
  text.replace(ICON_TOKEN_RE, (tok, id: string) => (isIconId(id) ? '' : tok)).replace(/\s{2,}/g, ' ').trim();
