// Symulator: partie samych botów bez UI i bez sieci, z udawanym zegarem (sekundy gry liczą się w milisekundach).
// Użycie: npm run sim -- [liczba_partii=100] [role po przecinku, np. gornik,pakowacz,zlodziej,mieszany]
// Wynik: jak często plan się udaje, ile kradzieży, ile wpadek, przestoje. Do strojenia server/game/balance.js.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Game } from '../server/game/game.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const map = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/map.json'), 'utf8'));
const N = Number(process.argv[2] || 100);
const roles = (process.argv[3] || 'gornik,pakowacz,zlodziej,mieszany').split(',');

export function simulate(seed, roleList = roles) {
  let t = 0;
  const errors = [];
  const g = new Game({ map, now: () => t, seed, onError: (err, where) => errors.push(`${where}: ${err.message}`) });
  const origRandom = Math.random;
  // Boty używają Math.random: podmieniamy na RNG z seedem, żeby partie były powtarzalne.
  let s = seed >>> 0;
  Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  try {
    for (const r of roleList) g.addBot(r);
    const err = g.start();
    if (err) throw new Error(err);
    let guard = 0;
    while (g.phase.id !== 'koniec' && guard++ < 1_000_000) { t += 50; g.tick(); }
    const f = g.phase.data.final;
    return { seed, errors, planOk: f.planOk, stored: f.stored, target: f.planTarget,
             stashed: g.playersList().reduce((a, p) => a + p.stats.stashed, 0),
             caught: g.playersList().reduce((a, p) => a + p.stats.caught, 0),
             heat0Days: null, ranking: f.ranking.map((r) => `${r.nick}:${r.sack}`).join(' ') };
  } finally {
    Math.random = origRandom;
  }
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const results = [];
  for (let i = 0; i < N; i++) results.push(simulate(1000 + i));
  const avg = (f) => (results.reduce((a, r) => a + f(r), 0) / results.length).toFixed(1);
  const errs = results.flatMap((r) => r.errors);
  console.log(`partie: ${N}, role: ${roles.join(', ')}`);
  console.log(`plan wykonany: ${Math.round((results.filter((r) => r.planOk).length / N) * 100)}% (cel ${results[0].target})`);
  console.log(`śr. w magazynie: ${avg((r) => r.stored)} · śr. kradzieży: ${avg((r) => r.stashed)} · śr. wpadek: ${avg((r) => r.caught)}`);
  console.log(`przykład (seed ${results[0].seed}): ${results[0].ranking}`);
  console.log(errs.length ? `BŁĘDY (${errs.length}): ${[...new Set(errs)].slice(0, 5).join(' | ')}` : 'błędów: 0');
  process.exit(errs.length ? 1 : 0);
}
