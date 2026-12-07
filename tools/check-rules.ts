// Strażnik zasad z AGENTS.md: sprawdza maszynowo to, co inaczej wychodzi dopiero na review.
//  - granice obszarów (zasady 1 i 7): pliki zmienione na branchu `<obszar>/<opis>` muszą należeć do obszaru,
//  - importy (zasady 3 i 4): stacje i fazy nie importują się nawzajem, klient nie importuje serwera i odwrotnie,
//  - zmiany addytywne (zasada 6) w ids.ts, vars.ts, events.ts, balance.ts; zmiana wartości balansu = ostrzeżenie,
//  - zakaz `any` i wyciszania kompilatora, zakaz `.only` / `.skip` w testach,
//  - testy do zmian: zmiana logiki bez zmiany w test/ albo e2e/ = błąd.
// Użycie: npm run rules [-- --base origin/main] [--area stacja-kopalnia]
// Obszar: --area, zmienna SCOPE_AREA albo nazwa brancha (w CI: GITHUB_HEAD_REF).
// Świadoma zmiana bez testu: ALLOW_NO_TEST=1 (w CI: etykieta PR `bez-testu`) – i uzasadnienie w opisie PR.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const git = (...args: string[]): string => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const tryGit = (...args: string[]): string | null => { try { return git(...args); } catch { return null; } };
const arg = (name: string): string | null => { const i = process.argv.indexOf(name); return i >= 0 ? (process.argv[i + 1] ?? null) : null; };

interface Problem { file: string; msg: string; fix: string }
const errors: Problem[] = [];
const warnings: Problem[] = [];

// ------------------------------------------------------------------ obszary (tabela z AGENTS.md)
const ADDITIVE = ['src/server/game/ids.ts', 'src/server/game/vars.ts', 'src/server/game/events.ts', 'src/server/game/balance.ts'];

interface AreaDef { own: string[]; needsTest: boolean }
function areaDef(area: string): AreaDef | 'all' | null {
  const m = /^(stacja|faza|minigierka)-([a-z0-9_]+)$/.exec(area);
  if (m) {
    const [, kind, id] = m;
    if (kind === 'stacja') return { own: [`src/server/game/stations/${id}.ts`, 'src/server/game/stations/index.ts'], needsTest: true };
    if (kind === 'faza') return { own: [`src/server/game/phases/${id}.ts`, 'src/server/game/phases/index.ts'], needsTest: true };
    // Minigierki sprawdza automatycznie e2e/minigames.spec.ts (każda z rejestru), więc własny test nie jest wymagany.
    return { own: [`src/client/phone/minigames/${id}.ts`, 'src/client/phone/minigames/index.ts'], needsTest: false };
  }
  const table: Record<string, AreaDef | 'all'> = {
    mapa: { own: ['src/server/game/map.ts', 'src/server/game/mapgen.ts', 'content/**'], needsTest: true },
    pogoda: { own: ['src/server/game/weather.ts', 'src/server/game/hazards.ts'], needsTest: true },
    boty: { own: ['src/server/game/bots.ts', 'tools/sim.ts'], needsTest: true },
    telefon: { own: ['src/client/phone/main.ts', 'src/client/phone/screens/**', 'public/join.html'], needsTest: true },
    ekran: { own: ['src/client/host/**', 'public/host.html'], needsTest: true },
    admin: { own: ['src/client/admin/**', 'public/admin.html'], needsTest: false },
    grafika: { own: ['public/assets/**', 'tools/make-placeholders.ts'], needsTest: false },
    testy: { own: ['test/**', 'e2e/**'], needsTest: false },
    // Rdzeń, narzędzia, CI, dokumentacja: zmiany przekrojowe, bez listy plików (reszta sprawdzeń działa).
    rdzen: 'all',
  };
  return table[area] ?? null;
}

const globRe = (g: string): RegExp => new RegExp(`^${g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\0').replace(/\*/g, '[^/]*').replace(/\0/g, '.*')}$`);
const matches = (file: string, globs: string[]): boolean => globs.some((g) => globRe(g).test(file));

// ------------------------------------------------------------------ co się zmieniło
const branch = process.env.GITHUB_HEAD_REF || process.env.GITHUB_REF_NAME || tryGit('rev-parse', '--abbrev-ref', 'HEAD') || '';
const area = arg('--area') ?? process.env.SCOPE_AREA ?? (branch.includes('/') ? branch.split('/')[0] ?? '' : '');
const baseRef = arg('--base') ?? process.env.RULES_BASE ?? (tryGit('rev-parse', '--verify', '--quiet', 'origin/main') ? 'origin/main' : 'main');
const mergeBase = tryGit('merge-base', baseRef, 'HEAD');

/** Plik → status (A dodany, M zmieniony, D usunięty). Commity od rozgałęzienia + niezacommitowane + nowe pliki. */
const changed = new Map<string, string>();
if (mergeBase) {
  const lines = [git('diff', '--name-status', '--no-renames', mergeBase), git('diff', '--name-status', '--no-renames', 'HEAD'), git('diff', '--name-status', '--no-renames', '--cached')].join('\n');
  for (const line of lines.split('\n')) {
    const [st, file] = line.split('\t');
    if (st && file) changed.set(file, st[0] ?? 'M');
  }
  // Nowe, jeszcze niedodane pliki: tylko z folderów projektu (lokalne śmieci edytorów nie są zmianą).
  for (const f of git('ls-files', '--others', '--exclude-standard').split('\n')) if (/^(src|test|e2e|tools|public|content|docs|\.github)\//.test(f)) changed.set(f, 'A');
}
const onMain = branch === 'main' || branch === 'HEAD';

// ------------------------------------------------------------------ 1. granice obszarów
if (!onMain && changed.size) {
  const def = area ? areaDef(area) : null;
  if (!def) {
    errors.push({
      file: `(branch ${branch})`,
      msg: area ? `nieznany obszar „${area}”` : 'nazwa brancha nie wskazuje obszaru',
      fix: 'branch `<obszar>/<opis>`, obszary: stacja-<typ>, faza-<id>, minigierka-<id>, mapa, pogoda, boty, telefon, ekran, admin, grafika, testy, rdzen (AGENTS.md, „Obszary”). Albo --area <obszar>.',
    });
  } else if (def !== 'all') {
    const common = ['docs/decisions/**', `test/${area}.test.ts`, `test/${area}-*.test.ts`, `e2e/${area}.spec.ts`, ...ADDITIVE];
    for (const file of changed.keys()) {
      if (matches(file, def.own) || matches(file, common)) continue;
      errors.push({
        file, msg: `plik spoza obszaru „${area}”`,
        fix: file.startsWith('test/') || file.startsWith('e2e/')
          ? `test swojego obszaru nazwij test/${area}.test.ts (albo e2e/${area}.spec.ts); cudzych testów nie zmieniaj`
          : 'cofnij zmianę albo ZATRZYMAJ SIĘ i opisz propozycję człowiekowi (AGENTS.md, zasady 1, 5 i 7)',
      });
    }
  }
}

// ------------------------------------------------------------------ 2. testy do zmian
if (!onMain && changed.size) {
  const def = area ? areaDef(area) : null;
  const needsTest = def === 'all' ? true : def?.needsTest ?? false;
  const logic = [...changed].filter(([f, st]) => st !== 'D' && /^src\/.*\.ts$/.test(f) && !/\/_template\.ts$/.test(f) && !(def !== 'all' && def && /\/index\.ts$/.test(f)));
  const tests = [...changed].filter(([f, st]) => st !== 'D' && /^(test|e2e)\//.test(f));
  if (needsTest && logic.length && !tests.length) {
    const msg = `zmiana kodu bez zmiany testów (${logic.map(([f]) => f).slice(0, 4).join(', ')}${logic.length > 4 ? ', …' : ''})`;
    const fix = 'dopisz test, który bez Twojej zmiany NIE przechodzi (AGENTS.md, „Testy”). Świadomy wyjątek: ALLOW_NO_TEST=1 / etykieta PR `bez-testu` + uzasadnienie w PR';
    (process.env.ALLOW_NO_TEST === '1' ? warnings : errors).push({ file: '(branch)', msg, fix });
  }
}

// ------------------------------------------------------------------ 3. zmiany addytywne + balans
function keysOf(file: string, src: string): Set<string> {
  const keys = new Set<string>();
  if (file.endsWith('ids.ts')) for (const m of src.matchAll(/'([\w-]+)'/g)) keys.add(m[1]!);
  for (const m of src.matchAll(/^\s*([A-Za-z_$][\w$]*)\??\s*:/gm)) keys.add(m[1]!);
  return keys;
}
async function loadBalance(src: string, tag: string): Promise<Record<string, unknown>> {
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rules-')), `balance-${tag}.ts`);
  fs.writeFileSync(tmp, src);
  const mod: unknown = await import(pathToFileURL(tmp).href);
  const b = typeof mod === 'object' && mod && 'BALANCE' in mod ? mod.BALANCE : null;
  return typeof b === 'object' && b ? Object.fromEntries(Object.entries(b)) : {};
}
if (mergeBase && area !== 'rdzen') {
  for (const file of ADDITIVE) {
    if (!changed.has(file)) continue;
    const before = tryGit('show', `${mergeBase}:${file}`);
    if (before === null) continue;
    const now = fs.existsSync(path.join(ROOT, file)) ? fs.readFileSync(path.join(ROOT, file), 'utf8') : '';
    const after = keysOf(file, now);
    for (const k of keysOf(file, before)) {
      if (!after.has(k)) errors.push({ file, msg: `usunięty albo przemianowany klucz „${k}”`, fix: 'w tym pliku zmiany są tylko addytywne (AGENTS.md, zasada 6): przywróć klucz, dodaj nowy obok' });
    }
    if (file.endsWith('balance.ts')) {
      const [old, cur] = [await loadBalance(before, 'base'), await loadBalance(now, 'head')];
      const diff = Object.keys(old).filter((k) => k in cur && JSON.stringify(old[k]) !== JSON.stringify(cur[k]));
      if (diff.length) {
        warnings.push({
          file, msg: `zmiana balansu: ${diff.map((k) => `${k} ${JSON.stringify(old[k])} → ${JSON.stringify(cur[k])}`).join(', ')}`,
          fix: '`npm run sim` przed i po, wynik w opisie PR (CI dopisze porównanie w komentarzu PR)',
        });
      }
    }
  }
}

// ------------------------------------------------------------------ 4. importy, any, wyciszanie, .only/.skip (całe repo)
function walk(dir: string): string[] {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return [];
  return fs.readdirSync(abs, { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(rel) : /\.ts$/.test(e.name) ? [rel] : [];
  });
}
const IMPORT_RE = /(?:^|[\s;])(?:import|export)\s[^'";]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|^\s*import\s+['"]([^'"]+)['"]/gm;
const STATIONS = 'src/server/game/stations/';
const PHASES = 'src/server/game/phases/';
const MINIGAMES = 'src/client/phone/minigames/';

const SELF = 'tools/check-rules.ts'; // sam zawiera wzorce, których szuka
for (const file of ['src', 'test', 'tools', 'e2e'].flatMap(walk).filter((f) => f !== SELF)) {
  const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const lines = src.split('\n');

  if (file.startsWith('src/')) {
    for (const m of src.matchAll(IMPORT_RE)) {
      const spec = m[1] ?? m[2] ?? m[3];
      if (!spec?.startsWith('.')) continue;
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), spec));
      const line = src.slice(0, m.index).split('\n').length;
      const bad = (msg: string, fix: string): void => { errors.push({ file: `${file}:${line}`, msg: `${msg} (import ${spec})`, fix }); };
      const isRegistry = /\/index\.ts$/.test(file);
      if (!isRegistry && (file.startsWith(STATIONS) || file.startsWith(PHASES)) && (target.startsWith(STATIONS) || target.startsWith(PHASES)) && target !== file) {
        bad('stacja/faza importuje inną stację albo fazę', 'komunikacja tylko przez g, zdarzenia (g.emit / g.bus.on), vars.ts i balance.ts (AGENTS.md, zasada 3)');
      }
      if (file.startsWith('src/client/') && target.startsWith('src/server/')) bad('klient importuje kod serwera', 'klient rysuje to, co przysłał serwer; wspólne typy tylko z src/shared (zasada 4)');
      if (file.startsWith('src/server/') && target.startsWith('src/client/')) bad('serwer importuje kod klienta', 'wspólne rzeczy tylko w src/shared');
      // Wyjątek: teksty gry (dane, nie kod) – docs/decisions/tech/2026-12-07-teksty-w-content.md.
      const isTexts = /^content\/teksty\/[\w-]+\.json$/.test(target);
      if (file.startsWith('src/shared/') && !target.startsWith('src/shared/') && !isTexts) bad('src/shared importuje spoza src/shared', 'src/shared nie zależy od serwera ani klienta');
      if (file.startsWith(MINIGAMES) && !isRegistry && target !== `${MINIGAMES}types.ts` && !target.startsWith('src/shared/')) {
        bad('minigierka importuje coś poza types.ts i src/shared', 'minigierka rozmawia ze światem tylko przez ctx (MinigameContext)');
      }
    }
  }

  lines.forEach((raw, i) => {
    const code = raw.replace(/\/\/.*$/, '').replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`/g, '""');
    const at = `${file}:${i + 1}`;
    if (/(?::\s*any\b|\bas\s+any\b|<any>|\bany\[\])/.test(code)) errors.push({ file: at, msg: 'użyte `any`', fix: 'konkretny typ, `unknown` + zawężenie albo schemat zod (AGENTS.md, „Konwencje TypeScript”)' });
    if (/@ts-(ignore|nocheck)|eslint-disable/.test(raw)) errors.push({ file: at, msg: 'wyciszenie kompilatora', fix: 'napraw typ zamiast wyciszać' });
    if (/^(test|e2e)\//.test(file) && (/\b(test|it|describe)\.(only|skip)\s*\(/.test(code) || /[{,]\s*(only|skip|todo)\s*:\s*true/.test(code))) {
      errors.push({ file: at, msg: 'test wyłączony albo zawężony (.only / .skip / todo)', fix: 'nie wyłączaj testów, żeby przeszły: napraw kod albo test (AGENTS.md, „Testy”)' });
    }
  });
}

// ------------------------------------------------------------------ raport
const head = `Reguły AGENTS.md · branch ${branch || '?'} · obszar ${area || '–'} · zmienione pliki: ${changed.size} (od ${mergeBase ? baseRef : 'brak bazy'})`;
console.log(head);
for (const w of warnings) console.log(`\x1b[33m UWAGA\x1b[0m ${w.file}: ${w.msg}\n        → ${w.fix}`);
for (const e of errors) console.log(`\x1b[31m BŁĄD \x1b[0m ${e.file}: ${e.msg}\n        → ${e.fix}`);
console.log(errors.length ? `\x1b[31m${errors.length} naruszeń reguł\x1b[0m` : '\x1b[32mREGUŁY OK\x1b[0m');
process.exit(errors.length ? 1 : 0);
