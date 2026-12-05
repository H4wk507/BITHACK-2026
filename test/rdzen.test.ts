// Testy rdzenia: format mapy wspólny dla serwera i ekranu gry, ruch i poślizg.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MapDataSchema } from '../src/shared/map.ts';
import { Game } from '../src/server/game/game.ts';
import { MAP, scenario } from './helpers.ts';

test('R10: lód jeziora (_) jest przechodni, a odwilż robi z niego przerębel', () => {
  const ground = MAP.ground.map((row, y) => (y === 5 ? row.slice(0, 5) + '_' + row.slice(6) : row));
  const map = { ...MAP, ground };
  assert.ok(MapDataSchema.safeParse(map).success, 'znak _ w schemacie');
  const g = new Game({ map: MapDataSchema.parse(map), now: () => 0, seed: 1 });
  assert.equal(g.isFree(5, 5), true, 'po lodzie się chodzi');
  g.blockTile(5, 5, 'ground.przerebel');
  assert.equal(g.isFree(5, 5), false, 'przerębel blokuje');
});

// --- R9: zdarzenie moved i poślizg (ślizgawica)

/** Gra po starcie; elf 0 stoi na polu, za którym w prawo jest 5 wolnych pól. */
function slideSetup() {
  const s = scenario(2);
  const e = s.p(0);
  s.p(1).x = -1; s.p(1).y = -1; // drugi elf z dala od pasa
  for (let y = 0; y < s.g.map.h; y++) for (let x = 0; x < s.g.map.w - 6; x++) {
    if ([0, 1, 2, 3, 4, 5].every((i) => s.g.isFree(x + i, y, e.token))) { e.x = x; e.y = y; return s; }
  }
  throw new Error('brak wolnego pasa na mapie testowej');
}

function movedLog(g: Game): { pid: string; x: number; y: number }[] {
  const log: { pid: string; x: number; y: number }[] = [];
  g.bus.on('moved', (d) => { log.push(d); });
  return log;
}

test('R9: każdy udany krok emituje moved z nową pozycją, odbicie – nie', () => {
  const s = slideSetup();
  const log = movedLog(s.g);
  const { x, y, id } = s.p(0);
  assert.equal(s.move(0, 'right'), 'moved');
  assert.equal(s.move(0, 'right'), 'moved');
  assert.deepEqual(log, [{ pid: id, x: x + 1, y }, { pid: id, x: x + 2, y }]);
  s.g.blockTile(x + 3, y, 'ground.przerebel');
  assert.equal(s.move(0, 'right'), 'bump');
  assert.equal(log.length, 2, 'odbicie od przeszkody to nie ruch');
});

test('R9: slide przesuwa elfa o 2 pola i emituje moved na każdym', () => {
  const s = slideSetup();
  const log = movedLog(s.g);
  const { x, y } = s.p(0);
  assert.equal(s.g.slide(s.p(0), 'right', 2), 2);
  assert.deepEqual([s.p(0).x, s.p(0).y], [x + 2, y]);
  assert.deepEqual(log.map((d) => [d.x, d.y]), [[x + 1, y], [x + 2, y]]);
});

test('R9: slide staje przed przeszkodą i przed innym elfem', () => {
  const s = slideSetup();
  const { x, y } = s.p(0);
  s.g.blockTile(x + 2, y, 'ground.przerebel');
  assert.equal(s.g.slide(s.p(0), 'right', 2), 1, 'stop przed przeszkodą');
  assert.equal(s.p(0).x, x + 1);
  s.g.unblockTile(x + 2, y);
  s.p(1).x = x + 3; s.p(1).y = y;
  assert.equal(s.g.slide(s.p(0), 'right', 5), 1, 'stop przed elfem');
  assert.equal(s.p(0).x, x + 2);
});

test('R9: slide nie działa w pauzie ani w fazie bez ruchu', () => {
  const s = slideSetup();
  const { x } = s.p(0);
  s.g.setPaused(true);
  assert.equal(s.g.slide(s.p(0), 'right', 2), 0, 'pauza');
  s.g.setPaused(false);
  s.phase('wieczor');
  assert.equal(s.g.currentPhase().allowMove, false);
  assert.equal(s.g.slide(s.p(0), 'right', 2), 0, 'faza bez ruchu');
  assert.equal(s.p(0).x, x);
});

test('R9: nasłuchiwacz moved wołający slide nie zapętla się', () => {
  const s = slideSetup();
  const { x } = s.p(0);
  let calls = 0;
  s.g.bus.on('moved', (d) => {
    calls++;
    if (calls > 50) throw new Error('rekurencja poślizgu');
    const p = s.g.byId(d.pid);
    if (p) s.g.slide(p, 'right', 1); // „ślizgawica” na każdym polu
  });
  assert.equal(s.move(0, 'right'), 'moved');
  assert.equal(s.p(0).x, x + 2, 'krok + jeden poślizg, bez poślizgu z poślizgu');
  assert.equal(calls, 2);
  assert.deepEqual(s.errors, []);
});
