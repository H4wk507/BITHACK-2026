// Teksty gry (content/teksty/*.json, src/shared/teksty.ts): podstawianie zmiennych i zgodność plików z kodem.
// Po ręcznej edycji tekstów ten test mówi, gdy zgubiono albo przekręcono zmienną ({n}), albo tekst nie jest nigdzie używany.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { fill, lookup, T, varsIn } from '../src/shared/teksty.ts';

const DIR = path.join('content', 'teksty');

function filesIn(dir: string, ext: RegExp): string[] {
  return fs.readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && ext.test(e.name))
    .map((e) => path.join(e.parentPath, e.name));
}

/** Wszystkie liście słownika: ścieżka → tekst albo lista tekstów. */
function leaves(obj: unknown, prefix = ''): Map<string, string | string[]> {
  const out = new Map<string, string | string[]>();
  if (typeof obj !== 'object' || obj === null) return out;
  for (const [k, v] of Object.entries(obj)) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') out.set(p, v);
    else if (Array.isArray(v)) out.set(p, v.map(String));
    else for (const [pp, vv] of leaves(v, p)) out.set(pp, vv);
  }
  return out;
}

/** Nazwy pól obiektu-literału `{ a, b: x, c: f(1, 2) }` (start = indeks „{”). null = nie da się sprawdzić (spread). */
function objectKeys(src: string, start: number): string[] | null {
  let depth = 0;
  let seg = '';
  const segs: string[] = [];
  let quote: string | null = null;
  for (let i = start; i < src.length; i++) {
    const ch = src[i] ?? '';
    if (quote) {
      if (ch === '\\') { i++; continue; }
      if (ch === quote) quote = null;
      if (depth === 1) seg += 'x';
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; if (depth === 1) seg += 'x'; continue; }
    if ('{[('.includes(ch)) { depth++; if (depth === 1) continue; }
    if ('}])'.includes(ch)) {
      depth--;
      if (depth === 0) { segs.push(seg); break; }
    }
    if (depth === 1 && ch === ',') { segs.push(seg); seg = ''; continue; }
    if (depth === 1) seg += ch;
  }
  const keys: string[] = [];
  for (const s of segs.map((x) => x.trim()).filter(Boolean)) {
    if (s.startsWith('...')) return null;
    const m = /^([A-Za-z_$][\w$]*)/.exec(s);
    if (!m?.[1]) return null;
    keys.push(m[1]);
  }
  return keys;
}

const srcFiles = filesIn('src', /\.ts$/).filter((f) => !f.endsWith('_template.ts') && !f.endsWith(path.join('shared', 'teksty.ts')));
const htmlFiles = filesIn('public', /\.html$/).filter((f) => !f.includes(`${path.sep}build${path.sep}`));
const all = leaves(T);

test('fill: zmienne, odmiana liczebników, brakująca zmienna zostaje widoczna', () => {
  assert.equal(fill('Elfy: {n}/{max}', { n: 3, max: 8 }), 'Elfy: 3/8');
  assert.equal(fill('Lud: {lud|osoba|osoby|osób}', { lud: 1 }), 'Lud: 1 osoba');
  assert.equal(fill('Lud: {lud|osoba|osoby|osób}', { lud: 3 }), 'Lud: 3 osoby');
  assert.equal(fill('Lud: {lud|osoba|osoby|osób}', { lud: 12 }), 'Lud: 12 osób');
  assert.equal(fill('Lud: {lud|osoba|osoby|osób}', { lud: 22 }), 'Lud: 22 osoby');
  assert.equal(fill('Zostało {n} s', {}), 'Zostało {n} s');
  assert.equal(fill('[[kilof]] {nick} kopie', { nick: 'Ala' }), '[[kilof]] Ala kopie');
  assert.deepEqual(varsIn('{a} i {b|x|y|z} i {a}'), ['a', 'b']);
});

test('pliki content/teksty/*.json: same teksty i listy tekstów, każdy plik w słowniku T', () => {
  type Node = string | string[] | { [k: string]: Node };
  const NodeSchema: z.ZodType<Node> = z.lazy(() => z.union([z.string().min(1), z.array(z.string().min(1)), z.record(z.string(), NodeSchema)]));
  for (const f of filesIn(DIR, /\.json$/)) {
    const name = path.basename(f, '.json');
    const raw: unknown = JSON.parse(fs.readFileSync(f, 'utf8'));
    const r = NodeSchema.safeParse(raw);
    assert.ok(r.success, `${f}: tylko teksty ("..."), listy (["...", "..."]) i grupy ({ ... }); puste teksty niedozwolone`);
    assert.ok(name in T, `${f}: dopisz import w src/shared/teksty.ts`);
  }
});

test('zmienne w tekstach zgadzają się z tym, co podaje kod (t / tl)', () => {
  const problems: string[] = [];
  for (const f of srcFiles) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(/\b(t|tl)\(\s*['"]([\w.]+)['"]\s*(,\s*)?/g)) {
      const key = m[2] ?? '';
      const line = src.slice(0, m.index).split('\n').length;
      const v = lookup(key);
      if (v === undefined) { problems.push(`${f}:${line}: brak tekstu „${key}” w content/teksty`); continue; }
      const texts = Array.isArray(v) ? v.map(String) : [String(v)];
      const inText = [...new Set(texts.flatMap(varsIn))].sort();
      const after = (m.index ?? 0) + m[0].length;
      let given: string[] | null = [];
      if (m[3]) given = src[after] === '{' ? objectKeys(src, after) : null;
      if (given === null) continue; // zmienne z wyrażenia – nie da się sprawdzić statycznie
      given.sort();
      const missing = inText.filter((x) => !given.includes(x));
      const extra = given.filter((x) => !inText.includes(x));
      if (missing.length) problems.push(`${f}:${line}: tekst „${key}” używa {${missing.join('}, {')}}, a kod ich nie podaje`);
      if (extra.length) problems.push(`${f}:${line}: kod podaje do „${key}” zmienne ${extra.join(', ')}, których tekst nie używa (zgubione przy edycji?)`);
    }
  }
  assert.deepEqual(problems, [], `teksty niezgodne z kodem:\n${problems.join('\n')}`);
});

test('data-t w public/*.html wskazuje istniejący tekst', () => {
  const problems: string[] = [];
  for (const f of htmlFiles) {
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/data-t="([^"]+)"/g)) {
      if (typeof lookup(m[1] ?? '') !== 'string') problems.push(`${f}: data-t="${m[1]}" – brak tekstu`);
    }
  }
  assert.deepEqual(problems, []);
});

test('każdy tekst z content/teksty jest gdzieś używany (nieużywany = zmiana nic nie zmieni w grze)', () => {
  const refs = new Set<string>();
  const add = (p: string): void => { refs.add(p.replace(/\.$/, '')); };
  for (const f of [...srcFiles, ...htmlFiles]) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(/['"`]([a-z]\w*(?:\.\w+)+\.?)(?=['"`]|\$\{)/g)) add(m[1] ?? ''); // 'a.b.c' i `a.b.${id}`
    for (const m of src.matchAll(/\bT((?:\.\w+)+)/g)) add((m[1] ?? '').slice(1)); // T.fazy.wieczor.ulepszenia[id]
  }
  const used = (p: string): boolean => {
    const parts = p.split('.');
    for (let i = parts.length; i >= 2; i--) if (refs.has(parts.slice(0, i).join('.'))) return true;
    return false;
  };
  const unused = [...all.keys()].filter((p) => !used(p));
  assert.deepEqual(unused, [], `teksty bez użycia w kodzie – usuń je albo użyj:\n${unused.join('\n')}`);
});
