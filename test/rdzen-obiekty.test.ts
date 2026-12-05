// Rdzeń: obiekty dodawane i usuwane w trakcie gry (g.addObject / g.removeObject), np. zaspy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP, setup, standNextTo } from './helpers.ts';
import type { GameEvents } from '../src/server/game/events.ts';
import type { MapObject } from '../src/shared/map.ts';

/** Wolne pole bez obiektu (i bez elfa). */
function freeTile(g: ReturnType<typeof setup>['g']): [number, number] {
  for (let y = 0; y < g.map.h; y++) for (let x = 0; x < g.map.w; x++) if (g.isFree(x, y) && !g.objectAt(x, y)) return [x, y];
  throw new Error('brak wolnego pola');
}
const obj = (id: string, x: number, y: number, type = 'zaspa'): MapObject => ({ id, type, x, y, w: 1, h: 1, blocking: true });

test('obiekt: dodany blokuje pole, usunięty znika; zdarzenia trafiają na szynę', () => {
  const { g } = setup(2);
  const ev: string[] = [];
  g.bus.on('object_added', (e: GameEvents['object_added']) => ev.push(`+${e.id}`));
  g.bus.on('object_removed', (e: GameEvents['object_removed']) => ev.push(`-${e.id}`));
  const [x, y] = freeTile(g);
  assert.equal(g.addObject(obj('zaspa1', x, y)), true);
  assert.equal(g.isFree(x, y), false, 'zaspa blokuje');
  assert.equal(g.objectAt(x, y)?.id, 'zaspa1');
  assert.equal(g.objectsOfType('zaspa').length, 1);
  assert.equal(g.removeObject('zaspa1'), true);
  assert.equal(g.isFree(x, y), true, 'po usunięciu pole wolne');
  assert.equal(g.objectAt(x, y), null);
  assert.equal(g.removeObject('zaspa1'), false, 'drugi raz nie ma czego usuwać');
  assert.deepEqual(ev, ['+zaspa1', '-zaspa1']);
});

test('obiekt: odmowa przy zajętym id, wyjściu poza mapę i nakładaniu na inny obiekt', () => {
  const { g } = setup(2);
  const [x, y] = freeTile(g);
  const first = g.map.objects[0];
  assert.ok(first);
  assert.equal(g.addObject(obj(first.id, x, y)), false, 'zajęte id');
  assert.equal(g.addObject(obj('z', g.map.w, 0)), false, 'poza mapą');
  assert.equal(g.addObject({ ...obj('z', g.map.w - 1, 0), w: 2 }), false, 'wystaje poza mapę');
  assert.equal(g.addObject(obj('z', first.x, first.y)), false, 'na innym obiekcie');
  assert.equal(g.objectById('z'), null);
});

test('obiekt: dodana stacja działa z AKCJĄ, usunięcie przerywa minigierkę przy niej', () => {
  const { g, tokens, p } = setup(2);
  g.start();
  const [x, y] = freeTile(g);
  assert.ok(g.addObject(obj('skrzynkaX', x, y, 'skrzynka')));
  standNextTo(g, tokens[0]!, 'skrzynkaX');
  assert.equal(g.action(tokens[0]!), 'station');
  assert.equal(p(0).minigame?.stationId, 'skrzynkaX');
  assert.ok(g.removeObject('skrzynkaX'));
  assert.equal(p(0).minigame, null, 'minigierka przerwana');
});

test('obiekt: nowa partia i lobby przywracają mapę bez dodanych obiektów; mapa bazowa nietknięta', () => {
  const { g } = setup(2);
  const before = MAP.objects.length;
  g.start();
  const [x, y] = freeTile(g);
  assert.ok(g.addObject(obj('zaspa1', x, y)));
  assert.equal(MAP.objects.length, before, 'wspólna mapa zapasowa nie zmienia się');
  g.toLobby();
  assert.equal(g.objectById('zaspa1'), null, 'lobby czyści');
  assert.equal(g.isFree(x, y), true);
  assert.ok(g.addObject(obj('zaspa2', x, y)));
  assert.equal(g.start(), null);
  assert.equal(g.objectById('zaspa2'), null, 'start partii czyści');
});
