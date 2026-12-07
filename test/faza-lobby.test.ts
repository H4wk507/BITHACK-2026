// Faza lobby (poczekalnia „plansza na żywo”): małe okienko z zasadami, Lud z imionami i stan startu dla paska bocznego TV,
// komunikat radia przy każdym dołączeniu. Decyzja: docs/decisions/design/2026-12-07-poczekalnia-plansza-na-zywo.md
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.ts';

const stats = { conns: 0, msgsIn: 0, msgsOut: 0, badMsgs: 0, tooFast: 0, tickMsMax: 0, uptimeS: 0 };

test('lobby: okienko „JAK GRAĆ” z 3 zasadami z ikonami, bez list i stopki (plansza zostaje widoczna)', () => {
  const { g } = setup(2);
  const s = g.hostState(stats);
  assert.ok(s.panel);
  assert.equal(s.panel.title, 'JAK GRAĆ');
  assert.equal(s.panel.lines.length, 3, 'trzy zdania zasad');
  for (const l of s.panel.lines) assert.match(l, /^\[\[\w+\]\] /, 'zasada zaczyna się ikoną');
  assert.equal(s.panel.rows.length, 0);
  assert.equal(s.panel.footer, '');
  assert.equal(s.hud.subtitle, '', 'sam tytuł POCZEKALNIA');
});

test('lobby: TV dostaje Lud z imionami, liczbę miejsc dla elfów i możliwość startu', () => {
  const { g } = setup(2);
  const r = g.setProfile('tokenlud0', 'Staś', 'red', 'lud');
  assert.ok(!('error' in r));
  const s = g.hostState(stats);
  assert.deepEqual(s.lud?.map((l) => l.nick), ['Staś']);
  assert.equal(s.lud?.[0]?.connected, true);
  const { settings, ...lobby } = s.lobby ?? { settings: [] };
  assert.deepEqual(lobby, { maxElves: 4, canStart: true, startHint: 'Aby rozpocząć, kliknij S lub Enter.', randomMap: null }, 'bez generatora map: pole „losowa mapa” ukryte');
  assert.deepEqual(settings.map((x) => x.id), ['daySec', 'days'], 'ustawienia partii (test: rdzen-ustawienia)');
  assert.equal(s.players.length, 2, 'elfy osobno, bez Ludu');
});

test('lobby: za mało elfów = START niedostępny i informacja, ilu brakuje', () => {
  const { g } = setup(1);
  const s = g.hostState(stats);
  assert.equal(s.lobby?.canStart, false);
  assert.equal(s.lobby?.startHint, 'Potrzeba co najmniej 2 elfów (teraz: 1).');
});

test('lobby: dołączenie elfa i osoby z Ludu ogłasza radio na TV', () => {
  const { g } = setup(0);
  g.hostState(stats); // TV już patrzy
  assert.ok(!('error' in g.setProfile('tokenola', 'Ola', 'green', 'elf')));
  assert.ok(!('error' in g.setProfile('tokenstas', 'Staś', 'red', 'lud')));
  const texts = g.hostState(stats).toasts.map((x) => [x.text, x.tone]);
  assert.deepEqual(texts, [['Ola wchodzi do gry!', 'good'], ['Staś dołącza do widzów', 'info']]);
  // Zmiana nicku tego samego gracza to nie nowe dołączenie.
  assert.ok(!('error' in g.setProfile('tokenola', 'Ola2', 'green', 'elf')));
  assert.equal(g.hostState(stats).toasts.length, 2);
});

test('poza poczekalnią: brak danych poczekalni, Lud dalej z imionami; dołączenie Ludu bez komunikatu', () => {
  const { g } = setup(2);
  g.hostState(stats);
  assert.equal(g.start(), null);
  const before = g.hostState(stats).toasts.length;
  assert.ok(!('error' in g.setProfile('tokenlud1', 'Jola', 'red', 'lud')));
  const s = g.hostState(stats);
  assert.equal(s.lobby, null);
  assert.deepEqual(s.lud?.map((l) => l.nick), ['Jola']);
  assert.equal(s.toasts.length, before);
});
