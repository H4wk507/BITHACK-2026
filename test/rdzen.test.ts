// Testy rdzenia: format mapy wspólny dla serwera i ekranu gry.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MapDataSchema } from '../src/shared/map.ts';
import { Game } from '../src/server/game/game.ts';
import { MAP } from './helpers.ts';

test('R10: lód jeziora (_) jest przechodni, a odwilż robi z niego przerębel', () => {
  const ground = MAP.ground.map((row, y) => (y === 5 ? row.slice(0, 5) + '_' + row.slice(6) : row));
  const map = { ...MAP, ground };
  assert.ok(MapDataSchema.safeParse(map).success, 'znak _ w schemacie');
  const g = new Game({ map: MapDataSchema.parse(map), now: () => 0, seed: 1 });
  assert.equal(g.isFree(5, 5), true, 'po lodzie się chodzi');
  g.blockTile(5, 5, 'ground.przerebel');
  assert.equal(g.isFree(5, 5), false, 'przerębel blokuje');
});
