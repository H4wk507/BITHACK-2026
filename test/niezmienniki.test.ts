// Niezmienniki gry w wielu partiach botów (fuzzing całej logiki): po każdym takcie świat musi być spójny.
// Błąd podaje seed, liczbę botów i takt – odtworzysz go: simulate(seed, boty) z tools/sim.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HostStateSchema } from '../src/shared/protocol.ts';
import { PhoneScreenSchema } from '../src/shared/screens.ts';
import { PHASE_IDS, type PhaseId } from '../src/server/game/ids.ts';
import type { Game } from '../src/server/game/game.ts';
import { simulate } from '../tools/sim.ts';

const STATS = { conns: 0, msgsIn: 0, msgsOut: 0, badMsgs: 0, tooFast: 0, tickMsMax: 0, uptimeS: 0 };
const SEEDS = Array.from({ length: 8 }, (_, i) => 500 + i);
const VIEWS_EVERY = 20; // walidacja widoków co 20 taktów (1 s gry): pełna co takt byłaby wolna

function check(g: Game, tick: number): string | null {
  if (!(PHASE_IDS as readonly PhaseId[]).includes(g.phase.id)) return `nieznana faza ${g.phase.id}`;
  const seen = new Map<string, string>();
  for (const p of g.elves()) {
    if (!Number.isInteger(p.x) || !Number.isInteger(p.y) || p.x < 0 || p.y < 0 || p.x >= g.map.w || p.y >= g.map.h) return `${p.nick} poza mapą (${p.x},${p.y})`;
    if (!g.isFree(p.x, p.y, p.token)) return `${p.nick} stoi na zablokowanym polu (${p.x},${p.y})`;
    const k = `${p.x},${p.y}`;
    const other = seen.get(k);
    if (other) return `${p.nick} i ${other} na tym samym polu (${k})`;
    seen.set(k, p.nick);
    if (!Number.isFinite(p.score) || !Number.isInteger(p.score)) return `${p.nick}: punkty ${p.score}`;
    if (p.minigame && !g.objectById(p.minigame.stationId)) return `${p.nick}: minigierka przy nieistniejącej stacji ${p.minigame.stationId}`;
    for (const [k2, v] of Object.entries(p.stats)) if (!Number.isFinite(v)) return `${p.nick}: statystyka ${k2} = ${v}`;
  }
  if (g.phase.endsAt !== null && g.phase.endsAt < g.phase.startedAt) return 'faza kończy się przed startem';
  if (tick % VIEWS_EVERY === 0) {
    const hs = HostStateSchema.safeParse(g.hostState(STATS));
    if (!hs.success) return `stan TV niezgodny ze schematem: ${hs.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`;
    for (const p of g.playersList()) {
      const ps = PhoneScreenSchema.safeParse(g.phoneScreen(p));
      if (!ps.success) return `ekran telefonu ${p.nick} niezgodny ze schematem: ${ps.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`;
    }
  }
  return null;
}

for (const bots of [2, 3, 4]) {
  test(`niezmienniki: ${SEEDS.length} partii po ${bots} boty`, () => {
    for (const seed of SEEDS) {
      let tick = 0;
      let lastPhase = '';
      const r = simulate(seed, bots, (g) => {
        tick++;
        lastPhase = g.phase.id;
        const bad = check(g, tick);
        if (bad) assert.fail(`seed ${seed}, ${bots} boty, takt ${tick} (faza ${g.phase.id}): ${bad}`);
      });
      assert.deepEqual(r.errors, [], `seed ${seed}, ${bots} boty: błędy silnika`);
      assert.equal(lastPhase, 'koniec', `seed ${seed}, ${bots} boty: partia nie doszła do końca (utknęła w ${lastPhase})`);
      assert.equal(r.scores.length, bots);
    }
  });
}
