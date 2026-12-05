// Testy logiki gry bez sieci (udawany zegar). Uruchom: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Game, sanitizeNick } from '../server/game/game.js';
import { BALANCE } from '../server/game/balance.js';
import { simulate } from '../tools/sim.js';

const map = JSON.parse(fs.readFileSync(new URL('../content/map.json', import.meta.url), 'utf8'));

function setup(n = 2) {
  const clock = { t: 1_000_000 };
  const errors = [];
  const g = new Game({ map, now: () => clock.t, seed: 7, onError: (e, w) => errors.push(`${w}: ${e.message}`) });
  const tokens = [];
  const colors = ['red', 'blue', 'green', 'yellow'];
  for (let i = 0; i < n; i++) { tokens.push(`tokentest${i}`); g.setProfile(tokens[i], `G${i}`, colors[i]); }
  const advance = (ms) => { clock.t += ms; g.tick(); };
  return { g, clock, tokens, advance, errors, p: (i) => g.get(tokens[i]) };
}
// Ustawia gracza obok stacji, twarzą do niej.
function standAt(g, p, type, slot) {
  const o = map.objects.find((x) => x.type === type && (slot === undefined || x.slot === slot));
  for (const [dir, dx, dy, fx, fy] of [['down', 0, -1, 0, 0], ['up', 0, 1, 0, o.h - 1], ['right', -1, 0, 0, 0], ['left', 1, 0, o.w - 1, 0]]) {
    const x = o.x + fx + dx, y = o.y + fy + dy;
    if (g.isFree(x, y, p.token)) { p.x = x; p.y = y; p.facing = dir; return; }
  }
  throw new Error(`nie da się stanąć przy ${type}`);
}

test('lobby: start wymaga minimum graczy, dołączanie w trakcie jest zablokowane', () => {
  const { g } = setup(1);
  assert.match(g.start(), /co najmniej/);
  g.setProfile('tokentest9', 'B', 'blue');
  assert.equal(g.start(), null);
  assert.equal(g.phase.id, 'praca');
  assert.equal(g.setProfile('tokentestX', 'C', 'green').error.code, 'in_progress');
  assert.equal(g.eco.planTarget, BALANCE.planPerPlayer * 2);
});

test('kopalnia → węgiel, kotłownia → ciepło', () => {
  const { g, p } = setup();
  g.start();
  standAt(g, p(0), 'kopalnia');
  for (let i = 0; i < BALANCE.minePerCoal; i++) assert.equal(g.action(p(0).token), 'kopalnia');
  assert.equal(p(0).carry, 'coal');
  g.action(p(0).token); // ręce pełne: nic się nie dzieje
  assert.equal(p(0).mineProgress, 0);
  g.eco.heat = 10;
  standAt(g, p(0), 'kotlownia');
  g.action(p(0).token);
  assert.equal(p(0).carry, null);
  assert.equal(g.eco.heat, 10 + BALANCE.heatPerCoal);
});

test('ciepło spada w pracy, zamarznięta pakowalnia nie działa', () => {
  const { g, p, advance } = setup();
  g.start();
  const h0 = g.eco.heat;
  advance(1000);
  assert.ok(g.eco.heat < h0);
  g.eco.heat = 0;
  standAt(g, p(0), 'pakowalnia');
  g.action(p(0).token);
  assert.equal(p(0).carry, null);
  assert.equal(g.actionLabel(p(0)), 'ZAMARZNIĘTA');
});

test('pakowalnia: trafienie w pole daje prezent, pudło blokuje na chwilę', () => {
  const { g, p, clock } = setup();
  g.start();
  standAt(g, p(0), 'pakowalnia');
  clock.t = g.packEpoch + BALANCE.packPeriodMs * 0.25; // pozycja 0.5 = środek zielonego pola
  assert.ok(g.packInZone());
  g.action(p(0).token);
  assert.equal(p(0).carry, 'gift');
  p(0).carry = null;
  clock.t = g.packEpoch; // pozycja 0 = poza polem
  g.action(p(0).token);
  assert.equal(p(0).carry, null);
  assert.ok(p(0).packBlockedUntil > clock.t);
});

test('magazyn liczy plan, własna dacza worek, cudza dacza nic', () => {
  const { g, p } = setup();
  g.start();
  p(0).carry = 'gift';
  standAt(g, p(0), 'magazyn');
  g.action(p(0).token);
  assert.equal(g.eco.stored, 1);
  p(0).carry = 'gift';
  standAt(g, p(0), 'dacza', p(1).slot);
  g.action(p(0).token);
  assert.equal(p(0).carry, 'gift');
  standAt(g, p(0), 'dacza', p(0).slot);
  g.action(p(0).token);
  assert.equal(p(0).sack, 1);
  assert.equal(p(0).dayStats.stashed, 1);
});

test('inspekcja: złodziej wydany większością traci worek, trafni zyskują', () => {
  const { g, p } = setup(3);
  g.start();
  p(0).sack = 4; p(0).dayStats.stashed = 2;
  g.go('inspekcja');
  g.choose(p(1).token, p(0).id);
  g.choose(p(2).token, p(0).id);
  g.choose(p(0).token, 'none');
  g.go('wynik');
  assert.equal(g.lastResult.guilty, true);
  assert.equal(p(0).sack, 2);
  assert.equal(p(1).sack, BALANCE.rightVoteBonus);
  assert.equal(g.choose(p(1).token, 'x'), 'locked'); // w fazie wynik nie ma głosowania
});

test('inspekcja: niewinny oskarżony = kara dla głosujących, brak większości = nic', () => {
  const { g, p } = setup(3);
  g.start();
  p(1).sack = 3; p(2).sack = 3;
  g.go('inspekcja');
  g.choose(p(1).token, p(0).id); g.choose(p(2).token, p(0).id);
  g.go('wynik');
  assert.equal(g.lastResult.guilty, false);
  assert.equal(p(1).sack, 3 - BALANCE.wrongVotePenalty);
  g.go('inspekcja');
  g.choose(p(1).token, p(0).id);
  g.go('wynik');
  assert.equal(g.lastResult.accusedId, null);
});

test('pełna partia: fazy przechodzą do Wigilii, ankieta zbiera odpowiedzi', () => {
  const { g, p, advance, errors } = setup(2);
  g.start();
  let guard = 0;
  while (g.phase.id !== 'koniec' && guard++ < 10_000) advance(500);
  assert.equal(g.phase.id, 'koniec');
  assert.equal(g.day, BALANCE.days);
  for (const v of ['5', '4', '3']) assert.equal(g.choose(p(0).token, v), 'ok');
  assert.deepEqual(p(0).survey, { fun: 5, clear: 4, again: 3 });
  assert.equal(g.phoneScreen(p(0)).kind, 'card');
  assert.deepEqual(errors, []);
});

test('pauza zatrzymuje czas fazy', () => {
  const { g, advance } = setup(2);
  g.start();
  const before = g.phaseView().remainingMs;
  g.setPaused(true);
  advance(10_000);
  assert.equal(g.phaseView().remainingMs, before);
  g.setPaused(false);
  advance(1000);
  assert.ok(g.phaseView().remainingMs < before);
});

test('symulacja botów: partia kończy się bez błędów i jest powtarzalna', () => {
  const a = simulate(42);
  const b = simulate(42);
  assert.deepEqual(a.errors, []);
  assert.equal(a.stored, b.stored);
  assert.equal(a.ranking, b.ranking);
});

test('nick: czyszczenie i limit', () => {
  assert.equal(sanitizeNick('  <b>Wasia</b>\n '), 'bWasia/b');
  assert.equal(sanitizeNick('x'.repeat(40)).length, 12);
});
