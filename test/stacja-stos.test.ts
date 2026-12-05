// Stacja „stos” (S4): prezent niesiony na stos = +1 do celu dnia, a stos na TV rośnie w 4 etapach.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameEvents } from '../src/server/game/events.ts';
import type { Game } from '../src/server/game/game.ts';
import { scenario } from './helpers.ts';

const STATS = { conns: 0, msgsIn: 0, msgsOut: 0, badMsgs: 0, tooFast: 0, tickMsMax: 0, uptimeS: 0 };

/** Postaw stos Mikołaja (2×2) na pierwszym wolnym miejscu – mapa zapasowa dostanie go dopiero w R5. */
function placeStos(g: Game): string {
  for (let y = 1; y < g.map.h - 2; y++) for (let x = 1; x < g.map.w - 2; x++) {
    if (g.addObject({ id: 'stos1', type: 'stos', x, y, w: 2, h: 2, blocking: true })) return 'stos1';
  }
  throw new Error('brak miejsca na stos');
}

/** Sprite stosu, który widzi ekran gry. */
const stosSprite = (g: Game, id: string): string | undefined => g.hostState(STATS).overlays.find((o) => o.id === id)?.sprite;

test('stos: prezent z rąk trafia na stos, stos rośnie, jest zdarzenie i statystyka', () => {
  const s = scenario(2);
  const id = placeStos(s.g);
  const stacked: GameEvents['gift_stacked'][] = [];
  s.g.bus.on('gift_stacked', (e: GameEvents['gift_stacked']) => stacked.push(e));
  s.at(0, id);
  s.at(1, id);

  s.p(0).carry = 'gift';
  assert.equal(s.g.actionLabel(s.p(0)), 'NA STOS');
  assert.equal(s.act(0), 'station');
  assert.equal(s.p(0).carry, null, 'prezent zostawiony na stosie');
  assert.equal(s.g.vars.stack, 1);

  s.p(1).carry = 'gift';
  s.act(1);
  assert.equal(s.g.vars.stack, 2);
  assert.deepEqual(stacked, [{ pid: s.p(0).id, stack: 1 }, { pid: s.p(1).id, stack: 2 }]);
  assert.equal(s.p(0).stats['giftsStacked'], 1);
  assert.equal(s.p(1).score, 0, 'stos to cel dnia, nie punkty dla siebie');
});

test('stos: bez prezentu AKCJA nic nie dokłada (puste ręce, węgiel)', () => {
  const s = scenario(2);
  const id = placeStos(s.g);
  const blocked: string[] = [];
  s.g.bus.on('blocked', (e: GameEvents['blocked']) => blocked.push(e.reason));
  s.at(0, id);

  assert.equal(s.g.actionLabel(s.p(0)), null, 'z pustymi rękami AKCJA nieaktywna');
  s.act(0);
  s.p(0).carry = 'coal';
  assert.equal(s.g.actionLabel(s.p(0)), null, 'z węglem AKCJA nieaktywna');
  s.act(0);
  assert.equal(s.p(0).carry, 'coal', 'węgiel zostaje w rękach');
  assert.equal(s.g.vars.stack, 0);
  assert.equal(blocked.length, 2);
});

test('stos: sprite na TV rośnie w 4 etapach razem ze stosem', () => {
  const s = scenario(2);
  const id = placeStos(s.g);
  s.at(0, id);
  const stackTo = (n: number): string | undefined => {
    while (s.g.vars.stack < n) { s.p(0).carry = 'gift'; s.act(0); }
    assert.equal(s.g.vars.stack, n);
    return stosSprite(s.g, id);
  };
  const [one, two, three] = s.g.balance.stackStageFrom;
  assert.equal(stackTo(0), 'stos_0', 'pusty stos');
  assert.equal(stackTo(one), 'stos_1');
  assert.equal(stackTo(two - 1), 'stos_1', 'przed progiem bez zmiany');
  assert.equal(stackTo(two), 'stos_2');
  assert.equal(stackTo(three - 1), 'stos_2', 'przed progiem bez zmiany');
  assert.equal(stackTo(three), 'stos_3');
  assert.equal(stackTo(three + 20), 'stos_3', 'ostatni etap to sufit');
});
