// Symulator: partie samych botów bez UI i sieci, z udawanym zegarem. Do strojenia balance.ts i łapania błędów logiki.
// Użycie: npm run sim -- [liczba_partii=50] [liczba_botów=4]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Game } from '../src/server/game/game.ts';
import { addBot } from '../src/server/game/bots.ts';
import { loadMapFile } from '../src/server/game/map.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const map = loadMapFile(path.join(ROOT, 'content/map.json'));

export interface SimResult { seed: number; errors: string[]; scores: number[]; durationMs: number; events: number }

export function simulate(seed: number, bots = 4): SimResult {
  let t = 1_000_000;
  const errors: string[] = [];
  const g = new Game({ map, now: () => t, seed, onError: (e, where) => errors.push(`${where}: ${e instanceof Error ? e.message : String(e)}`) });
  let events = 0;
  g.bus.onAny(() => { events++; });
  // Boty używają Math.random: podmieniamy na RNG z seedem, żeby partie były powtarzalne.
  const orig = Math.random;
  let s = seed >>> 0;
  Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  try {
    for (let i = 0; i < bots; i++) { const r = addBot(g); if ('error' in r) throw new Error(r.error); }
    const err = g.start();
    if (err) throw new Error(err);
    const t0 = t;
    let guard = 0;
    while (g.phase.id !== 'koniec' && guard++ < 2_000_000) { t += 50; g.tick(); }
    return { seed, errors, scores: g.elves().map((p) => p.score).sort((a, b) => b - a), durationMs: t - t0, events };
  } finally {
    Math.random = orig;
  }
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const n = Number(process.argv[2] ?? 50);
  const bots = Number(process.argv[3] ?? 4);
  const results = Array.from({ length: n }, (_, i) => simulate(1000 + i, bots));
  const avg = (f: (r: SimResult) => number): string => (results.reduce((a, r) => a + f(r), 0) / results.length).toFixed(1);
  const errs = results.flatMap((r) => r.errors);
  console.log(`partie: ${n}, boty: ${bots}`);
  console.log(`śr. punkty zwycięzcy: ${avg((r) => r.scores[0] ?? 0)} · śr. suma punktów: ${avg((r) => r.scores.reduce((a, b) => a + b, 0))} · śr. zdarzeń: ${avg((r) => r.events)}`);
  console.log(`przykład (seed ${results[0]?.seed}): ${results[0]?.scores.join(' / ')}`);
  console.log(errs.length ? `BŁĘDY (${errs.length}): ${[...new Set(errs)].slice(0, 5).join(' | ')}` : 'błędów: 0');
  process.exit(errs.length ? 1 : 0);
}
