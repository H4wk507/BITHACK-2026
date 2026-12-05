// Stacja „pakowalnia” (S3): dopóki jest ciepło i nie ma awarii, co packIntervalMs prezent na kupkę (maks. pileMax).
// AKCJA z pustymi rękami = podnieś prezent.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameEvents } from '../src/server/game/events.ts';
import type { Game } from '../src/server/game/game.ts';
import { scenario } from './helpers.ts';

const STATS = { conns: 0, msgsIn: 0, msgsOut: 0, badMsgs: 0, tooFast: 0, tickMsMax: 0, uptimeS: 0 };

/** Postaw pakowalnię (2×2) na pierwszym wolnym miejscu – mapa zapasowa dostanie ją dopiero w R5. */
function placePakowalnia(g: Game, id = 'pakowalnia1'): string {
  for (let y = 1; y < g.map.h - 2; y++) for (let x = 1; x < g.map.w - 2; x++) {
    if (g.addObject({ id, type: 'pakowalnia', x, y, w: 2, h: 2, blocking: true })) return id;
  }
  throw new Error('brak miejsca na pakowalnię');
}

const overlayOf = (g: Game, id: string) => g.hostState(STATS).overlays.find((o) => o.id === id);

test('pakowalnia: z ciepłem co packIntervalMs prezent na kupkę, jest zdarzenie', () => {
  const s = scenario(2);
  placePakowalnia(s.g);
  const spawned: GameEvents['gift_spawned'][] = [];
  s.g.bus.on('gift_spawned', (e: GameEvents['gift_spawned']) => spawned.push(e));
  s.g.vars.heat = 50;
  const iv = s.g.balance.packIntervalMs;
  s.run(iv - 100);
  assert.equal(s.g.vars.pile, 0, 'przed upływem odstępu nic');
  s.run(200);
  assert.equal(s.g.vars.pile, 1);
  s.run(iv);
  assert.equal(s.g.vars.pile, 2);
  assert.deepEqual(spawned, [{ pile: 1 }, { pile: 2 }]);
});

test('pakowalnia: bez ciepła stoi i jest ZAMARZNIĘTA', () => {
  const s = scenario(2);
  const id = placePakowalnia(s.g);
  s.g.vars.heat = 0;
  s.run(s.g.balance.packIntervalMs * 3);
  assert.equal(s.g.vars.pile, 0);
  assert.equal(overlayOf(s.g, id)?.badge, 'ZAMARZNIĘTA');
});

test('pakowalnia: w czasie awarii stoi i jest AWARIA, po awarii rusza', () => {
  const s = scenario(2);
  const id = placePakowalnia(s.g);
  s.g.vars.heat = 50;
  const iv = s.g.balance.packIntervalMs;
  s.g.vars.pakBrokenUntil = s.g.now() + iv * 2;
  s.run(iv * 2 - 100);
  assert.equal(s.g.vars.pile, 0);
  assert.equal(overlayOf(s.g, id)?.badge, 'AWARIA');
  s.run(iv + 200);
  assert.equal(s.g.vars.pile, 1, 'po awarii taśma pracuje dalej');
  assert.equal(overlayOf(s.g, id)?.badge, undefined);
});

test('pakowalnia: kupka nie rośnie ponad pileMax', () => {
  const s = scenario(2);
  placePakowalnia(s.g);
  s.g.vars.heat = 50;
  s.run(s.g.balance.packIntervalMs * (s.g.balance.pileMax + 3));
  assert.equal(s.g.vars.pile, s.g.balance.pileMax);
});

test('pakowalnia: dwie pakowalnie na mapie nie przyspieszają taśmy', () => {
  const s = scenario(2);
  placePakowalnia(s.g, 'pakowalnia1');
  placePakowalnia(s.g, 'pakowalnia2');
  s.g.vars.heat = 50;
  s.run(s.g.balance.packIntervalMs + 100);
  assert.equal(s.g.vars.pile, 1);
});

test('pakowalnia: szybsza taśma = prezent co upgradeTasmaIntervalMs', () => {
  const s = scenario(2);
  placePakowalnia(s.g);
  s.g.vars.heat = 50;
  s.g.vars.upgrades['tasma'] = 1;
  s.run(s.g.balance.upgradeTasmaIntervalMs * 2 + 100);
  assert.equal(s.g.vars.pile, 2);
});

test('pakowalnia: AKCJA z pustymi rękami podnosi prezent, kupka na ekranie maleje', () => {
  const s = scenario(2);
  const id = placePakowalnia(s.g);
  const picked: GameEvents['gift_picked'][] = [];
  s.g.bus.on('gift_picked', (e: GameEvents['gift_picked']) => picked.push(e));
  s.at(0, id);
  s.g.vars.pile = 2;
  assert.deepEqual(overlayOf(s.g, id)?.pile, { sprite: 'item.gift', count: 2 });
  assert.equal(s.g.actionLabel(s.p(0)), 'PODNIEŚ PREZENT');
  assert.equal(s.act(0), 'station');
  assert.equal(s.p(0).carry, 'gift');
  assert.equal(s.g.vars.pile, 1);
  assert.deepEqual(picked, [{ pid: s.p(0).id, pile: 1 }]);
  assert.deepEqual(overlayOf(s.g, id)?.pile, { sprite: 'item.gift', count: 1 });
});

test('pakowalnia: nie podniesiesz prezentu z pełnymi rękami ani z pustej kupki', () => {
  const s = scenario(2);
  const id = placePakowalnia(s.g);
  const blocked: string[] = [];
  s.g.bus.on('blocked', (e: GameEvents['blocked']) => blocked.push(e.reason));
  s.at(0, id);
  s.g.vars.heat = 0;
  assert.equal(s.g.actionLabel(s.p(0)), null, 'pusta kupka');
  s.act(0);
  assert.equal(s.p(0).carry, null);
  s.g.vars.pile = 3;
  s.p(0).carry = 'coal';
  assert.equal(s.g.actionLabel(s.p(0)), null, 'ręce zajęte');
  s.act(0);
  assert.equal(s.p(0).carry, 'coal');
  assert.equal(s.g.vars.pile, 3);
  assert.equal(blocked.length, 2);
});
