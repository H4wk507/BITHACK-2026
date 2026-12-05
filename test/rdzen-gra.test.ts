// Kontrakt silnika gry (src/server/game/game.ts): zachowania, na których polegają fazy, stacje, hub i ekran gry.
// Każdy test tutaj łapie konkretny błąd, który wcześniej przechodził niezauważony (testy mutacyjne, test/README.md) –
// to siatka bezpieczeństwa na refaktor rdzenia. Testy nie zakładają konkretnej fazy: faza z AKCJĄ to ta, do której
// prowadzi start partii, a minigierka to kopalnia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PHASES } from '../src/server/game/phases/index.ts';
import { STATIONS } from '../src/server/game/stations/index.ts';
import type { GameEvents } from '../src/server/game/events.ts';
import type { Game } from '../src/server/game/game.ts';
import type { MapObject } from '../src/shared/map.ts';
import { MAP, scenario, setup } from './helpers.ts';

const STATS = { conns: 0, msgsIn: 0, msgsOut: 0, badMsgs: 0, tooFast: 0, tickMsMax: 0, uptimeS: 0 };
const tv = (g: Game) => g.hostState(STATS);

/** Id kopalni na mapie zapasowej (stacja z minigierką). */
function mineId(g: Game): string {
  const o = g.objectsOfType('kopalnia')[0];
  assert.ok(o, 'mapa zapasowa ma kopalnię');
  return o.id;
}

/** Wolne pole (bez obiektu i elfa), którego sąsiedzi w osi x też są wolni. */
function freeRow(g: Game): [number, number] {
  for (let y = 1; y < g.map.h - 1; y++) for (let x = 2; x < g.map.w - 2; x++) {
    if ([x - 1, x, x + 1].every((xx) => g.isFree(xx, y) && !g.objectAt(xx, y))) return [x, y];
  }
  throw new Error('brak wolnego miejsca');
}

const zaspa = (id: string, x: number, y: number): MapObject => ({ id, type: 'zaspa', x, y, w: 1, h: 1, blocking: true });

// ------------------------------------------------------------------ gracze

test('gra: wynik nigdy nie spada poniżej zera (kara, komenda admina), a zdarzenie niesie pełną zmianę', () => {
  const s = scenario(2);
  const ev: GameEvents['score'][] = [];
  s.g.bus.on('score', (e) => { ev.push(e); });
  s.p(0).score = 1;
  s.g.addScore(s.p(0), -5, 'kara');
  assert.equal(s.p(0).score, 0);
  assert.deepEqual(ev, [{ pid: s.p(0).id, delta: -5, reason: 'kara' }]);
});

test('gra: komplet elfów (mało startów na mapie) = „full”; Lud dołącza zawsze', () => {
  const { g } = setup(2, { ...MAP, spawns: MAP.spawns.slice(0, 2) });
  assert.equal(g.maxElves(), 2);
  const r = g.setProfile('tokentest9', 'X', 'purple', 'elf');
  assert.ok('error' in r && r.error.code === 'full');
  assert.ok(!('error' in g.setProfile('tokentest9', 'X', 'purple', 'lud')));
});

test('gra: elf → Lud znika z mapy i zwalnia kolor; Lud → elf w lobby staje na wolnym polu', () => {
  const { g, tokens, p } = setup(2);
  const color = p(0).color;
  assert.ok(!('error' in g.setProfile(tokens[0]!, 'G0', color, 'lud')));
  assert.equal(p(0).role, 'lud');
  assert.deepEqual([p(0).x, p(0).y, p(0).slot], [-1, -1, null]);
  assert.equal(tv(g).players.length, 1, 'TV nie rysuje Ludu');
  assert.ok(!g.takenColors().includes(color), 'kolor wolny');
  assert.ok(!('error' in g.setProfile(tokens[0]!, 'G0', color, 'elf')));
  assert.equal(p(0).role, 'elf');
  assert.ok(p(0).slot !== null);
  assert.ok(g.isFree(p(0).x, p(0).y, tokens[0]), 'na wolnym polu, nie w ścianie ani na innym elfie');
});

test('gra: rozłączeni są usuwani tylko w lobby i dopiero po czasie; boty nigdy', () => {
  const { g, tokens, clock, p } = setup(3);
  const ev: string[] = [];
  g.bus.on('disconnect', (e) => { ev.push(e.pid); });
  g.setConnected(tokens[0]!, false);
  assert.deepEqual(ev, [p(0).id]);
  p(2).isBot = true;
  p(2).connected = false;
  p(2).disconnectedAt = clock.t;
  clock.t += 1000;
  assert.deepEqual(g.dropStale(5000), [], 'za wcześnie');
  clock.t += 5000;
  assert.deepEqual(g.dropStale(5000).map((x) => x.token), [tokens[0]]);
  assert.equal(g.get(tokens[0]), null);
  assert.ok(g.get(tokens[2]), 'bot zostaje');
  // w trakcie partii nikogo nie wyrzucamy
  g.setProfile('tokentest7', 'G7', 'purple', 'elf');
  assert.equal(g.start(), null);
  g.setConnected(tokens[1]!, false);
  clock.t += 10_000_000;
  assert.deepEqual(g.dropStale(5000), []);
  g.setConnected(tokens[1]!, true);
  assert.equal(g.get(tokens[1])?.disconnectedAt, null, 'powrót zeruje czas rozłączenia');
});

// ------------------------------------------------------------------ ruch i AKCJA

test('gra: ruch obraca elfa także przy uderzeniu w przeszkodę; TV widzi uderzenie', () => {
  const s = scenario(2);
  const p = s.p(0);
  p.x = 0; p.y = 0; p.facing = 'down';
  assert.equal(s.move(0, 'up'), 'bump');
  assert.equal(p.facing, 'up');
  const view = tv(s.g).players.find((v) => v.id === p.id);
  assert.equal(view?.lastBumpAt, s.clock.t, 'TV animuje uderzenie');
  assert.equal(view?.facing, 'up');
  assert.equal(s.move(0, 'right'), 'moved');
  assert.equal(p.facing, 'right');
});

test('gra: AKCJA trafia w stację, w którą elf patrzy (gdy obok są dwie)', () => {
  const s = scenario(2);
  const [x, y] = freeRow(s.g);
  assert.ok(s.g.addObject(zaspa('zL', x - 1, y)) && s.g.addObject(zaspa('zP', x + 1, y)));
  const p = s.p(0);
  p.x = x; p.y = y;
  p.facing = 'right';
  assert.equal(s.act(0), 'station');
  assert.deepEqual(Object.keys(s.g.vars.zaspaDigs), ['zP']);
  p.facing = 'left';
  s.act(0);
  assert.deepEqual(Object.keys(s.g.vars.zaspaDigs).sort(), ['zL', 'zP']);
  assert.equal(s.g.vars.zaspaDigs['zP']?.length, 1);
});

test('gra: teleport (admin) tylko na wolne pole', () => {
  const s = scenario(2);
  const p = s.p(0);
  const [x0, y0] = [p.x, p.y];
  assert.equal(s.g.teleport(p.id, s.p(1).x, s.p(1).y), false, 'na innego elfa');
  const wall = MAP.ground.flatMap((row, y) => [...row].map((ch, x) => [ch, x, y] as const)).find(([ch]) => ch === '#' || ch === '~');
  if (wall) assert.equal(s.g.teleport(p.id, wall[1], wall[2]), false, 'w skałę / wodę');
  assert.equal(s.g.teleport(p.id, -1, 0), false, 'poza mapę');
  assert.deepEqual([p.x, p.y], [x0, y0], 'pozycja bez zmian');
  const [fx, fy] = freeRow(s.g);
  assert.equal(s.g.teleport(p.id, fx, fy), true);
  assert.deepEqual([p.x, p.y], [fx, fy]);
});

// ------------------------------------------------------------------ minigierki

test('gra: prędkość gry – minimalny czas minigierki liczony w czasie gry', () => {
  const s = scenario(2);
  s.g.setSpeed(2);
  const id = mineId(s.g);
  const min = s.g.balance.minigameMinMs;
  s.at(0, id);
  s.act(0);
  s.clock.t += min / 2 - 100;
  assert.equal(s.g.minigameDone(s.tokens[0]!, s.p(0).minigame!.attempt), 'rejected', 'za szybko także w czasie gry');
  s.act(0);
  s.clock.t += min / 2 + 10;
  assert.equal(s.g.minigameDone(s.tokens[0]!, s.p(0).minigame!.attempt), 'ok', 'przy ×2 wystarczy połowa czasu realnego');
});

test('gra: TV widzi, co elf niesie i kto gra w minigierkę (bez punktów)', () => {
  const s = scenario(2);
  const view = () => tv(s.g).players.find((v) => v.id === s.p(0).id);
  s.at(0, mineId(s.g));
  assert.equal(view()?.carrySprite, null);
  assert.equal(view()?.badge, null);
  s.act(0);
  assert.ok(view()?.badge, 'plakietka minigierki nad elfem');
  assert.equal(s.finishMinigame(0), 'ok');
  assert.equal(view()?.badge, null);
  assert.equal(view()?.carrySprite, 'item.coal');
  s.p(0).carry = 'gift';
  assert.equal(view()?.carrySprite, 'item.gift');
});

// ------------------------------------------------------------------ silnik faz i czas

test('gra: zmiana fazy – exit() starej, przerwane minigierki, enter() nowej, zdarzenie phase z czasem', () => {
  const s = scenario(2);
  const from = s.g.phase.id;
  const order: string[] = [];
  const old = PHASES[from];
  const target = PHASES.werdykt;
  const savedExit = old.exit;
  const savedEnter = target.enter;
  old.exit = (g) => { order.push('exit'); savedExit?.call(old, g); };
  target.enter = (g) => { order.push('enter'); savedEnter?.call(target, g); };
  try {
    s.g.bus.on('minigame_cancel', () => { order.push('cancel'); });
    const phases: GameEvents['phase'][] = [];
    s.g.bus.on('phase', (e) => { order.push('phase'); phases.push(e); });
    s.at(0, mineId(s.g));
    s.act(0);
    s.g.setSpeed(2);
    s.g.go('werdykt');
    assert.deepEqual(order, ['exit', 'cancel', 'enter', 'phase']);
    assert.equal(s.p(0).minigame, null);
    assert.deepEqual(phases, [{ id: 'werdykt', round: s.g.round, durationMs: (s.g.balance.verdictSec * 1000) / 2 }]);
  } finally {
    old.exit = savedExit;
    target.enter = savedEnter;
  }
});

test('gra: faza kończy się dokładnie po swoim czasie i przechodzi do next()', () => {
  const s = scenario(2);
  const startedAt = s.g.phase.startedAt;
  const dur = s.g.phaseView().remainingMs;
  assert.ok(dur !== null && dur > 0);
  s.run(dur - 50);
  assert.equal(s.g.phase.startedAt, startedAt, 'jeszcze ta sama faza');
  s.run(50);
  assert.notEqual(s.g.phase.startedAt, startedAt, 'nowa faza');
});

test('gra: pauza – po wznowieniu faza ma tyle czasu, ile miała przed pauzą', () => {
  const s = scenario(2);
  s.run(5000);
  const left = s.g.phaseView().remainingMs;
  s.g.setPaused(true);
  s.clock.t += 20_000;
  s.g.tick();
  assert.equal(s.g.phaseView().remainingMs, left, 'w pauzie czas stoi');
  s.g.setPaused(false);
  assert.equal(s.g.phaseView().remainingMs, left, 'po wznowieniu tyle samo');
});

test('gra: faza rozpoczęta w pauzie (skip) dostaje po wznowieniu pełny czas', () => {
  const s = scenario(2);
  s.g.setPaused(true);
  s.clock.t += 30_000;
  s.g.skip();
  const full = s.g.phaseView().remainingMs;
  assert.equal(full, PHASES[s.g.phase.id].durationMs(s.g), 'pełny czas nowej fazy');
  s.clock.t += 60_000;
  s.g.setPaused(false);
  assert.equal(s.g.phaseView().remainingMs, full);
});

test('gra: pauza blokuje wybór na telefonie (głos, ankieta)', () => {
  const s = scenario(2);
  s.phase('wigilia');
  s.g.setPaused(true);
  assert.equal(s.g.choose(s.tokens[0]!, '5'), 'locked');
  assert.deepEqual(s.p(0).vars.survey, {});
  s.g.setPaused(false);
  assert.equal(s.g.choose(s.tokens[0]!, '5'), 'ok');
});

test('gra: stacje „tykają” tylko w fazach z AKCJĄ, z czasem gry (× prędkość)', () => {
  const s = scenario(2);
  const def = STATIONS.stos;
  const saved = def.tick;
  let total = 0;
  def.tick = (g, o, dt) => { total += dt; saved?.call(def, g, o, dt); };
  try {
    const stosy = s.g.objectsOfType('stos').length;
    assert.ok(stosy > 0);
    assert.ok(s.g.currentPhase().allowAction, 'po starcie faza z AKCJĄ');
    s.run(1000);
    assert.equal(total, 1000 * stosy);
    s.g.setSpeed(2);
    s.run(500);
    assert.equal(total, 2000 * stosy, '×2: pół sekundy realnej = sekunda gry');
    s.g.setSpeed(1);
    s.g.go('werdykt');
    s.run(1000);
    assert.equal(total, 2000 * stosy, 'w fazie bez AKCJI stacje stoją (np. ciepło nie spada)');
  } finally {
    if (saved) def.tick = saved; else delete def.tick;
  }
});

test('gra: dziennik meczu – pozycje elfów co positionsEveryMs, bezczynność w statystykach', () => {
  const s = scenario(2);
  let n = 0;
  s.g.bus.on('positions', (e) => { n++; assert.equal(e.p.length, 2); });
  const every = s.g.balance.positionsEveryMs;
  s.run(every * 5);
  assert.ok(n >= 4 && n <= 5, `${n} zapisów pozycji w ${every * 5} ms`);
  s.run(every * 5);
  const idle = s.p(0).stats['idleMs'] ?? 0;
  const expected = every * 10 - s.g.balance.idleAfterMs;
  assert.ok(expected > 0, 'test ma sens: elf stał dłużej niż idleAfterMs');
  assert.ok(Math.abs(idle - expected) <= 100, `bezczynność ${idle} ms, oczekiwane ok. ${expected}`);
});

// ------------------------------------------------------------------ nowa partia

test('gra: nowa partia zaczyna od zera – worek, głos, ankieta, ręce, punkty', () => {
  const s = scenario(2);
  s.g.toLobby();
  for (const i of [0, 1]) {
    const p = s.p(i);
    p.vars.sack = 5; p.vars.coalMined = 3; p.vars.vote = s.p(1 - i).id; p.vars.survey = { fun: 5 };
    p.carry = 'gift'; p.score = 7; p.stats = { coalMined: 3 };
  }
  assert.equal(s.g.start(), null);
  for (const i of [0, 1]) {
    const p = s.p(i);
    assert.deepEqual([p.vars.sack, p.vars.coalMined, p.vars.vote, p.vars.survey], [0, 0, null, {}], `elf ${i}: zmienne`);
    assert.equal(p.carry, null, `elf ${i}: puste ręce`);
    assert.equal(p.score, 0);
    assert.deepEqual(p.stats, {});
  }
});

test('gra: reset (admin) usuwa wszystkich graczy i wraca do lobby', () => {
  const s = scenario(2);
  const ev: string[] = [];
  s.g.bus.on('reset', () => { ev.push('reset'); });
  s.g.reset();
  assert.equal(s.g.phase.id, 'lobby');
  assert.equal(s.g.players.size, 0);
  assert.equal(s.g.round, 0);
  assert.deepEqual(ev, ['reset']);
});

test('gra: komunikaty na TV – najwyżej 4 ostatnie, znikają po 6 s, nowa partia je czyści', () => {
  const { g, clock } = setup(2);
  for (let i = 1; i <= 6; i++) g.toast(`k${i}`);
  assert.deepEqual(tv(g).toasts.map((t) => t.text), ['k3', 'k4', 'k5', 'k6']);
  clock.t += 6001;
  assert.deepEqual(tv(g).toasts, []);
  g.toast('stary');
  assert.equal(g.start(), null);
  assert.ok(!tv(g).toasts.some((t) => t.text === 'stary'), 'start partii czyści stare komunikaty');
});
