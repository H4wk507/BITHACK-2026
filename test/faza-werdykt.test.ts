// Faza werdykt (docs/PROJEKT.md §5.3, §10): większość wszystkich podłączonych elfów, wydany traci worek, zły głos = kara.
import test from 'node:test';
import assert from 'node:assert/strict';
import { scenario } from './helpers.ts';

type S = ReturnType<typeof scenario>;

/** Ustaw worek / dzisiejsze chowanie (i wynik = worek, jak po daczy). */
function sack(s: S, i: number, n: number, today = n): void {
  const p = s.p(i);
  p.vars.sack = n;
  p.vars.stashedToday = today;
  p.score = n;
}
/** Elf i głosuje na elfa j (null = NIKOGO). */
function vote(s: S, i: number, j: number | null): void { s.p(i).vars.vote = j === null ? null : s.p(j).id; }

test('werdykt: większość (3 z 4) – wydany oddaje cały worek i punkty z niego', () => {
  const s = scenario(4);
  for (let i = 0; i < 4; i++) sack(s, i, 3, 1);
  vote(s, 0, 3); vote(s, 1, 3); vote(s, 2, 3); vote(s, 3, 0);
  s.phase('werdykt');
  assert.equal(s.p(3).vars.sack, 0);
  assert.equal(s.p(3).score, 0);
  for (let i = 0; i < 3; i++) assert.equal(s.p(i).vars.sack, 3, 'nikt inny nie traci');
  const v = s.g.vars.verdict;
  assert.ok(v);
  assert.equal(v.target, s.p(3).id);
  assert.equal(v.votes, 3);
  assert.equal(v.needed, 3);
  assert.equal(v.lostSack, 3);
  assert.deepEqual(v.penalized, []);
  const card = s.g.currentPhase().phone(s.g, s.p(3));
  assert.equal(card.kind, 'card');
  assert.match(card.kind === 'card' ? card.text : '', /−3/);
  const panel = s.g.currentPhase().panel?.(s.g);
  assert.ok(panel);
  assert.match(panel.lines.join(' '), /Wydany: G3/);
  assert.equal(panel.rows[0]?.value, '3/3');
});

test('werdykt: brak większości (2 z 4) – nikt nic nie traci', () => {
  const s = scenario(4);
  for (let i = 0; i < 4; i++) sack(s, i, 2, 1);
  vote(s, 0, 3); vote(s, 1, 3); vote(s, 2, 0); vote(s, 3, null);
  s.phase('werdykt');
  for (let i = 0; i < 4; i++) assert.equal(s.p(i).vars.sack, 2);
  const v = s.g.vars.verdict;
  assert.equal(v?.target, null);
  assert.equal(v?.votes, 2);
  assert.equal(v?.needed, 3);
  const panel = s.g.currentPhase().panel?.(s.g);
  assert.match(panel?.lines.join(' ') ?? '', /Brak większości/);
});

test('werdykt: próg = większość wszystkich podłączonych elfów (2 → 2, 3 → 2, 4 → 3)', () => {
  for (const [n, needed] of [[2, 2], [3, 2], [4, 3]] as const) {
    const s = scenario(n);
    for (let i = 0; i < n; i++) sack(s, i, 4, 1);
    // wszyscy pozostali (najwyżej `needed`) głosują na elfa 0; przy 2 elfach to tylko 1 głos, czyli za mało
    const voters = Array.from({ length: n - 1 }, (_, k) => k + 1);
    for (const i of voters.slice(0, needed)) vote(s, i, 0);
    s.phase('werdykt');
    assert.equal(s.g.vars.verdict?.needed, needed, `${n} elfów`);
    const reached = voters.length >= needed;
    assert.equal(s.p(0).vars.sack, reached ? 0 : 4, `${n} elfów: wydany = ${reached}`);
  }
  // 3 elfy: 2 głosy wystarczą
  const s = scenario(3);
  for (let i = 0; i < 3; i++) sack(s, i, 4, 1);
  vote(s, 0, 2); vote(s, 1, 2);
  s.phase('werdykt');
  assert.equal(s.g.vars.verdict?.target, s.p(2).id);
  assert.equal(s.p(2).vars.sack, 0);
});

test('werdykt: 2 elfy – jeden głos to za mało (większość = 2)', () => {
  const s = scenario(2);
  sack(s, 0, 5, 1); sack(s, 1, 5, 1);
  vote(s, 0, 1); vote(s, 1, 0);
  s.phase('werdykt');
  assert.equal(s.g.vars.verdict?.target, null);
  assert.equal(s.p(0).vars.sack, 5);
  assert.equal(s.p(1).vars.sack, 5);
});

test('werdykt: rozłączony elf nie liczy się do „wszystkich elfów”', () => {
  const s = scenario(4);
  for (let i = 0; i < 4; i++) sack(s, i, 3, 1);
  s.p(3).connected = false;
  vote(s, 0, 2); vote(s, 1, 2);
  s.phase('werdykt');
  assert.equal(s.g.vars.verdict?.needed, 2);
  assert.equal(s.p(2).vars.sack, 0);
});

test('werdykt: głos na kogoś, kto dziś nic nie schował = −1 z worka i punktów, nawet bez większości', () => {
  const s = scenario(4);
  sack(s, 0, 4, 1); sack(s, 1, 4, 1); sack(s, 2, 4, 2); sack(s, 3, 6, 0);
  vote(s, 0, 3); vote(s, 1, 2); vote(s, 2, null); vote(s, 3, 0);
  s.phase('werdykt');
  assert.equal(s.g.vars.verdict?.target, null);
  assert.equal(s.p(0).vars.sack, 4 - s.g.balance.wrongVotePenalty);
  assert.equal(s.p(0).score, 4 - s.g.balance.wrongVotePenalty);
  assert.equal(s.p(1).vars.sack, 4, 'głos na tego, kto chował – bez kary');
  assert.equal(s.p(2).vars.sack, 4, 'NIKOGO – bez kary');
  assert.equal(s.p(3).vars.sack, 6);
  assert.deepEqual(s.g.vars.verdict?.penalized, [s.p(0).id]);
  const card = s.g.currentPhase().phone(s.g, s.p(0));
  assert.match(card.kind === 'card' ? card.text : '', /Zły głos/);
  const panel = s.g.currentPhase().panel?.(s.g);
  assert.ok(panel?.rows.some((r) => r.label === 'G0' && r.value.includes('zły głos')));
  assert.ok(!panel?.rows.some((r) => r.value.includes('6')), 'TV nie ujawnia worków');
});

test('werdykt: kara także przy większości – wydany „czysty” elf traci worek, a głosujący po punkcie', () => {
  const s = scenario(3);
  sack(s, 0, 2, 1); sack(s, 1, 0, 0); sack(s, 2, 5, 0);
  vote(s, 0, 2); vote(s, 1, 2); vote(s, 2, null);
  s.phase('werdykt');
  assert.equal(s.p(2).vars.sack, 0);
  assert.equal(s.p(0).vars.sack, 1);
  assert.equal(s.p(1).vars.sack, 0, 'worek nie spada poniżej 0');
  assert.equal(s.p(1).score, 0);
  assert.deepEqual([...(s.g.vars.verdict?.penalized ?? [])].sort(), [s.p(0).id, s.p(1).id].sort());
});

test('werdykt: zdarzenie verdict i następna faza zależnie od dnia', () => {
  const s = scenario(3);
  const seen: unknown[] = [];
  s.g.bus.on('verdict', (e) => seen.push(e));
  s.g.round = 1;
  s.phase('werdykt');
  assert.equal(seen.length, 1);
  assert.equal(s.g.currentPhase().next(s.g), 'dzien');
  s.g.round = s.g.balance.days;
  assert.equal(s.g.currentPhase().next(s.g), 'wigilia');
  assert.equal(s.g.currentPhase().durationMs(s.g), s.g.balance.verdictSec * 1000);
});

test('werdykt: TV pokazuje faktyczną stratę za zły głos (pusty worek = 0, nie −1)', () => {
  const s = scenario(3);
  sack(s, 0, 2, 1); sack(s, 1, 0, 0); sack(s, 2, 5, 0);
  vote(s, 0, 2); vote(s, 1, 2); vote(s, 2, null);
  s.phase('werdykt');
  const panel = s.g.currentPhase().panel?.(s.g);
  const row = (nick: string) => panel?.rows.find((r) => r.label === nick)?.value ?? '';
  assert.match(row('G0'), new RegExp(`^−${s.g.balance.wrongVotePenalty} \\(zły głos\\)`));
  assert.match(row('G1'), /^0 \(zły głos/, 'pusty worek: nic nie stracił');
  assert.doesNotMatch(row('G1'), /−/);
});

test('werdykt: nagłówek telefonu mówi o werdykcie i worku, a nie „puste ręce · punkty”', () => {
  const s = scenario(3);
  sack(s, 0, 2, 1); sack(s, 1, 3, 1); sack(s, 2, 5, 0);
  vote(s, 0, 2); vote(s, 1, 2); vote(s, 2, null);
  s.phase('werdykt');
  const info0 = s.g.phoneScreen(s.p(0)).header.info;
  assert.doesNotMatch(info0, /puste ręce/);
  assert.match(info0, /worek 1/, 'worek po karze');
  assert.match(s.g.phoneScreen(s.p(2)).header.info, /WYDANY/i);
});
