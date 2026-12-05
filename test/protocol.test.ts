// Testy protokołu: serwer odrzuca złe wiadomości zanim dotkną gry.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseClientMessage, PhoneServerMessageSchema } from '../src/shared/protocol.ts';

test('poprawne wiadomości przechodzą', () => {
  assert.ok(parseClientMessage({ t: 'move', dir: 'up' }).ok);
  assert.ok(parseClientMessage({ t: 'hello', role: 'player', token: 'abcdefgh12', ua: 'x' }).ok);
  assert.ok(parseClientMessage({ t: 'profile', nick: 'Ola', color: 'red' }).ok, 'rola domyślnie elf');
});

test('złe wiadomości są odrzucane z opisem', () => {
  for (const bad of [
    { t: 'move', dir: 'constructor' },        // zły kierunek (z code review)
    { t: 'move', dir: '__proto__' },
    { t: 'nieznany' },
    { t: 'profile', nick: 'x', color: 'zloty' },
    { t: 'hello', role: 'player', token: 'zly token!' },
    { t: 'choose', id: 'x'.repeat(100) },
    { t: 'log', level: 'fatal', msg: 'x' },
    null, 42, 'tekst',
  ]) {
    const r = parseClientMessage(bad);
    assert.equal(r.ok, false, JSON.stringify(bad));
    if (!r.ok) assert.ok(r.error.length > 0);
  }
});

test('klient waliduje wiadomości serwera', () => {
  assert.ok(PhoneServerMessageSchema.safeParse({ t: 'buzz', ms: 50 }).success);
  assert.ok(!PhoneServerMessageSchema.safeParse({ t: 'buzz', ms: 'dużo' }).success);
});
