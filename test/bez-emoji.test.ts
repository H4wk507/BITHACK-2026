// Strażnik: żadnych emoji w kodzie klientów i serwera ani na stronach. iOS i Android rysują kolorowo nie tylko 🎄,
// ale też „tekstowe” symbole jak ▶ ⏸ ✔ ✖ ⚠ ★ ❄ ☀ ⬆ ↩ © (Extended_Pictographic), zwłaszcza z U+FE0F. Zamiast nich:
// ikona pikselowa – w HTML `.px-ico--<id>`, w tekstach z serwera token `[[id]]` (src/shared/icons.ts), na canvasie sprite `icon.<id>`.
// Typografia (· – — × „ ” … → ↑ ↓ ≥ −) nie ma wersji emoji i jest dozwolona.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Znak rysowany przez telefony jako kolorowe emoji (albo sklejający emoji: FE0F, keycap, ZWJ, flagi, odcień skóry).
 * Właściwości \p{…} bierze z tablic Unicode wbudowanych w Node (ICU), więc wynik zależy od wersji Node: od Unicode 17
 * (np. Node 22.23 w CI) Extended_Pictographic nie obejmuje już symboli „E0.0” bez wersji emoji (★ U+2605, ☇–☍, ♔–♞, …),
 * a Unicode 16 (np. Node 22.17) je obejmował. Dlatego to, co Unicode 17 usunął, wypisujemy wprost (UNICODE16_EXTRA,
 * spisane z emoji-data.txt 16.0 vs 17.0): ⎈ i symbole z bloków U+2600–27BF dokładnie jak w 16.0, a z U+1F000–1FAFF
 * cały zakres (same piktogramy, mahjong, karty, domino). Strażnik jest więc na każdej wersji Node co najmniej tak
 * ścisły jak Extended_Pictographic z Unicode 16. Symbole, których 16.0 nie liczył (☆ ✓), dalej przechodzą.
 */
const UNICODE16_EXTRA = '\\u2388\\u2605\\u2607-\\u260D\\u260F-\\u2610\\u2612\\u2616-\\u2617\\u2619-\\u261C\\u261E-\\u261F\\u2621'
  + '\\u2624-\\u2625\\u2627-\\u2629\\u262B-\\u262D\\u2630-\\u2637\\u263B-\\u263F\\u2641\\u2643-\\u2647\\u2654-\\u265E\\u2661-\\u2662'
  + '\\u2664\\u2667\\u2669-\\u267A\\u267C-\\u267D\\u2680-\\u2685\\u2690-\\u2691\\u2698\\u269A\\u269D-\\u269F\\u26A2-\\u26A6'
  + '\\u26A8-\\u26A9\\u26AC-\\u26AF\\u26B2-\\u26BC\\u26BF-\\u26C3\\u26C6-\\u26C7\\u26C9-\\u26CD\\u26D0\\u26D2\\u26D5-\\u26E8'
  + '\\u26EB-\\u26EF\\u26F6\\u26FB-\\u26FC\\u26FE-\\u2701\\u2703-\\u2704\\u270E\\u2710-\\u2711\\u2765-\\u2767\\u{1F000}-\\u{1FAFF}';
const EMOJI_RE = new RegExp(
  `[\\p{Extended_Pictographic}\\p{Emoji_Presentation}\\p{Emoji_Modifier}\\p{Regional_Indicator}${UNICODE16_EXTRA}\\u200D\\u20E3\\uFE0F]`, 'u');

/** Znaleziska `plik:linia: znak (U+XXXX)` w tekście. */
export function findEmoji(file: string, text: string): string[] {
  const out: string[] = [];
  text.split('\n').forEach((line, i) => {
    for (const ch of line) {
      if (ch.charCodeAt(0) < 128 || !EMOJI_RE.test(ch)) continue;
      out.push(`${file}:${i + 1}: ${ch} (U+${(ch.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')})`);
    }
  });
  return out;
}

function filesIn(dir: string, ext: RegExp): string[] {
  return fs.readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && ext.test(e.name))
    .map((e) => path.join(e.parentPath, e.name));
}

test('strażnik emoji wykrywa kolorowe emoji i „tekstowe” symbole, a przepuszcza typografię', () => {
  assert.equal(findEmoji('a.ts', "const t = 'Mróz ❄️';").length, 2); // ❄ + FE0F
  for (const ch of ['🎄', '▶', '⏸', '✔', '✖', '⚠', '★', '☀', '⬆', '↩', '©', '♥', '⌛']) assert.equal(findEmoji('a.ts', ch).length, 1, ch);
  // symbole, które Unicode 17 wyjął z Extended_Pictographic – muszą być łapane niezależnie od wersji Node
  for (const ch of ['☇', '♔', '⚀', '❦', '⎈', '🀄', '🂡']) assert.equal(findEmoji('a.ts', ch).length, 1, ch);
  assert.deepEqual(findEmoji('a.ts', '☆ ✓'), []); // bez wersji emoji ani w 16.0, ani w 17.0
  assert.deepEqual(findEmoji('a.ts', 'Żółć · – — × „cytat” … → ↑ ↓ ≥ − ° ²'), []);
  assert.deepEqual(findEmoji('x.ts', 'ok\n  `[[kilof]] 3 ⛏`'), ['x.ts:2: ⛏ (U+26CF)']);
});

test('brak emoji w src/**/*.ts, public/*.html, public/assets/ui/*.css i content/teksty/*.json (zamiast nich ikony [[id]] / .px-ico)', () => {
  const files = [...filesIn('src', /\.ts$/), ...filesIn('public', /\.html$/).filter((f) => !f.includes(`${path.sep}build${path.sep}`)),
    ...filesIn(path.join('public', 'assets', 'ui'), /\.css$/), ...filesIn(path.join('content', 'teksty'), /\.json$/)];
  assert.ok(files.length > 20, 'skan widzi pliki');
  const found = files.flatMap((f) => findEmoji(f, fs.readFileSync(f, 'utf8')));
  assert.deepEqual(found, [], `emoji w kodzie – zamień na ikonę pikselową ([[id]] / .px-ico--<id>) albo zwykły tekst:\n${found.join('\n')}`);
});
