// Stacja „zaspa”: AKCJA ×balance.zaspaDigs (jeden albo kilku elfów razem), potem zaspa znika.
import test from 'node:test';
import assert from 'node:assert/strict';
import { scenario } from './helpers.ts';
import type { GameEvents } from '../src/server/game/events.ts';
import type { Game } from '../src/server/game/game.ts';

/** Postaw zaspę na wolnym polu, przy którym da się stanąć z kilku stron. */
function addZaspa(g: Game, id = 'zaspa_t1'): [number, number] {
  for (let y = 1; y < g.map.h - 1; y++) for (let x = 1; x < g.map.w - 1; x++) {
    if (!g.isFree(x, y) || g.objectAt(x, y)) continue;
    const around = [[0, 1], [1, 0], [0, -1], [-1, 0]].filter(([dx, dy]) => g.isFree(x + dx!, y + dy!) && !g.objectAt(x + dx!, y + dy!));
    if (around.length < 2) continue;
    if (g.addObject({ id, type: 'zaspa', x, y, w: 1, h: 1, blocking: true })) return [x, y];
  }
  throw new Error('brak miejsca na zaspę');
}

/** Podpis przycisku AKCJA na telefonie elfa i. */
const label = (s: ReturnType<typeof scenario>, i: number): string | null => s.g.actionLabel(s.p(i));
const STATS = { conns: 0, msgsIn: 0, msgsOut: 0, badMsgs: 0, tooFast: 0, tickMsMax: 0, uptimeS: 0 };
/** Pasek nad zaspą na ekranie TV. */
const bar = (s: ReturnType<typeof scenario>, id: string) => s.g.hostState(STATS).overlays.find((v) => v.id === id)?.bar;

test('zaspa: 3 AKCJE jednego elfa ją usuwają, pole znów jest przejezdne', () => {
  const s = scenario(2);
  const [x, y] = addZaspa(s.g);
  assert.equal(s.g.balance.zaspaDigs, 3);
  assert.equal(s.g.isFree(x, y), false, 'zaspa blokuje drogę');
  const cleared: GameEvents['zaspa_cleared'][] = [];
  s.g.bus.on('zaspa_cleared', (e: GameEvents['zaspa_cleared']) => cleared.push(e));
  s.at(0, 'zaspa_t1');
  assert.equal(s.act(0), 'station');
  assert.equal(s.act(0), 'station');
  assert.ok(s.g.objectById('zaspa_t1'), 'po 2 akcjach zaspa jeszcze stoi');
  assert.equal(s.act(0), 'station');
  assert.equal(s.g.objectById('zaspa_t1'), null, 'po 3 akcjach zaspy nie ma');
  assert.equal(s.g.isFree(x, y), true, 'pole przejezdne');
  assert.deepEqual(cleared, [{ id: 'zaspa_t1', by: [s.p(0).id] }]);
  assert.deepEqual(s.g.vars.zaspaDigs, {}, 'licznik posprzątany');
});

test('zaspa: dwóch elfów kopie razem – licznik jest wspólny dla zaspy', () => {
  const s = scenario(2);
  addZaspa(s.g);
  const cleared: GameEvents['zaspa_cleared'][] = [];
  s.g.bus.on('zaspa_cleared', (e: GameEvents['zaspa_cleared']) => cleared.push(e));
  s.at(0, 'zaspa_t1');
  s.at(1, 'zaspa_t1');
  s.act(0);
  s.act(1);
  assert.ok(s.g.objectById('zaspa_t1'));
  assert.equal(label(s, 0), 'ODKOP 3/3', 'drugi elf widzi postęp pierwszego');
  s.act(0);
  assert.equal(s.g.objectById('zaspa_t1'), null);
  assert.equal(cleared.length, 1);
  assert.deepEqual(new Set(cleared[0]?.by), new Set([s.p(0).id, s.p(1).id]));
});

test('zaspa: podpis AKCJI i pasek pokazują postęp odkopywania', () => {
  const s = scenario(2);
  addZaspa(s.g);
  s.at(0, 'zaspa_t1');
  assert.equal(label(s, 0), 'ODKOP 1/3');
  s.act(0);
  assert.equal(label(s, 0), 'ODKOP 2/3');
  assert.equal(bar(s, 'zaspa_t1')?.value, 1);
  assert.equal(bar(s, 'zaspa_t1')?.max, 3);
  s.act(0);
  assert.equal(label(s, 0), 'ODKOP 3/3');
  assert.equal(bar(s, 'zaspa_t1')?.value, 2);
});

test('zaspa: nowa partia nie pamięta starego postępu', () => {
  const s = scenario(2);
  addZaspa(s.g);
  s.at(0, 'zaspa_t1');
  s.act(0);
  s.act(0);
  s.g.toLobby();
  assert.equal(s.g.start(), null);
  addZaspa(s.g);
  s.at(0, 'zaspa_t1');
  assert.equal(label(s, 0), 'ODKOP 1/3');
  s.act(0);
  assert.ok(s.g.objectById('zaspa_t1'), 'jedna akcja w nowej partii nie wystarcza');
});

test('zaspa: usunięta przez kogoś innego i postawiona ponownie zaczyna od zera', () => {
  const s = scenario(2);
  addZaspa(s.g);
  s.at(0, 'zaspa_t1');
  s.act(0);
  s.act(0);
  assert.ok(s.g.removeObject('zaspa_t1'));
  addZaspa(s.g);
  s.at(0, 'zaspa_t1');
  assert.equal(label(s, 0), 'ODKOP 1/3');
  s.act(0);
  assert.ok(s.g.objectById('zaspa_t1'));
});
