// Symulator: partie samych botów bez UI i sieci, z udawanym zegarem. Do strojenia balance.ts i łapania błędów logiki.
// Użycie: npm run sim -- [liczba_partii=50] [liczba_botów=4] [--json]
// --json: wynik jako JSON (CI porównuje balans main ↔ PR przez tools/sim-diff.ts).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Game } from '../src/server/game/game.ts';
import { addBot } from '../src/server/game/bots.ts';
import { loadMapFile } from '../src/server/game/map.ts';
import { BALANCE } from '../src/server/game/balance.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const map = loadMapFile(path.join(ROOT, 'content/map.json'));

/** Wynik jednego dnia (zdarzenie day_result): stos na koniec dnia vs plan i górna kreska. */
export interface SimDay { day: number; stack: number; plan: number; upper: number; result: 'fail' | 'plan' | 'upper' }

/**
 * days: do którego dnia doszła partia; failed: Wigilia jako „Lista niegrzecznych” (któryś dzień poniżej planu).
 * dayResults: ocena każdego rozegranego dnia; upgrades: zdobyte ulepszenia; stacked / stashed: prezenty na stos / do dacz;
 * heatAvg: średnie ciepło w czasie dni (próbka co takt).
 */
export interface SimResult {
  seed: number; errors: string[]; scores: number[]; durationMs: number; events: number; days: number; failed: boolean;
  dayResults: SimDay[]; upgrades: number; stacked: number; stashed: number; heatAvg: number;
}

/** onTick: wołane po każdym takcie (testy sprawdzają w nim niezmienniki gry). */
export function simulate(seed: number, bots = 4, onTick?: (g: Game) => void): SimResult {
  let t = 1_000_000;
  const errors: string[] = [];
  const g = new Game({ map, now: () => t, seed, onError: (e, where) => errors.push(`${where}: ${e instanceof Error ? e.message : String(e)}`) });
  let events = 0;
  g.bus.onAny(() => { events++; });
  const dayResults: SimDay[] = [];
  let upgrades = 0, stacked = 0, stashed = 0, heatSum = 0, heatTicks = 0;
  g.bus.on('day_result', (e) => { dayResults.push({ ...e }); });
  g.bus.on('upgrade_unlocked', () => { upgrades++; });
  g.bus.on('gift_stacked', () => { stacked++; });
  g.bus.on('gift_stashed', () => { stashed++; });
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
    while (g.phase.id !== 'wigilia' && guard++ < 2_000_000) {
      t += 50; g.tick(); onTick?.(g);
      if (g.phase.id === 'dzien') { heatSum += g.vars.heat; heatTicks++; }
    }
    return {
      seed, errors, scores: g.elves().map((p) => p.score).sort((a, b) => b - a), durationMs: t - t0, events, days: g.round,
      failed: g.vars.dayResult === 'fail', dayResults, upgrades, stacked, stashed, heatAvg: heatTicks ? heatSum / heatTicks : 0,
    };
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
  const pct = (k: number, of: number): string => (of ? `${((k / of) * 100).toFixed(1).replace('.0', '')}%` : '–');
  const won = results.filter((r) => !r.failed).length;
  // Ocena dnia d: tylko partie, które do niego doszły (porażka kończy partię).
  const days = Array.from({ length: BALANCE.days }, (_, i) => {
    const played = results.flatMap((r) => r.dayResults.filter((d) => d.day === i + 1));
    const plan = played.filter((d) => d.result !== 'fail').length;
    const upper = played.filter((d) => d.result === 'upper').length;
    const goal = played[0] ? `${played[0].plan}/${played[0].upper}` : '–';
    const stack = played.length ? (played.reduce((a, d) => a + d.stack, 0) / played.length).toFixed(1) : '–';
    return { day: i + 1, played: played.length, plan, upper, goal, stack };
  });
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({
      games: n, bots,
      winnerScore: mean((r) => r.scores[0] ?? 0),
      totalScore: mean((r) => r.scores.reduce((a, b) => a + b, 0)),
      scoreSpread: mean((r) => (r.scores[0] ?? 0) - (r.scores[r.scores.length - 1] ?? 0)),
      durationS: mean((r) => r.durationMs / 1000),
      events: mean((r) => r.events),
      errors: errs.length,
      planMet: won / n,
      upperPerGame: mean((r) => r.dayResults.filter((d) => d.result === 'upper').length),
      upgrades: mean((r) => r.upgrades),
      heatAvg: mean((r) => r.heatAvg),
      stacked: mean((r) => r.stacked),
      stashed: mean((r) => r.stashed),
    }));
    process.exit(errs.length ? 1 : 0);
  }
  console.log(`partie: ${n}, boty: ${bots}`);
  console.log(`śr. punkty zwycięzcy: ${avg((r) => r.scores[0] ?? 0)} · śr. suma punktów: ${avg((r) => r.scores.reduce((a, b) => a + b, 0))} · śr. zdarzeń: ${avg((r) => r.events)}`);
  console.log(`śr. dni: ${avg((r) => r.days)} · cała partia bez porażki (Wigilia z wynikami): ${results.filter((r) => !r.failed).length}/${n} · śr. czas partii: ${avg((r) => r.durationMs / 1000)} s`);
  console.log(`plan wykonany (wszystkie dni): ${pct(won, n)} · Lista niegrzecznych: ${pct(n - won, n)} · górna kreska: śr. ${avg((r) => r.dayResults.filter((d) => d.result === 'upper').length)} na partię · ulepszenia: śr. ${avg((r) => r.upgrades)} na partię`);
  console.log(`śr. ciepło w dzień: ${avg((r) => r.heatAvg)} · prezenty na stos: śr. ${avg((r) => r.stacked)} · do dacz: śr. ${avg((r) => r.stashed)} na partię`);
  console.log('dzień | cel (plan/kreska) | rozegrany | plan wykonany | górna kreska | śr. stos');
  for (const d of days) console.log(`${d.day} | ${d.goal} | ${d.played} | ${pct(d.plan, d.played)} | ${pct(d.upper, d.played)} | ${d.stack}`);
  console.log(`przykład (seed ${results[0]?.seed}): ${results[0]?.scores.join(' / ')}`);
  console.log(errs.length ? `BŁĘDY (${errs.length}): ${[...new Set(errs)].slice(0, 5).join(' | ')}` : 'błędów: 0');
  process.exit(errs.length ? 1 : 0);
}
