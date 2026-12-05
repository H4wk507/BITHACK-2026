// Pakowalnia (S3) przy nierównych taktach serwera i pełnej kupce: odstęp między prezentami ma być dokładny.
// Uzupełnia test/stacja-pakowalnia.test.ts (tam takty po 50 ms, które dzielą packIntervalMs bez reszty).
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Game } from '../src/server/game/game.ts';
import { scenario } from './helpers.ts';

function pakowalnia(g: Game): string {
  const o = g.objectsOfType('pakowalnia')[0];
  if (o) return o.id;
  for (let y = 1; y < g.map.h - 2; y++) for (let x = 1; x < g.map.w - 2; x++) {
    if (g.addObject({ id: 'pak_t', type: 'pakowalnia', x, y, w: 2, h: 2, blocking: true })) return 'pak_t';
  }
  throw new Error('brak miejsca na pakowalnię');
}

test('pakowalnia: takty o długości niedzielącej odstępu nie gubią czasu (3 prezenty w 3 odstępach)', () => {
  const s = scenario(2);
  pakowalnia(s.g);
  s.g.vars.heat = s.g.balance.heatMax;
  const iv = s.g.balance.packIntervalMs;
  s.run(iv * 3 + 10, 30);
  assert.equal(s.g.vars.pile, 3);
});

test('pakowalnia: po zdjęciu prezentu z pełnej kupki następny pojawia się po pełnym odstępie', () => {
  const s = scenario(2);
  const id = pakowalnia(s.g);
  s.g.vars.heat = s.g.balance.heatMax;
  const { packIntervalMs: iv, pileMax } = s.g.balance;
  s.run(iv * (pileMax + 3));
  assert.equal(s.g.vars.pile, pileMax);
  s.at(0, id);
  assert.equal(s.act(0), 'station');
  assert.equal(s.g.vars.pile, pileMax - 1);
  s.run(iv - 100);
  assert.equal(s.g.vars.pile, pileMax - 1, 'nie od razu');
  s.run(200);
  assert.equal(s.g.vars.pile, pileMax);
});
