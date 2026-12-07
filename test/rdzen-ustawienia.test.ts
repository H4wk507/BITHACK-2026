// Ustawienia partii z poczekalni (sekcja USTAWIENIA w pasku bocznym TV): długość dnia i liczba dni.
// Decyzja: docs/decisions/design/2026-12-07-ustawienia-na-tv.md
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.ts';

const stats = { conns: 0, msgsIn: 0, msgsOut: 0, badMsgs: 0, tooFast: 0, tickMsMax: 0, uptimeS: 0 };

test('ustawienia: poczekalnia pokazuje długość dnia (90 s) i liczbę dni (4) z dozwolonymi wyborami', () => {
  const { g } = setup(2);
  assert.deepEqual(g.hostState(stats).lobby?.settings, [
    { id: 'daySec', label: 'długość dnia', value: 90, choices: [{ value: 60, label: '60 s' }, { value: 90, label: '90 s' }, { value: 120, label: '120 s' }] },
    { id: 'days', label: 'liczba dni', value: 4, choices: [{ value: 3, label: '3' }, { value: 4, label: '4' }, { value: 5, label: '5' }] },
  ]);
});

test('ustawienia: krótszy dzień i 3 dni – zegar startuje od 1:00, HUD „1/3”, po 3. dniu Wigilia', () => {
  const s = setup(2);
  assert.equal(s.g.setSetting('daySec', 60), null);
  assert.equal(s.g.setSetting('days', 3), null);
  assert.deepEqual(s.g.hostState(stats).lobby?.settings.map((x) => x.value), [60, 3], 'TV widzi wybrane wartości');
  assert.equal(s.g.start(), null);
  assert.equal(s.g.phase.id, 'dzien');
  assert.equal(s.g.hostState(stats).phase.remainingMs, 60_000);
  assert.equal(s.g.hostState(stats).hud.progress, '1/3');
  const seen: string[] = [];
  const phase = (): string => s.g.phase.id;
  for (let i = 0; i < 40 && phase() !== 'wigilia' && phase() !== 'lobby'; i++) {
    if (phase() === 'dzien') { s.g.vars.stack = s.g.vars.dayPlan; seen.push(`dzien ${s.g.round}`); } // norma wyrobiona – partia idzie dalej
    s.g.skip();
  }
  assert.deepEqual(seen, ['dzien 1', 'dzien 2', 'dzien 3']);
  assert.equal(phase(), 'wigilia', 'po 3 dniach koniec partii');
});

test('ustawienia: nowa partia (S po Wigilii) je zachowuje, pełny reset (R) wraca do domyślnych', () => {
  const { g } = setup(2);
  assert.equal(g.setSetting('days', 5), null);
  g.toLobby();
  assert.equal(g.hostState(stats).lobby?.settings.find((x) => x.id === 'days')?.value, 5, 'powrót do poczekalni: dalej 5 dni');
  g.reset();
  assert.equal(g.hostState(stats).lobby?.settings.find((x) => x.id === 'days')?.value, 4, 'reset: znowu 4 dni');
});

test('ustawienia: tylko wartości z listy i tylko w poczekalni', () => {
  const { g } = setup(2);
  assert.equal(g.setSetting('daySec', 7), 'nie ma takiej wartości');
  assert.equal(g.balance.daySec, 90, 'zła wartość niczego nie zmienia');
  assert.equal(g.start(), null);
  assert.equal(g.setSetting('days', 5), 'ustawienia partii zmienia się tylko w poczekalni');
  assert.equal(g.balance.days, 4);
});
