// Teksty gry w jednym miejscu: content/teksty/*.json (jak edytować: content/teksty/README.md).
// Klucz = ścieżka w pliku, np. 'fazy.lobby.zaMaloElfow' → plik fazy.json, obiekt "lobby", pole "zaMaloElfow".
// Decyzja: docs/decisions/tech/2026-12-07-teksty-w-content.md.
//  - t('klucz', { n: 3 })  → tekst z podstawionymi zmiennymi,
//  - tl('klucz', { ... })  → lista tekstów (tablica w JSON),
//  - T                     → cały słownik z typami (do map typu id → nazwa: T.fazy.wieczor.ulepszenia[id]).
// Składnia w tekstach: {n} = wartość zmiennej, {n|prezent|prezenty|prezentów} = liczba z odmianą („3 prezenty”),
// [[ikona]] = ikona pikselowa (src/shared/icons.ts). Test test/rdzen-teksty.test.ts pilnuje, żeby klucze i zmienne
// w kodzie zgadzały się z plikami.
import ekran from '../../content/teksty/ekran.json' with { type: 'json' };
import fazy from '../../content/teksty/fazy.json' with { type: 'json' };
import gra from '../../content/teksty/gra.json' with { type: 'json' };
import minigierki from '../../content/teksty/minigierki.json' with { type: 'json' };
import pogoda from '../../content/teksty/pogoda.json' with { type: 'json' };
import stacje from '../../content/teksty/stacje.json' with { type: 'json' };
import telefon from '../../content/teksty/telefon.json' with { type: 'json' };

/** Cały słownik tekstów. Nazwa pliku = pierwszy człon klucza. */
export const T = { ekran, fazy, gra, minigierki, pogoda, stacje, telefon };
type Teksty = typeof T;

/** Klucze do pojedynczych tekstów ('fazy.lobby.tytul'). */
type StringPaths<O, P extends string = ''> = {
  [K in keyof O & string]: O[K] extends string ? `${P}${K}`
    : O[K] extends readonly unknown[] ? never
    : StringPaths<O[K], `${P}${K}.`>;
}[keyof O & string];
/** Klucze do list tekstów ('fazy.lobby.zasady'). */
type ListPaths<O, P extends string = ''> = {
  [K in keyof O & string]: O[K] extends string ? never
    : O[K] extends readonly string[] ? `${P}${K}`
    : ListPaths<O[K], `${P}${K}.`>;
}[keyof O & string];

export type TextKey = StringPaths<Teksty>;
export type ListKey = ListPaths<Teksty>;
export type TextVars = Readonly<Record<string, string | number>>;

/** Wartość pod ścieżką 'a.b.c' (undefined, gdy jej nie ma). */
export function lookup(key: string): unknown {
  let cur: unknown = T;
  for (const part of key.split('.')) {
    if (typeof cur !== 'object' || cur === null || Array.isArray(cur)) return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

/** Liczba z odmianą: 1 prezent, 2 prezenty, 5 prezentów (jak plural() w src/server/game/util.ts). */
function pluralForm(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (n === 1) return `${n} ${one}`;
  if (m10 >= 2 && m10 <= 4 && !(m100 >= 12 && m100 <= 14)) return `${n} ${few}`;
  return `${n} ${many}`;
}

/** Wzorzec zmiennej: {nazwa} albo {nazwa|forma1|forma2-4|forma5+}. */
export const VAR_RE = /\{([A-Za-z_][\w]*)(?:\|([^|{}]*)\|([^|{}]*)\|([^|{}]*))?\}/g;

/** Nazwy zmiennych użytych w tekście (bez powtórzeń). */
export function varsIn(template: string): string[] {
  return [...new Set([...template.matchAll(VAR_RE)].map((m) => m[1] ?? ''))];
}

/** Podstawia zmienne. Brakująca zmienna zostaje jako {nazwa} – widać ją od razu na ekranie. */
export function fill(template: string, vars: TextVars = {}): string {
  return template.replace(VAR_RE, (whole, name: string, one?: string, few?: string, many?: string) => {
    const v = vars[name];
    if (v === undefined) return whole;
    if (one !== undefined && few !== undefined && many !== undefined) return pluralForm(Number(v), one, few, many);
    return String(v);
  });
}

/** Tekst spod klucza z podstawionymi zmiennymi. Nieznany klucz (np. po ręcznej edycji JSON) → sam klucz w nawiasach. */
export function t(key: TextKey, vars?: TextVars): string {
  const v = lookup(key);
  return typeof v === 'string' ? fill(v, vars) : `[${key}]`;
}

/** Lista tekstów spod klucza (każdy z podstawionymi zmiennymi). */
export function tl(key: ListKey, vars?: TextVars): string[] {
  const v = lookup(key);
  return Array.isArray(v) ? v.map((s) => fill(String(s), vars)) : [`[${key}]`];
}

/** Klucz z danych (np. id ulepszenia) – bez sprawdzania typu; nieznany → `fallback`. */
export function tDynamic(key: string, vars?: TextVars, fallback = `[${key}]`): string {
  const v = lookup(key);
  return typeof v === 'string' ? fill(v, vars) : fallback;
}
