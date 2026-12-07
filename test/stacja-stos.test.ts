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

// --- kradzież ze stosu (decyzja docs/decisions/design/2026-12-07-kradziez-ze-stosu.md)

test('kradzież: z pustymi rękami AKCJA ×3 przy stosie zdejmuje prezent do rąk; telefon liczy 0/3 → 2/3; TV bez komunikatu', () => {
  const s = scenario(2);
  const id = placeStos(s.g);
  const stolen: GameEvents['gift_stolen'][] = [];
  s.g.bus.on('gift_stolen', (e: GameEvents['gift_stolen']) => stolen.push(e));
  s.g.vars.stack = 5;
  s.at(0, id);
  const toastsBefore = s.g.hostState(STATS).toasts.length;

  assert.equal(s.g.actionLabel(s.p(0)), 'UKRADNIJ 0/3');
  s.act(0); s.clock.t += 400;
  assert.equal(s.g.actionLabel(s.p(0)), 'UKRADNIJ 1/3');
  s.act(0); s.clock.t += 400;
  assert.equal(s.g.actionLabel(s.p(0)), 'UKRADNIJ 2/3');
  assert.equal(s.p(0).carry, null, 'dwa kliknięcia to jeszcze nie kradzież');
  assert.equal(s.g.vars.stack, 5);
  s.act(0);
  assert.equal(s.p(0).carry, 'gift', 'prezent w rękach złodzieja');
  assert.equal(s.g.vars.stack, 4, 'stos o jeden mniejszy');
  assert.deepEqual(stolen, [{ pid: s.p(0).id, stack: 4 }]);
  assert.equal(s.p(0).stats['giftsStolen'], 1);
  assert.equal(s.g.actionLabel(s.p(0)), 'NA STOS', 'z prezentem w rękach: zwykłe NA STOS');
  assert.equal(s.g.hostState(STATS).toasts.length, toastsBefore, 'kradzież widać tylko wzrokiem: bez komunikatu');
});

test('kradzież: za wolne klikanie liczy od nowa; pusty stos i węgiel w rękach = nic', () => {
  const s = scenario(2);
  const id = placeStos(s.g);
  s.g.vars.stack = 2;
  s.at(0, id);
  s.act(0); s.clock.t += 400;
  s.act(0); s.clock.t += s.g.balance.stealTapWindowMs + 100;
  assert.equal(s.g.actionLabel(s.p(0)), 'UKRADNIJ 0/3', 'przerwa zeruje licznik');
  s.act(0);
  assert.equal(s.p(0).carry, null);
  assert.equal(s.g.vars.stack, 2, 'po przerwie trzecie kliknięcie nie kradnie');

  s.g.vars.stack = 0;
  s.clock.t += 5000;
  assert.equal(s.g.actionLabel(s.p(0)), null, 'pusty stos: nie ma czego ukraść');
  for (let i = 0; i < 3; i++) s.act(0);
  assert.equal(s.p(0).carry, null);
  assert.equal(s.g.vars.stack, 0);

  s.g.vars.stack = 3;
  s.p(0).carry = 'coal';
  for (let i = 0; i < 3; i++) s.act(0);
  assert.equal(s.p(0).carry, 'coal', 'z węglem nie da się ukraść');
  assert.equal(s.g.vars.stack, 3);
});

test('ponad normę: stos doszedł do górnej kreski = znacznik na TV i zdarzenie raz na dzień (kradzież go nie cofa)', () => {
  const s = scenario(2);
  const id = placeStos(s.g);
  const reached: GameEvents['upper_reached'][] = [];
  s.g.bus.on('upper_reached', (e: GameEvents['upper_reached']) => reached.push(e));
  const upperMark = () => s.g.hostState(STATS).hud.meters[0]?.marks[1];
  assert.equal(upperMark()?.label, 'PONAD NORMĘ');
  assert.equal(upperMark()?.reached, false);
  s.g.vars.stack = s.g.vars.dayUpper - 1;
  s.at(0, id);
  s.p(0).carry = 'gift';
  s.act(0);
  assert.equal(upperMark()?.reached, true);
  assert.deepEqual(reached, [{ stack: s.g.vars.dayUpper, upper: s.g.vars.dayUpper }]);
  // Kradzież zbija stos poniżej kreski, ponowne dołożenie nie ogłasza drugi raz.
  for (let i = 0; i < 3; i++) s.act(0);
  assert.equal(s.g.vars.stack, s.g.vars.dayUpper - 1);
  s.act(0);
  assert.equal(reached.length, 1, 'raz na dzień');
  assert.equal(upperMark()?.reached, true);
});
