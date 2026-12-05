// Stacja Dacza (S5): prezent chowa się tylko do WŁASNEJ daczy (PROJEKT.md §4).
import test from 'node:test';
import assert from 'node:assert/strict';
import { scenario } from './helpers.ts';
import type { GameEvents } from '../src/server/game/events.ts';

/** Gra po starcie z daczą dla każdego elfa (z mapy albo dodaną przy krawędzi mapy testowej). */
function withDachas(elves = 2) {
  const s = scenario(elves);
  for (let i = 0; i < elves; i++) {
    const slot = s.p(i).slot;
    assert.ok(slot !== null);
    // Mapa zapasowa ma już dacze (content/map.json, R5) – dokładamy tylko brakujące.
    if (s.g.objectById(`dacza${slot}`)?.type === 'dacza') continue;
    assert.ok(s.g.addObject({ id: `dacza${slot}`, type: 'dacza', x: 4 + i * 3, y: 0, w: 1, h: 1, blocking: true, slot }));
  }
  const stashed: GameEvents['gift_stashed'][] = [];
  const blocked: GameEvents['blocked'][] = [];
  s.g.bus.on('gift_stashed', (e: GameEvents['gift_stashed']) => stashed.push(e));
  s.g.bus.on('blocked', (e: GameEvents['blocked']) => blocked.push(e));
  const dacza = (i: number): string => `dacza${s.p(i).slot}`;
  return { ...s, stashed, blocked, dacza };
}

test('dacza: własna dacza chowa prezent do worka (+1 punkt, zdarzenie)', () => {
  const s = withDachas();
  s.at(0, s.dacza(0));
  s.p(0).carry = 'gift';
  assert.equal(s.act(0), 'station');
  assert.equal(s.p(0).carry, null, 'ręce puste');
  assert.equal(s.p(0).vars.sack, 1);
  assert.equal(s.p(0).vars.stashedToday, 1);
  assert.equal(s.p(0).score, 1);
  assert.deepEqual(s.stashed, [{ pid: s.p(0).id, sack: 1 }]);
  assert.deepEqual(s.blocked, []);

  s.p(0).carry = 'gift';
  s.act(0);
  assert.equal(s.p(0).vars.sack, 2);
  assert.equal(s.p(0).score, 2);
  assert.deepEqual(s.stashed.at(-1), { pid: s.p(0).id, sack: 2 });
});

test('dacza: cudza dacza nic nie przyjmuje', () => {
  const s = withDachas();
  s.at(0, s.dacza(1));
  s.p(0).carry = 'gift';
  s.act(0);
  assert.equal(s.p(0).carry, 'gift', 'prezent zostaje w rękach');
  assert.equal(s.p(0).vars.sack, 0);
  assert.equal(s.p(1).vars.sack, 0, 'właściciel też nic nie dostaje');
  assert.equal(s.p(0).score, 0);
  assert.deepEqual(s.stashed, []);
  assert.equal(s.blocked.length, 1);
  assert.equal(s.blocked[0]?.pid, s.p(0).id);
  assert.match(s.blocked[0]?.reason ?? '', /cudz/);
});

test('dacza: puste ręce albo węgiel – nic do schowania', () => {
  const s = withDachas();
  s.at(0, s.dacza(0));
  s.act(0);
  s.p(0).carry = 'coal';
  s.act(0);
  assert.equal(s.p(0).carry, 'coal');
  assert.equal(s.p(0).vars.sack, 0);
  assert.equal(s.p(0).score, 0);
  assert.deepEqual(s.stashed, []);
  assert.equal(s.blocked.length, 2);
});

test('dacza: podpis DO DACZY (PROJEKT §9) tylko przy własnej daczy z prezentem', () => {
  const s = withDachas();
  const label = () => s.g.actionLabel(s.p(0));
  s.at(0, s.dacza(0));
  assert.equal(label(), null, 'puste ręce');
  s.p(0).carry = 'gift';
  assert.equal(label(), 'DO DACZY');
  s.p(0).carry = 'coal';
  assert.equal(label(), null, 'węgiel');
  s.p(0).carry = 'gift';
  s.at(0, s.dacza(1));
  assert.equal(label(), null, 'cudza dacza');
});
