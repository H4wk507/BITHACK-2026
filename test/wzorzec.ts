// ZŁOTY WZORZEC na czas refaktoru: nagrywa pełne partie botów (każde zdarzenie gry, stan ekranu gry, ekrany telefonów,
// stan admina co sekundę gry) i porównuje je po zmianie. Refaktor, który nie zmienia zachowania, daje identyczny zapis.
// To NIE jest test w `npm test` (każda zamierzona zmiana gry zmienia zapis) – używasz go na czas jednej zmiany:
//
//   npx tsx test/wzorzec.ts zapisz     # PRZED refaktorem (na czystym main / przed swoimi zmianami)
//   ... refaktor ...
//   npx tsx test/wzorzec.ts            # PO: „bez zmian” albo pierwsza różnica w każdej partii (takt, faza, co i gdzie)
//
// Zapis trafia do logs/wzorzec/ (nie commitujemy). Opis: test/README.md, „Refaktor bez psucia logiki”.
import fs from 'node:fs';
import path from 'node:path';
import { Game } from '../src/server/game/game.ts';
import { addBot } from '../src/server/game/bots.ts';
import { generateMap } from '../src/server/game/map.ts';
import { MAP, ROOT } from './helpers.ts';

const DIR = path.join(ROOT, 'logs', 'wzorzec');
const STATS = { conns: 0, msgsIn: 0, msgsOut: 0, badMsgs: 0, tooFast: 0, tickMsMax: 0, uptimeS: 0 };
/** Co ile taktów (po 50 ms) zdjęcie widoków: 20 = co sekundę gry. */
const VIEWS_EVERY = 20;
const MAX_TICKS = 200_000;

interface Scenario { name: string; seed: number; bots: number; speed?: number; randomMap?: boolean }
const SCENARIOS: Scenario[] = [
  ...[1, 2, 3].flatMap((seed) => [2, 3, 4].map((bots) => ({ name: `s${seed}-b${bots}`, seed, bots }))),
  { name: 's4-b3-x3', seed: 4, bots: 3, speed: 3 },
  { name: 's5-b4-mapa', seed: 5, bots: 4, randomMap: true },
  { name: 's6-b2-mapa', seed: 6, bots: 2, randomMap: true },
];

/** Jedna partia botów od lobby do match_end (+ kilka sekund): linie JSON do porównania. */
function record(sc: Scenario): string[] {
  let t = 1_000_000;
  const lines: string[] = [];
  let tick = 0;
  const g = new Game({
    map: MAP, now: () => t, seed: sc.seed, speed: sc.speed ?? 1,
    ...(sc.randomMap ? { mapForMatch: (seed: number) => generateMap(seed, MAP) } : {}),
    onError: (e, where) => lines.push(JSON.stringify({ tick, error: where, msg: e instanceof Error ? e.message : String(e) })),
  });
  let endedAt: number | null = null;
  g.bus.onAny((type, data) => {
    lines.push(JSON.stringify({ tick, phase: g.phase.id, ev: type, data }));
    if (type === 'match_end' && endedAt === null) endedAt = tick;
  });
  // Boty losują przez Math.random: ten sam seed = ta sama partia (jak tools/sim.ts).
  const orig = Math.random;
  let s = sc.seed >>> 0;
  Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  try {
    for (let i = 0; i < sc.bots; i++) { const r = addBot(g); if ('error' in r) throw new Error(r.error); }
    const err = g.start();
    if (err) throw new Error(err);
    while (tick < MAX_TICKS && (endedAt === null || tick < endedAt + 5 * VIEWS_EVERY)) {
      t += 50;
      tick++;
      g.tick();
      if (tick % VIEWS_EVERY === 0) {
        lines.push(JSON.stringify({ tick, phase: g.phase.id, tv: g.hostState(STATS) }));
        for (const p of g.playersList()) lines.push(JSON.stringify({ tick, phase: g.phase.id, phone: p.nick, screen: g.phoneScreen(p) }));
        lines.push(JSON.stringify({ tick, phase: g.phase.id, admin: g.adminState() }));
      }
    }
    if (endedAt === null) lines.push(JSON.stringify({ tick, error: 'partia nie doszła do match_end' }));
  } finally {
    Math.random = orig;
  }
  return lines;
}

/** Pierwsza różnica: numer linii i obie wersje (skrócone do miejsca różnicy). */
function firstDiff(a: string[], b: string[]): string | null {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const x = a[i], y = b[i];
    if (x === y) continue;
    if (x === undefined) return `linia ${i + 1}: PO zmianie jest więcej zapisu:\n    + ${y?.slice(0, 300)}`;
    if (y === undefined) return `linia ${i + 1}: PO zmianie zapis kończy się wcześniej, brakuje:\n    - ${x.slice(0, 300)}`;
    let k = 0;
    while (k < x.length && x[k] === y[k]) k++;
    const from = Math.max(0, k - 120);
    return `linia ${i + 1} (znak ${k}):\n    - PRZED: …${x.slice(from, k + 180)}\n    + PO:    …${y.slice(from, k + 180)}`;
  }
  return null;
}

const save = process.argv.includes('zapisz');
fs.mkdirSync(DIR, { recursive: true });
let changed = 0;
for (const sc of SCENARIOS) {
  const lines = record(sc);
  const file = path.join(DIR, `${sc.name}.jsonl`);
  if (save) {
    fs.writeFileSync(file, lines.join('\n') + '\n');
    console.log(`zapisano ${sc.name}: ${lines.length} linii`);
    continue;
  }
  if (!fs.existsSync(file)) { console.log(`brak wzorca ${sc.name} – najpierw: npx tsx test/wzorzec.ts zapisz`); changed++; continue; }
  const before = fs.readFileSync(file, 'utf8').trimEnd().split('\n');
  const diff = firstDiff(before, lines);
  if (diff) { changed++; console.log(`\x1b[31mZMIANA\x1b[0m ${sc.name}: ${diff}`); } else console.log(`\x1b[32mbez zmian\x1b[0m ${sc.name} (${lines.length} linii)`);
}
if (!save) {
  console.log(changed ? `\n${changed}/${SCENARIOS.length} partii zachowuje się inaczej niż przed zmianą.` : '\nWszystkie partie identyczne jak przed zmianą.');
  process.exit(changed ? 1 : 0);
}
