// Narzędzia silnika (src/server/game/util.ts): odmiana liczebników, szyna zdarzeń, losowanie z seedem.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Bus, createRng, plural } from '../src/server/game/util.ts';

test('plural: 1 prezent, 2–4 prezenty, 5–21 prezentów, 22–24 prezenty, 12–14 prezentów', () => {
  const f = (n: number): string => plural(n, 'prezent', 'prezenty', 'prezentów');
  assert.deepEqual([0, 1, 2, 4, 5, 11, 12, 13, 14, 21, 22, 24, 25, 112, 122].map(f), [
    '0 prezentów', '1 prezent', '2 prezenty', '4 prezenty', '5 prezentów', '11 prezentów', '12 prezentów', '13 prezentów',
    '14 prezentów', '21 prezentów', '22 prezenty', '24 prezenty', '25 prezentów', '112 prezentów', '122 prezenty',
  ]);
});

test('Bus: błąd w jednym słuchaczu nie zatrzymuje innych ani gry, trafia do onError', () => {
  const errs: string[] = [];
  const bus = new Bus<{ a: number }>((err, type) => errs.push(`${type}: ${String(err)}`));
  const got: string[] = [];
  bus.on('a', () => { throw new Error('zepsuty słuchacz'); });
  bus.on('a', (n) => { got.push(`on ${n}`); });
  bus.onAny((type, n) => { got.push(`any ${String(type)} ${n}`); });
  bus.emit('a', 1);
  assert.deepEqual(got, ['on 1', 'any a 1']);
  assert.equal(errs.length, 1);
  assert.match(errs[0] ?? '', /a: Error: zepsuty słuchacz/);
});

test('rng: ten sam seed = te same losowania; shuffle to permutacja, każdy element trafia na każde miejsce', () => {
  const a = createRng(42), b = createRng(42);
  assert.deepEqual(Array.from({ length: 20 }, () => a.int(100)), Array.from({ length: 20 }, () => b.int(100)));
  const rng = createRng(7);
  const items = ['a', 'b', 'c', 'd'] as const;
  const where = new Map<string, Set<number>>(items.map((x) => [x, new Set<number>()]));
  for (let i = 0; i < 400; i++) {
    const sh = rng.shuffle(items);
    assert.deepEqual([...sh].sort(), [...items]);
    sh.forEach((x, idx) => where.get(x)?.add(idx));
  }
  for (const [x, idx] of where) assert.equal(idx.size, items.length, `${x} był na miejscach ${[...idx].join(',')}`);
  assert.throws(() => rng.pick([]), /pusta/);
  for (let i = 0; i < 200; i++) { const v = rng.int(3); assert.ok(Number.isInteger(v) && v >= 0 && v < 3); }
});
