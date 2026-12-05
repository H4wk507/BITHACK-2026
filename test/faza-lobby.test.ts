// Faza lobby: panel na TV z zasadami w 3 zdaniach, licznikiem elfów i Ludu (bez listy elfów – jest w pasku bocznym TV).
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.ts';

test('lobby: panel ma 3 zasady i licznik elfów i Ludu (bez listy graczy – jest w pasku bocznym TV)', () => {
  const { g } = setup(2);
  const r = g.setProfile('tokenlud0', 'Widz', 'red', 'lud');
  assert.ok(!('error' in r));
  const panel = g.currentPhase().panel?.(g);
  assert.ok(panel);
  assert.equal(panel.lines.filter((l) => /^[123]\. /.test(l)).length, 3, 'trzy zdania zasad');
  assert.equal(panel.rows.length, 0, 'panel niski: lista graczy tylko w pasku bocznym');
  assert.match(panel.footer, /Elfy: 2\/4/);
  assert.match(panel.footer, /Lud: 1 osoba/);
  assert.ok(panel.lines.includes('Naciśnij S, żeby zacząć.'));
});

test('lobby: za mało elfów = informacja zamiast startu', () => {
  const { g } = setup(1);
  const panel = g.currentPhase().panel?.(g);
  assert.ok(panel?.lines.some((l) => l.startsWith('Potrzeba co najmniej')));
});
