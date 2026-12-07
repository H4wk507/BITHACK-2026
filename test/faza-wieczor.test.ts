// Faza wieczór: ocena dnia (plan / górna kreska / porażka) i głosowanie „Kogo wydajesz?”.
import test from 'node:test';
import assert from 'node:assert/strict';
import { scenario } from './helpers.ts';

type S = ReturnType<typeof scenario>;

/** Scenariusz po dniu `day` ze stosem `stack` i celem plan/górna kreska. */
function evening(opts: { elves?: number; day?: number; stack: number; plan?: number; upper?: number }): S {
  const s = scenario(opts.elves ?? 3);
  s.g.round = opts.day ?? 1;
  s.g.vars.stack = opts.stack;
  s.g.vars.dayPlan = opts.plan ?? 6;
  s.g.vars.dayUpper = opts.upper ?? 8;
  s.phase('wieczor');
  return s;
}

const choose = (s: S, i: number, id: string) => s.g.choose(s.tokens[i]!, id);
const screen = (s: S, i: number) => s.g.phoneScreen(s.p(i)).body;

test('wieczór: stos poniżej planu = porażka, bez głosowania, potem Wigilia', () => {
  const s = evening({ stack: 5 });
  assert.equal(s.g.vars.dayResult, 'fail');
  assert.equal(s.g.currentPhase().next(s.g), 'wigilia');
  assert.equal(screen(s, 0).kind, 'card');
  assert.equal(choose(s, 0, 'nikogo'), 'locked');
  assert.match(s.g.currentPhase().panel?.(s.g)?.lines.join(' ') ?? '', /NORMA NIEWYKONANA/);
  s.run(s.g.balance.eveningFailSec * 1000 + 100);
  assert.equal(s.g.phase.id, 'wigilia');
  assert.equal(s.g.vars.dayResult, 'fail', 'Wigilia widzi porażkę');
});

test('wieczór: plan wykonany = werdykt, bez ulepszenia', () => {
  const s = evening({ stack: 7 });
  assert.equal(s.g.vars.dayResult, 'plan');
  assert.deepEqual(s.g.vars.upgrades, {});
  assert.equal(s.g.currentPhase().next(s.g), 'werdykt');
  s.run(s.g.balance.eveningSec * 1000 + 100);
  assert.equal(s.g.phase.id, 'werdykt');
});

test('wieczór: górna kreska odblokowuje ulepszenia po kolei z kolejki', () => {
  const s = evening({ stack: 8 });
  assert.equal(s.g.vars.dayResult, 'upper');
  assert.deepEqual(Object.keys(s.g.vars.upgrades), ['piec']);
  assert.equal(s.g.vars.eveningUpgrade, 'piec');
  assert.match(s.g.currentPhase().panel?.(s.g)?.lines.join(' ') ?? '', /lepszy piec/);
  s.g.round = 2;
  s.g.vars.stack = 12; s.g.vars.dayPlan = 9; s.g.vars.dayUpper = 12;
  s.phase('wieczor');
  assert.deepEqual(Object.keys(s.g.vars.upgrades), ['piec', 'tasma']);
  assert.deepEqual(s.g.vars.upgradeQueue, ['kilof']);
});

test('wieczór: ostatni dzień do górnej kreski = Premia (dayResult upper), bez ulepszenia', () => {
  const s = evening({ day: 4, stack: 18, plan: 15, upper: 18 });
  assert.equal(s.g.vars.dayResult, 'upper');
  assert.deepEqual(s.g.vars.upgrades, {});
  assert.equal(s.g.vars.eveningUpgrade, null);
  assert.match(s.g.currentPhase().panel?.(s.g)?.lines.join(' ') ?? '', /Premia/);
});

test('wieczór: głosy zapisane, zmiana zdania, licznik na TV, koniec przed czasem', () => {
  const s = evening({ stack: 7 });
  const sc = screen(s, 0);
  assert.equal(sc.kind, 'choice');
  if (sc.kind !== 'choice') return;
  assert.deepEqual(sc.options.map((o) => o.id), [s.p(1).id, s.p(2).id, 'nikogo'], 'inni elfowie + NIKOGO, bez siebie');
  assert.equal(choose(s, 0, s.p(0).id), 'invalid', 'nie można wydać siebie');
  assert.equal(choose(s, 0, s.p(1).id), 'ok');
  assert.equal(choose(s, 0, s.p(2).id), 'ok', 'zmiana zdania');
  assert.equal(s.p(0).vars.vote, s.p(2).id);
  const sel = screen(s, 0);
  assert.equal(sel.kind === 'choice' ? sel.selected : undefined, s.p(2).id);
  assert.equal(s.g.currentPhase().panel?.(s.g)?.footer, 'Głosy: 1/3');
  assert.equal(choose(s, 1, s.p(0).id), 'ok');
  assert.equal(s.g.phase.id, 'wieczor');
  assert.equal(choose(s, 2, s.p(0).id), 'ok');
  assert.equal(s.g.phase.id, 'werdykt', 'wszyscy zagłosowali = koniec wieczoru');
  assert.equal(s.p(1).vars.vote, s.p(0).id);
});

test('wieczór: NIKOGO = vote null, ale głos się liczy', () => {
  const s = evening({ elves: 2, stack: 7 });
  assert.equal(choose(s, 0, 'nikogo'), 'ok');
  assert.equal(s.p(0).vars.vote, null);
  const sc = screen(s, 0);
  assert.equal(sc.kind === 'choice' ? sc.selected : undefined, 'nikogo');
  assert.equal(s.g.currentPhase().panel?.(s.g)?.footer, 'Głosy: 1/2');
});

test('wieczór: rozłączony elf nie blokuje końca przed czasem', () => {
  const s = evening({ stack: 7 });
  s.g.setConnected(s.tokens[2]!, false);
  assert.equal(s.g.currentPhase().panel?.(s.g)?.footer, 'Głosy: 0/2');
  assert.equal(choose(s, 0, s.p(1).id), 'ok');
  assert.equal(choose(s, 1, 'nikogo'), 'ok');
  assert.equal(s.g.phase.id, 'werdykt');
});

test('wieczór: rozłączenie ostatniego niegłosującego kończy wieczór w następnym takcie', () => {
  const s = evening({ stack: 7 });
  choose(s, 0, 'nikogo');
  choose(s, 1, 'nikogo');
  assert.equal(s.g.phase.id, 'wieczor');
  s.g.setConnected(s.tokens[2]!, false);
  s.run(50);
  assert.equal(s.g.phase.id, 'werdykt');
});

test('wieczór: głosy z poprzedniego wieczoru są kasowane, stashedToday zostaje', () => {
  const s = evening({ stack: 7 });
  s.p(0).vars.stashedToday = 2;
  choose(s, 0, s.p(1).id);
  s.phase('wieczor');
  assert.equal(s.p(0).vars.voted, false);
  assert.equal(s.p(0).vars.vote, null);
  assert.equal(s.p(0).vars.stashedToday, 2);
});
