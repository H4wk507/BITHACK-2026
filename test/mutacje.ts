// Testy mutacyjne (mini „Stryker” bez zależności): czy testy ZAUWAŻĄ błąd w danym pliku?
// Skrypt robi po kolei małe celowe błędy w pliku (np. `>=` → `>`, `&&` → `||`, usunięcie wywołania), za każdym razem
// uruchamia testy i sprawdza, czy coś padło. „Przeżyła” = testy nie zauważyły błędu = dziura w testach (albo mutacja
// równoważna, która nic nie zmienia – patrz test/README.md). Plik źródłowy jest zawsze przywracany.
//
//   npx tsx test/mutacje.ts src/server/game/phases/werdykt.ts
//   npx tsx test/mutacje.ts src/server/hub.ts --test "node --import tsx --test test/rdzen-hub.test.ts"
//   npx tsx test/mutacje.ts src/server/game/game.ts --linie 300-420
//
// Przerwany skrypt (kill -9) mógłby zostawić zmieniony plik: wtedy `git checkout <plik>` (kopia: logs/mutacje/).
// Raport: logs/mutacje/<plik>.json.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from './helpers.ts';

interface Operator { name: string; re: RegExp; to: string }
/** Operatory mutacji. Każde wystąpienie w linii to osobna mutacja. */
const OPERATORS: Operator[] = [
  { name: '=== → !==', re: / === /g, to: ' !== ' },
  { name: '!== → ===', re: / !== /g, to: ' === ' },
  { name: '>= → >', re: / >= /g, to: ' > ' },
  { name: '<= → <', re: / <= /g, to: ' < ' },
  { name: '> → >=', re: / > /g, to: ' >= ' },
  { name: '< → <=', re: / < /g, to: ' <= ' },
  { name: '&& → ||', re: / && /g, to: ' || ' },
  { name: '|| → &&', re: / \|\| /g, to: ' && ' },
  { name: '++ → --', re: /\+\+/g, to: '--' },
  { name: '-- → ++', re: /(?<![-<!])--(?!>)/g, to: '++' },
  { name: '+= → -=', re: / \+= /g, to: ' -= ' },
  { name: '-= → +=', re: / -= /g, to: ' += ' },
  { name: '+ 1 → - 1', re: / \+ 1\b/g, to: ' - 1' },
  { name: '- 1 → + 1', re: / - 1\b/g, to: ' + 1' },
  { name: 'max → min', re: /Math\.max\(/g, to: 'Math.min(' },
  { name: 'min → max', re: /Math\.min\(/g, to: 'Math.max(' },
  { name: 'true → false', re: /\btrue\b/g, to: 'false' },
  { name: 'false → true', re: /\bfalse\b/g, to: 'true' },
  { name: 'usuń negację', re: /\(!(?!=)/g, to: '(' },
];
/** Cała linia-instrukcja do usunięcia: wywołanie albo przypisanie zakończone średnikiem (np. `g.emit(...);`, `p.carry = null;`). */
const STATEMENT = /^\s*(?:this\.|g\.|p\.|s\.|[a-z]\w*\.)[\w.[\]'"]+(?:\(.*\)| [-+]?= .+);\s*$/;

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const fileArg = process.argv[2];
if (!fileArg || fileArg.startsWith('--')) {
  console.log('Użycie: npx tsx test/mutacje.ts <plik.ts> [--test "<polecenie testów>"] [--linie od-do]');
  process.exit(2);
}
const file = path.resolve(ROOT, fileArg);
const rel = path.relative(ROOT, file);
const testCmd = arg('--test') ?? 'node --import tsx --test test/*.test.ts';
const [lineFrom, lineTo] = (arg('--linie') ?? '1-999999').split('-').map(Number) as [number, number];
const original = fs.readFileSync(file, 'utf8');
const backupDir = path.join(ROOT, 'logs', 'mutacje');
fs.mkdirSync(backupDir, { recursive: true });
fs.writeFileSync(path.join(backupDir, `${rel.replaceAll('/', '_')}.orig`), original);
const restore = (): void => fs.writeFileSync(file, original);
process.on('SIGINT', () => { restore(); console.log('\nprzerwano – plik przywrócony'); process.exit(130); });

interface Mutant { line: number; name: string; before: string; after: string }
const mutants: Mutant[] = [];
const lines = original.split('\n');
let inBlockComment = false;
lines.forEach((text, i) => {
  const n = i + 1;
  const trimmed = text.trim();
  if (trimmed.startsWith('/*')) inBlockComment = true;
  const skip = inBlockComment || n < lineFrom || n > lineTo || trimmed.startsWith('//') || trimmed.startsWith('*')
    || trimmed.startsWith('import ') || trimmed.startsWith('export type') || trimmed.startsWith('type ') || trimmed === '';
  if (trimmed.includes('*/')) inBlockComment = false;
  if (skip) return;
  // Bez mutacji w komentarzu na końcu linii i w napisach (uproszczenie: tylko kod przed `//`).
  const code = text.replace(/\s\/\/.*$/, '');
  for (const op of OPERATORS) {
    for (const m of code.matchAll(op.re)) {
      const at = m.index;
      const quotesBefore = (code.slice(0, at).match(/['`"]/g) ?? []).length;
      if (quotesBefore % 2 === 1) continue; // wewnątrz napisu
      mutants.push({ line: n, name: op.name, before: text, after: text.slice(0, at) + op.to + text.slice(at + m[0].length) });
    }
  }
  // Warunek `if (…)` zawsze fałszywy (cały warunek, z dopasowaniem nawiasów w tej linii).
  for (const m of code.matchAll(/\bif \(/g)) {
    const open = m.index + m[0].length - 1;
    let depth = 0, close = -1;
    for (let k = open; k < code.length; k++) {
      if (code[k] === '(') depth++;
      else if (code[k] === ')' && --depth === 0) { close = k; break; }
    }
    if (close > open) mutants.push({ line: n, name: 'warunek if → false', before: text, after: `${text.slice(0, open + 1)}false${text.slice(close)}` });
  }
  if (STATEMENT.test(code)) mutants.push({ line: n, name: 'usuń instrukcję', before: text, after: '' });
});

/** Limit czasu jednego przebiegu testów: ustalany po przebiegu bez mutacji (zepsuty kod często tylko „wisi”). */
let limitMs = 300_000;
function runTests(): { ok: boolean; failed: string[]; timeout: boolean } {
  // MUTACJE=1: testy mogą czekać krócej (np. test huba na wiadomość) – zepsuty kod ma szybko paść, a nie czekać.
  const r = spawnSync(testCmd, {
    cwd: ROOT, shell: true, encoding: 'utf8', timeout: limitMs, killSignal: 'SIGKILL', maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, MUTACJE: '1' },
  });
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  const failed = [...out.matchAll(/^✖ (.+?) \(\d/gm)].map((x) => x[1] ?? '').filter((x) => !x.startsWith('test/'));
  return { ok: r.status === 0, failed, timeout: r.error !== undefined };
}

console.log(`${rel}: ${mutants.length} mutacji, testy: ${testCmd}`);
const t0 = Date.now();
const base = runTests();
if (!base.ok) { console.log(`Testy nie przechodzą BEZ mutacji – najpierw je napraw. ${base.failed.slice(0, 3).join(' | ')}`); process.exit(2); }
// Przekroczony limit = mutacja złapana (testy nie przeszły). 4× czas bez mutacji, minimum 5 s.
limitMs = Math.max(5000, 4 * (Date.now() - t0));
console.log(`przebieg bez mutacji: ${((Date.now() - t0) / 1000).toFixed(1)} s, limit na mutację: ${(limitMs / 1000).toFixed(0)} s`);

interface Result extends Mutant { killed: boolean; by: string[] }
const results: Result[] = [];
try {
  mutants.forEach((m, i) => {
    const copy = [...lines];
    copy[m.line - 1] = m.after;
    fs.writeFileSync(file, copy.join('\n'));
    const r = runTests();
    restore();
    const killed = !r.ok;
    results.push({ ...m, killed, by: r.timeout ? ['(przekroczony czas)'] : r.failed.slice(0, 3) });
    process.stdout.write(`\r${i + 1}/${mutants.length} · przeżyło ${results.filter((x) => !x.killed).length}   `);
  });
} finally {
  restore();
}
const survivors = results.filter((r) => !r.killed);
console.log(`\n\nWYNIK ${rel}: testy złapały ${results.length - survivors.length}/${results.length} mutacji (${Math.round(((results.length - survivors.length) / Math.max(1, results.length)) * 100)}%).`);
if (survivors.length) {
  console.log('Przeżyły (sprawdź: dziura w testach czy mutacja równoważna?):');
  for (const s of survivors) console.log(`  ${rel}:${s.line}  [${s.name}]\n      - ${s.before.trim()}\n      + ${s.after.trim() || '(usunięta linia)'}`);
}
fs.writeFileSync(path.join(backupDir, `${rel.replaceAll('/', '_')}.json`), JSON.stringify(results, null, 1));
