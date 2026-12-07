// Mini-utrudnienia dnia (B5, docs/PROJEKT.md §7.2): zaspa, awaria pakowalni, zawał w kopalni, ślizgawica.
import test from 'node:test';
import assert from 'node:assert/strict';
import { scenario } from './helpers.ts';
import type { Game } from '../src/server/game/game.ts';
import type { GameEvents } from '../src/server/game/events.ts';
import { DIRS, type Dir } from '../src/shared/constants.ts';
import type { MapData } from '../src/shared/map.ts';
import { clearHazards, installHazards, startHazard } from '../src/server/game/hazards.ts';
import { t } from '../src/shared/teksty.ts';

const NET = { conns: 0, msgsIn: 0, msgsOut: 0, badMsgs: 0, tooFast: 0, tickMsMax: 0, uptimeS: 0 };
const tv = (g: Game) => g.hostState(NET);

/** Gra po starcie z podpiętymi utrudnieniami i zapisem hazard_start / hazard_end. */
function hazardGame(elves = 2, map?: MapData) {
  const s = map ? scenario(elves, map) : scenario(elves);
  installHazards(s.g);
  const starts: GameEvents['hazard_start'][] = [];
  const ends: string[] = [];
  s.g.bus.on('hazard_start', (e) => starts.push(e));
  s.g.bus.on('hazard_end', (e) => ends.push(e.hazard));
  return { ...s, starts, ends };
}

/** Wejdź w dzień numer n (enter fazy „dzien” zwiększa g.round). */
function goDay(g: Game, n: number): void {
  g.round = n - 1;
  g.go('dzien');
}

const tileOf = (g: Game, x: number, y: number): string => g.map.ground[y]?.[x] ?? '?';

test('utrudnienia: plan dnia 0/1/2/2, różne rodzaje, chwila 20–70 s', () => {
  const s = hazardGame();
  const [lo, hi] = s.g.balance.hazardWindowSec;
  for (let day = 1; day <= 4; day++) {
    goDay(s.g, day);
    const plan = s.g.vars.hazardPlan;
    assert.equal(plan.length, s.g.balance.hazardsByDay[day - 1], `dzień ${day}`);
    assert.equal(new Set(plan.map((h) => h.hazard)).size, plan.length, 'nigdy dwa tego samego rodzaju');
    for (const h of plan) assert.ok(h.atSec >= lo && h.atSec <= hi, `chwila ${h.atSec}`);
  }
});

test('utrudnienia: dzień 1 spokojny, w dniu 2 utrudnienie rusza w zaplanowanej sekundzie z komunikatem radia', () => {
  const s = hazardGame();
  goDay(s.g, 1);
  s.run(s.g.balance.daySec * 1000 - 1000);
  assert.equal(s.starts.length, 0, 'dzień 1 bez utrudnień');

  goDay(s.g, 2);
  const [h] = s.g.vars.hazardPlan;
  assert.ok(h);
  s.run((h.atSec - 2) * 1000);
  assert.equal(s.starts.length, 0, 'jeszcze nie teraz');
  s.run(3000);
  assert.equal(s.starts.length, 1);
  assert.equal(s.starts[0]?.hazard, h.hazard);
  assert.deepEqual(s.g.vars.hazardActive, [h.hazard]);
  assert.ok(tv(s.g).toasts.some((t) => t.text.startsWith('Radio:') && t.tone === 'warn'), 'komunikat na TV');
});

test('utrudnienia: awaria pakowalni – taśma stoi awariaSec, potem znów pracuje', () => {
  const s = hazardGame();
  goDay(s.g, 2);
  s.g.vars.hazardPlan = [];
  s.g.vars.heat = s.g.balance.heatMax;
  assert.ok(startHazard(s.g, 'awaria'));
  assert.equal(startHazard(s.g, 'awaria'), false, 'druga awaria naraz – nie');
  assert.equal(tv(s.g).overlays.find((o) => o.id === 'pakowalnia')?.badge, 'AWARIA');
  const pile = s.g.vars.pile;
  s.run(s.g.balance.awariaSec * 1000 - 1000);
  assert.equal(s.g.vars.pile, pile, 'w czasie awarii brak prezentów');
  assert.deepEqual(s.ends, []);
  s.run(2000);
  assert.deepEqual(s.ends, ['awaria']);
  assert.equal(s.g.vars.pakBrokenUntil, null);
  assert.notEqual(tv(s.g).overlays.find((o) => o.id === 'pakowalnia')?.badge, 'AWARIA');
  assert.ok(tv(s.g).toasts.some((t) => t.text.includes('pakowalnia znów pracuje')));
});

test('utrudnienia: zawał – kopalnia nieczynna zawalSec, potem czynna', () => {
  const s = hazardGame();
  goDay(s.g, 2);
  s.g.vars.hazardPlan = [];
  s.at(0, 'kopalnia');
  assert.ok(startHazard(s.g, 'zawal'));
  assert.equal(s.g.actionLabel(s.p(0)), t('stacje.kopalnia.przyciskZawal'));
  s.act(0);
  assert.equal(s.p(0).minigame, null, 'w zawale nie da się kopać');
  s.run(s.g.balance.zawalSec * 1000 + 1000);
  assert.deepEqual(s.ends, ['zawal']);
  assert.equal(s.g.vars.mineClosedUntil, null);
  assert.notEqual(s.g.actionLabel(s.p(0)), t('stacje.kopalnia.przyciskZawal'));
});

test('utrudnienia: zaspa – 1–2 pola drogi zablokowane, odkopane AKCJĄ ×3 kończą utrudnienie', () => {
  const s = hazardGame();
  goDay(s.g, 3);
  s.g.vars.hazardPlan = [];
  assert.ok(startHazard(s.g, 'zaspa'));
  const tiles = s.starts[0]?.tiles ?? [];
  const [min, max] = s.g.balance.zaspaTiles;
  assert.ok(tiles.length >= min && tiles.length <= max, `${tiles.length} pól`);
  for (const [x, y] of tiles) {
    assert.equal(tileOf(s.g, x, y), '=', 'zaspa na drodze');
    assert.equal(s.g.isFree(x, y), false, 'pole zablokowane');
    assert.equal(s.g.objectAt(x, y)?.type, 'zaspa');
  }
  const ids = s.g.objectsOfType('zaspa').map((o) => o.id);
  for (const id of ids) {
    s.at(0, id);
    for (let i = 0; i < s.g.balance.zaspaDigs; i++) s.act(0);
  }
  assert.equal(s.g.objectsOfType('zaspa').length, 0);
  for (const [x, y] of tiles) assert.ok(s.g.isFree(x, y) || s.g.elves().some((p) => p.x === x && p.y === y));
  assert.deepEqual(s.ends, ['zaspa'], 'jeden koniec po ostatniej zaspie');
  assert.ok(tv(s.g).toasts.some((t) => t.text.includes('droga odkopana')));
});

test('utrudnienia: zaspa nie odcina jedynej drogi, jeśli da się tego uniknąć', () => {
  // Jedyny korytarz drogi (x 3–6, y 1) do pakowalni + ślepa odnoga drogi (x 4, y 2–3).
  const map: MapData = {
    w: 10, h: 5,
    ground: ['##########', '#..====..#', '#..#=#####', '####=#####', '##########'],
    objects: [{ id: 'pakowalnia', type: 'pakowalnia', x: 8, y: 1, w: 1, h: 1, blocking: true }],
    spawns: [[1, 1], [1, 2]],
  };
  const s = hazardGame(2, map);
  goDay(s.g, 3);
  s.g.vars.hazardPlan = [];
  for (let i = 0; i < 10; i++) {
    assert.ok(startHazard(s.g, 'zaspa'));
    const tiles = s.starts.at(-1)?.tiles ?? [];
    for (const [x, y] of tiles) assert.equal(x, 4, `zaspa na odnodze, nie w korytarzu (${x},${y})`);
    assert.ok(tiles.every(([, y]) => y === 2 || y === 3));
    clearHazards(s.g, false);
  }
});

test('utrudnienia: ślizgawica – 3 przechodnie pola, wejście = poślizg o 2 pola w kierunku ruchu', () => {
  const s = hazardGame();
  goDay(s.g, 3);
  s.g.vars.hazardPlan = [];
  assert.ok(startHazard(s.g, 'slizgawica'));
  const tiles = s.g.vars.slizgawica;
  assert.equal(tiles.length, s.g.balance.slizgawicaTiles);
  for (const [x, y] of tiles) {
    assert.ok(s.g.isFree(x, y), 'ślizgawica jest przechodnia');
    const o = s.g.objectAt(x, y);
    assert.equal(o?.type, 'ground.slizgawica', 'TV rysuje kafel lodu');
    assert.equal(o?.blocking, false);
  }
  // Znajdź pole ślizgawicy, na które da się wejść i za którym są 2 wolne pola.
  const n = s.g.balance.slideTiles;
  let found: { from: [number, number]; dir: Dir; to: [number, number] } | null = null;
  for (const [x, y] of tiles) for (const dir of Object.keys(DIRS) as Dir[]) {
    const [dx, dy] = DIRS[dir];
    const from: [number, number] = [x - dx, y - dy];
    let ok = s.g.isFree(from[0], from[1], s.tokens[0]);
    for (let i = 1; i <= n; i++) ok &&= s.g.isFree(x + dx * i, y + dy * i, s.tokens[0]);
    if (ok && !found) found = { from, dir, to: [x + dx * n, y + dy * n] };
  }
  assert.ok(found, 'jest pole do testu poślizgu');
  const p = s.p(0);
  [p.x, p.y] = found.from;
  assert.equal(s.move(0, found.dir), 'moved');
  assert.deepEqual([p.x, p.y], found.to, 'elf pojechał 2 pola dalej');
  // Zwykły krok poza ślizgawicą – bez poślizgu.
  const before: [number, number] = [p.x, p.y];
  for (const dir of Object.keys(DIRS) as Dir[]) {
    const [dx, dy] = DIRS[dir];
    const nx = p.x + dx, ny = p.y + dy;
    if (!s.g.isFree(nx, ny, s.tokens[0]) || tiles.some(([tx, ty]) => tx === nx && ty === ny)) continue;
    assert.equal(s.move(0, dir), 'moved');
    assert.deepEqual([p.x, p.y], [before[0] + dx, before[1] + dy]);
    break;
  }
});

test('utrudnienia: koniec dnia sprząta wszystko; nowa partia zaczyna czysto', () => {
  const s = hazardGame();
  goDay(s.g, 4);
  s.g.vars.hazardPlan = [];
  for (const h of ['zaspa', 'awaria', 'zawal', 'slizgawica'] as const) assert.ok(startHazard(s.g, h));
  s.g.go('wieczor');
  assert.deepEqual([...s.ends].sort(), ['awaria', 'slizgawica', 'zaspa', 'zawal']);
  assert.deepEqual(s.g.vars.hazardActive, []);
  assert.deepEqual(s.g.vars.hazardPlan, []);
  assert.deepEqual(s.g.vars.slizgawica, []);
  assert.equal(s.g.vars.pakBrokenUntil, null);
  assert.equal(s.g.vars.mineClosedUntil, null);
  assert.equal(s.g.objectsOfType('zaspa').length, 0);
  assert.equal(s.g.objectsOfType('ground.slizgawica').length, 0);

  goDay(s.g, 4);
  assert.ok(startHazard(s.g, 'slizgawica'));
  s.g.toLobby();
  assert.deepEqual(s.g.vars.hazardActive, []);
  assert.equal(s.g.objectsOfType('ground.slizgawica').length, 0);
});

test('utrudnienia: ten sam seed = ten sam plan i te same pola', () => {
  const run = () => {
    const s = hazardGame();
    const plans: string[] = [];
    for (let day = 2; day <= 4; day++) { goDay(s.g, day); plans.push(JSON.stringify(s.g.vars.hazardPlan)); }
    s.g.vars.hazardPlan = [];
    startHazard(s.g, 'zaspa');
    startHazard(s.g, 'slizgawica');
    return { plans, tiles: s.starts.map((e) => e.tiles) };
  };
  assert.deepEqual(run(), run());
});
