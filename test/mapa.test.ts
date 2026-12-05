// Testy obszaru mapa: mapa zapasowa NORMY (content/map.json, docs/PLAN-PRACY.md R5).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { checkReachability, loadMapFile } from '../src/server/game/map.ts';
import { ROOT } from './helpers.ts';

const map = loadMapFile(path.join(ROOT, 'content/map.json'));

test('R5: mapa zapasowa 14×14 wczytuje się i z każdego startu dojdziesz do każdej stacji', () => {
  assert.equal(map.w, 14);
  assert.equal(map.h, 14);
  assert.deepEqual(checkReachability(map), []);
});

test('R5: każda stacja NORMY stoi na mapie dokładnie raz, stos 2×2', () => {
  for (const type of ['kopalnia', 'kotlownia', 'pakowalnia', 'stos']) {
    assert.equal(map.objects.filter((o) => o.type === type).length, 1, `stacja ${type}`);
  }
  const stos = map.objects.find((o) => o.type === 'stos');
  assert.equal(stos?.w, 2);
  assert.equal(stos?.h, 2);
  assert.ok(map.objects.some((o) => o.type === 'tree'), 'są drzewa');
});

test('R5: 4 dacze ze slotami 0–3, każda w innym rogu mapy', () => {
  const dachas = map.objects.filter((o) => o.type === 'dacza');
  assert.deepEqual(dachas.map((d) => d.slot).sort(), [0, 1, 2, 3]);
  const corners = new Set(dachas.map((d) => `${d.x < map.w / 2 ? 'L' : 'P'}${d.y < map.h / 2 ? 'G' : 'D'}`));
  assert.equal(corners.size, 4, 'po jednej daczy w każdym rogu');
  for (const d of dachas) {
    const nearX = d.x <= 1 || d.x >= map.w - 2;
    const nearY = d.y <= 1 || d.y >= map.h - 2;
    assert.ok(nearX && nearY, `dacza ${d.id} (${d.x},${d.y}) przy rogu`);
  }
});
