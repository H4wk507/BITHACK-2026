// Faza Wigilia (docs/PROJEKT.md §5.4): Złoty Kilof, Premia Mikołaja, ranking z ujawnieniem worków,
// wariant „Lista niegrzecznych”, match_end, ankieta na telefonach.
import test from 'node:test';
import assert from 'node:assert/strict';
import { scenario } from './helpers.ts';
import { t } from '../src/shared/teksty.ts';
import type { GameEvents } from '../src/server/game/events.ts';

/** Gra po ostatnim dniu: elfowie z danym workiem (punkty) i wykopanym węglem, wynik ostatniego dnia. */
function wigilia(elves: { sack: number; coal: number }[], dayResult: 'plan' | 'upper' | 'fail') {
  const s = scenario(elves.length);
  const ends: GameEvents['match_end'][] = [];
  const surveys: GameEvents['survey'][] = [];
  s.g.bus.on('match_end', (e) => { ends.push(e); });
  s.g.bus.on('survey', (e) => { surveys.push(e); });
  elves.forEach((e, i) => { s.p(i).vars.sack = e.sack; s.p(i).score = e.sack; s.p(i).vars.coalMined = e.coal; });
  s.g.round = s.g.balance.days;
  s.g.vars.dayResult = dayResult;
  s.phase('wigilia');
  return { ...s, ends, surveys };
}

const { przodownikPoints: PRZ, premiaPoints: PREM } = scenario(2).g.balance;

test('wigilia: Złoty Kilof +5 dla elfa z największą ilością węgla', () => {
  const s = wigilia([{ sack: 3, coal: 4 }, { sack: 5, coal: 2 }], 'plan');
  assert.equal(s.p(0).score, 3 + PRZ);
  assert.equal(s.p(1).score, 5);
});

test('wigilia: remis Złotego Kilofa – punkty dla wszystkich z remisu', () => {
  const s = wigilia([{ sack: 1, coal: 3 }, { sack: 2, coal: 3 }, { sack: 0, coal: 1 }], 'plan');
  assert.equal(s.p(0).score, 1 + PRZ);
  assert.equal(s.p(1).score, 2 + PRZ);
  assert.equal(s.p(2).score, 0);
});

test('wigilia: nikt nic nie wykopał – brak Złotego Kilofa', () => {
  const s = wigilia([{ sack: 1, coal: 0 }, { sack: 2, coal: 0 }], 'plan');
  assert.equal(s.p(0).score, 1);
  assert.equal(s.p(1).score, 2);
});

test('wigilia: Premia +2 dla każdego elfa, gdy ostatni dzień do górnej kreski', () => {
  const on = wigilia([{ sack: 1, coal: 0 }, { sack: 2, coal: 0 }], 'upper');
  assert.deepEqual([on.p(0).score, on.p(1).score], [1 + PREM, 2 + PREM]);
  const off = wigilia([{ sack: 1, coal: 0 }, { sack: 2, coal: 0 }], 'plan');
  assert.deepEqual([off.p(0).score, off.p(1).score], [1, 2]);
});

test('wigilia: tabela na TV – prezenty, Złoty Kilof, Premia, razem; posortowana', () => {
  const s = wigilia([{ sack: 1, coal: 5 }, { sack: 9, coal: 0 }], 'upper');
  const panel = s.g.currentPhase().panel?.(s.g);
  assert.ok(panel);
  assert.ok(panel.lines.some((l) => /prezenty · Złoty Kilof · Premia.*razem/.test(l)));
  assert.ok(!panel.lines.some((l) => /ujawnion/i.test(l)), 'bez napisu o ujawnieniu');
  assert.equal(panel.rows.length, 2);
  assert.match(panel.rows[0]!.label, /1\. G1/);
  assert.equal(panel.rows[0]!.value, `9 · – · +${PREM} · ${9 + PREM} pkt`);
  assert.equal(panel.rows[1]!.value, `1 · +${PRZ} · +${PREM} · ${1 + PRZ + PREM} pkt`);
  assert.match(panel.footer, /Enter - nowa partia/);
  assert.doesNotMatch(panel.footer, /\bS\b/, 'nowa partia tylko Enterem, bez klawisza S');
});

test('wigilia: ranking w match_end posortowany, zdarzenie raz, S = lobby', () => {
  const s = wigilia([{ sack: 1, coal: 0 }, { sack: 4, coal: 0 }, { sack: 2, coal: 0 }], 'plan');
  s.run(60_000);
  assert.equal(s.g.phase.id, 'wigilia', 'bez limitu czasu');
  for (const v of ['5', '4', '3']) assert.equal(s.g.choose(s.tokens[0]!, v), 'ok');
  assert.equal(s.ends.length, 1);
  const end = s.ends[0]!;
  assert.equal(end.result, 'wigilia');
  assert.deepEqual(end.ranking.map((r) => r.nick), ['G1', 'G2', 'G0']);
  assert.deepEqual(end.ranking.map((r) => r.score), [4, 2, 1]);
  s.g.skip();
  assert.equal(s.g.phase.id, 'lobby');
  assert.equal(s.ends.length, 1);
});

test('wigilia: porażka = Lista niegrzecznych, bez bonusów, worki ujawnione', () => {
  const s = wigilia([{ sack: 3, coal: 7 }, { sack: 1, coal: 2 }], 'fail');
  assert.deepEqual([s.p(0).score, s.p(1).score], [3, 1], 'bez Złotego Kilofa i Premii');
  assert.equal(s.ends.length, 1);
  assert.equal(s.ends[0]!.result, 'lista niegrzecznych');
  const panel = s.g.currentPhase().panel?.(s.g);
  assert.ok(panel);
  assert.equal(panel.title, t('fazy.wigilia.panel.porazkaTytul'), 'tytuł porażki z tekstów (NORMA NIEWYKONANA)');
  assert.deepEqual(panel.rows.map((r) => [r.label, r.value]), [['G0', '3 prezenty'], ['G1', '1 prezent']]);
  for (const v of ['3', '3', '3']) s.g.choose(s.tokens[0]!, v);
  const screen = s.g.phoneScreen(s.p(0)).body;
  assert.equal(screen.kind, 'card');
  if (screen.kind === 'card') { assert.equal(screen.title, 'LISTA NIEGRZECZNYCH'); assert.match(screen.text, /przegrywają wszyscy/); }
});

test('wigilia: ankieta 3 pytań 1–5 na telefonie elfa, potem karta z wynikiem', () => {
  const s = wigilia([{ sack: 4, coal: 1 }, { sack: 1, coal: 0 }], 'plan');
  const first = s.g.phoneScreen(s.p(0)).body;
  assert.equal(first.kind, 'choice');
  if (first.kind === 'choice') assert.deepEqual(first.options.map((o) => o.id), ['1', '2', '3', '4', '5']);
  assert.equal(s.g.choose(s.tokens[0]!, '6'), 'invalid');
  for (const v of ['5', '4', '2']) assert.equal(s.g.choose(s.tokens[0]!, v), 'ok');
  assert.equal(s.g.choose(s.tokens[0]!, '5'), 'invalid', 'ankieta skończona');
  assert.deepEqual(s.p(0).vars.survey, { fun: 5, clear: 4, again: 2 });
  assert.equal(s.surveys.length, 1);
  assert.deepEqual(s.surveys[0]!.answers, { fun: 5, clear: 4, again: 2 });
  const card = s.g.phoneScreen(s.p(0)).body;
  assert.equal(card.kind, 'card');
  if (card.kind === 'card') { assert.equal(card.title, 'WYGRAŁEŚ!'); assert.match(card.text, new RegExp(`Punkty: ${4 + PRZ}`)); }
});

test('wigilia: Lud dostaje kartę z wynikiem, bez ankiety', () => {
  const s = wigilia([{ sack: 4, coal: 0 }, { sack: 1, coal: 0 }], 'plan');
  const r = s.g.setProfile('tokenlud0', 'Widz', 'red', 'lud');
  assert.ok(!('error' in r));
  const lud = s.g.get('tokenlud0');
  assert.ok(lud);
  const body = s.g.phoneScreen(lud).body;
  assert.equal(body.kind, 'card');
  if (body.kind === 'card') assert.match(body.text, /Wygrywa G0/);
  assert.equal(s.g.choose('tokenlud0', '5'), 'locked');
});

test('wigilia: nagłówek telefonu pokazuje wynik, a nie „puste ręce · punkty”', () => {
  const s = wigilia([{ sack: 7, coal: 3 }, { sack: 2, coal: 0 }], 'plan');
  const info = s.g.phoneScreen(s.p(0)).header.info;
  assert.doesNotMatch(info, /puste ręce/);
  assert.equal(info, `Wigilia · twój wynik ${s.p(0).score}`);
  assert.equal(s.g.phoneScreen(s.p(0)).header.remainingMs, null, 'Wigilia bez limitu czasu');
});

test('wigilia: remis na pierwszym miejscu – obaj widzą „WYGRAŁEŚ!”', () => {
  const s = wigilia([{ sack: 4, coal: 0 }, { sack: 4, coal: 0 }, { sack: 1, coal: 0 }], 'plan');
  for (const i of [0, 1, 2]) for (const v of ['3', '3', '3']) s.g.choose(s.tokens[i]!, v);
  const title = (i: number): string => { const b = s.g.phoneScreen(s.p(i)).body; return b.kind === 'card' ? b.title : b.kind; };
  assert.deepEqual([title(0), title(1), title(2)], ['WYGRAŁEŚ!', 'WYGRAŁEŚ!', 'WIGILIA']);
});

test('wigilia: boty nie wypełniają ankiety (telefon bota ma od razu kartę z wynikiem)', () => {
  const s = wigilia([{ sack: 2, coal: 0 }, { sack: 1, coal: 0 }], 'plan');
  s.p(1).isBot = true;
  assert.equal(s.g.phoneScreen(s.p(1)).body.kind, 'card');
  s.p(1).isBot = false;
  assert.equal(s.g.phoneScreen(s.p(1)).body.kind, 'choice', 'człowiek dostaje ankietę');
});
