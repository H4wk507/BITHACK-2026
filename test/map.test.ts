// Testy mapy: schemat i osiągalność.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MapDataSchema } from '../src/shared/map.ts';
import { checkReachability } from '../src/server/game/map.ts';
import { MAP } from './helpers.ts';

test('mapa z repo jest poprawna i osiągalna', () => {
  assert.ok(MapDataSchema.safeParse(MAP).success);
  assert.deepEqual(checkReachability(MAP), []);
});

test('schemat łapie złe mapy', () => {
  assert.ok(!MapDataSchema.safeParse({ ...MAP, ground: MAP.ground.slice(1) }).success, 'za mało wierszy');
  assert.ok(!MapDataSchema.safeParse({ ...MAP, objects: [...MAP.objects, { ...MAP.objects[0]! }] }).success, 'zdublowane id');
  assert.ok(!MapDataSchema.safeParse({ ...MAP, ground: MAP.ground.map((r, i) => (i === 0 ? 'X' + r.slice(1) : r)) }).success, 'zły znak');
});

test('osiągalność wykrywa zamkniętą stację', () => {
  const ground = MAP.ground.map((row, y) => [...row].map((c, x) => ((x <= 3 && y <= 3) && !(x <= 2 && y <= 2) ? '#' : c)).join(''));
  const problems = checkReachability({ ...MAP, ground });
  assert.ok(problems.some((p) => p.includes('skrzynka1')), problems.join('; '));
});
