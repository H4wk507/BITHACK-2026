// Symulator: partie samych botów bez UI i sieci, z udawanym zegarem. Do strojenia balance.ts i łapania błędów logiki.
// Użycie: npm run sim -- [liczba_partii=50] [liczba_botów=4] [--json]
// --json: wynik jako JSON (CI porównuje balans main ↔ PR przez tools/sim-diff.ts).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Game } from '../src/server/game/game.ts';
import { addBot } from '../src/server/game/bots.ts';
import { loadMapFile } from '../src/server/game/map.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const map = loadMapFile(path.join(ROOT, 'content/map.json'));

/** days: do którego dnia doszła partia; failed: Wigilia jako „Lista niegrzecznych” (któryś dzień poniżej planu). */
export interface SimResult { seed: number; errors: string[]; scores: number[]; durationMs: number; events: number; days: number; failed: boolean }

/** onTick: wołane po każdym takcie (testy sprawdzają w nim niezmienniki gry). */
export function simulate(seed: number, bots = 4, onTick?: (g: Game) => void): SimResult {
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
    while (g.phase.id !== 'wigilia' && guard++ < 2_000_000) { t += 50; g.tick(); onTick?.(g); }
    return { seed, errors, scores: g.elves().map((p) => p.score).sort((a, b) => b - a), durationMs: t - t0, events, days: g.round, failed: g.vars.dayResult === 'fail' };
  } finally {
    Math.random = orig;
  }
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const pos = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const n = Number(pos[0] ?? 50);
  const bots = Number(pos[1] ?? 4);
  const results = Array.from({ length: n }, (_, i) => simulate(1000 + i, bots));
  const mean = (f: (r: SimResult) => number): number => results.reduce((a, r) => a + f(r), 0) / results.length;
  const avg = (f: (r: SimResult) => number): string => mean(f).toFixed(1);
  const errs = results.flatMap((r) => r.errors);
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({
      games: n, bots,
      winnerScore: mean((r) => r.scores[0] ?? 0),
      totalScore: mean((r) => r.scores.reduce((a, b) => a + b, 0)),
      scoreSpread: mean((r) => (r.scores[0] ?? 0) - (r.scores[r.scores.length - 1] ?? 0)),
      durationS: mean((r) => r.durationMs / 1000),
      events: mean((r) => r.events),
      errors: errs.length,
    }));
    process.exit(errs.length ? 1 : 0);
  }
  console.log(`partie: ${n}, boty: ${bots}`);
  console.log(`śr. punkty zwycięzcy: ${avg((r) => r.scores[0] ?? 0)} · śr. suma punktów: ${avg((r) => r.scores.reduce((a, b) => a + b, 0))} · śr. zdarzeń: ${avg((r) => r.events)}`);
  console.log(`śr. dni: ${avg((r) => r.days)} · cała partia bez porażki (Wigilia z wynikami): ${results.filter((r) => !r.failed).length}/${n} · śr. czas partii: ${avg((r) => r.durationMs / 1000)} s`);
  console.log(`przykład (seed ${results[0]?.seed}): ${results[0]?.scores.join(' / ')}`);
  console.log(errs.length ? `BŁĘDY (${errs.length}): ${[...new Set(errs)].slice(0, 5).join(' | ')}` : 'błędów: 0');
  process.exit(errs.length ? 1 : 0);
}
