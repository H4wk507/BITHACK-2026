// Strażnik: żadnych emoji w kodzie klientów i serwera ani na stronach. iOS i Android rysują kolorowo nie tylko 🎄,
// ale też „tekstowe” symbole jak ▶ ⏸ ✔ ✖ ⚠ ★ ❄ ☀ ⬆ ↩ © (Extended_Pictographic), zwłaszcza z U+FE0F. Zamiast nich:
// ikona pikselowa – w HTML `.px-ico--<id>`, w tekstach z serwera token `[[id]]` (src/shared/icons.ts), na canvasie sprite `icon.<id>`.
// Typografia (· – — × „ ” … → ↑ ↓ ≥ −) nie ma wersji emoji i jest dozwolona.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/** Znak rysowany przez telefony jako kolorowe emoji (albo sklejający emoji: FE0F, keycap, ZWJ, flagi, odcień skóry). */
const EMOJI_RE = /[\p{Extended_Pictographic}\p{Emoji_Presentation}\p{Emoji_Modifier}\p{Regional_Indicator}‍⃣️]/u;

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
  assert.deepEqual(findEmoji('a.ts', 'Żółć · – — × „cytat” … → ↑ ↓ ≥ − ° ²'), []);
  assert.deepEqual(findEmoji('x.ts', 'ok\n  `[[kilof]] 3 ⛏`'), ['x.ts:2: ⛏ (U+26CF)']);
});

test('brak emoji w src/**/*.ts, public/*.html i public/assets/ui/*.css (zamiast nich ikony [[id]] / .px-ico)', () => {
  const files = [...filesIn('src', /\.ts$/), ...filesIn('public', /\.html$/).filter((f) => !f.includes(`${path.sep}build${path.sep}`)),
    ...filesIn(path.join('public', 'assets', 'ui'), /\.css$/)];
  assert.ok(files.length > 20, 'skan widzi pliki');
  const found = files.flatMap((f) => findEmoji(f, fs.readFileSync(f, 'utf8')));
  assert.deepEqual(found, [], `emoji w kodzie – zamień na ikonę pikselową ([[id]] / .px-ico--<id>) albo zwykły tekst:\n${found.join('\n')}`);
});
