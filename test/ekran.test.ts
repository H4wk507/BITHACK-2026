// Animacje sprite'ów na TV (src/client/host/frames.ts): podział paska klatek i która klatka jest teraz.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_FPS, frameAt, phaseOf, stripLayout } from '../src/client/host/frames.ts';

test('pasek klatek: szerokość dzielona na równe klatki, niepodzielna szerokość = czytelny błąd', () => {
  assert.deepEqual(stripLayout(256, 4), { ok: true, frames: 4, fw: 64 });
  assert.deepEqual(stripLayout(64), { ok: true, frames: 1, fw: 64 }, 'bez frames = jedna klatka (jak dotąd)');
  const bad = stripLayout(250, 4);
  assert.equal(bad.ok, false);
  assert.match(bad.ok ? '' : bad.error, /250 px nie dzieli się przez 4 klatek/);
  assert.equal(stripLayout(64, 0).ok, false);
  assert.equal(stripLayout(64, 1.5).ok, false);
});

test('klatki idą po kolei w pętli z prędkością fps', () => {
  // 4 klatki, 4 fps: co 250 ms następna, po sekundzie od nowa.
  assert.deepEqual([0, 249, 250, 500, 750, 999, 1000, 1250].map((t) => frameAt(t, 4, 4)), [0, 0, 1, 2, 3, 3, 0, 1]);
  assert.equal(frameAt(1e7, 1, 6), 0, 'sprite bez animacji zawsze na klatce 0');
  assert.equal(frameAt(1000 / DEFAULT_FPS, 4), 1, 'domyślne fps');
});

test('przesunięcie fazy: te same budynki nie mrugają razem, faza stała dla obiektu', () => {
  assert.equal(phaseOf('kotlownia'), phaseOf('kotlownia'));
  const phases = ['kotlownia', 'kotlownia2', 'dacza0', 'dacza1', 'dacza2', 'dacza3'].map(phaseOf);
  for (const p of phases) assert.ok(p >= 0 && p < 1);
  assert.ok(new Set(phases.map((p) => frameAt(0, 4, 6, p * 4))).size > 1, 'różne obiekty startują z różnych klatek');
  assert.equal(frameAt(0, 4, 6, 2), 2);
  assert.equal(frameAt(-100, 4, 6), 3, 'ujemny czas nie daje ujemnej klatki');
});
