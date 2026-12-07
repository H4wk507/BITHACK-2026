// Testy rdzenia silnika (bez sieci, udawany zegar). Uruchom: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeNick } from '../src/server/game/game.ts';
import { BALANCE } from '../src/server/game/balance.ts';
import { MINE_MINIGAMES } from '../src/server/game/ids.ts';
import { simulate } from '../tools/sim.ts';
import { setup, standNextTo } from './helpers.ts';
import { t } from '../src/shared/teksty.ts';

test('lobby: minimum elfów, kolory, Lud, blokada elfów w trakcie partii', () => {
  const { g } = setup(1);
  assert.match(g.start() ?? '', /co najmniej/);
  assert.ok('error' in g.setProfile('tokentestA', 'X', 'red', 'elf'), 'zajęty kolor');
  assert.ok(!('error' in g.setProfile('tokentestB', 'Y', 'blue', 'elf')));
  assert.ok(!('error' in g.setProfile('tokentestL', 'Lud1', 'red', 'lud')), 'Lud może mieć dowolny kolor');
  assert.equal(g.start(), null);
  assert.equal(g.phase.id, 'dzien', 'start partii = dzień 1');
  assert.equal(g.round, 1);
  const late = g.setProfile('tokentestC', 'Z', 'green', 'elf');
  assert.ok('error' in late && late.error.code === 'in_progress');
  assert.ok(!('error' in g.setProfile('tokentestD', 'W', 'green', 'lud')), 'Lud dołącza w trakcie');
  assert.equal(g.spectators().length, 2);
});

test('ruch: kolizje, krawędź, limit szybkości, pauza i fazy bez ruchu', () => {
  const { g, clock, tokens, p } = setup(2);
  g.start();
  p(0).x = 0; p(0).y = 0;
  clock.t += 100; assert.equal(g.move(tokens[0]!, 'up'), 'bump');
  clock.t += 100; assert.equal(g.move(tokens[0]!, 'right'), 'moved');
  assert.equal(g.move(tokens[0]!, 'right'), 'too_fast');
  g.setPaused(true);
  clock.t += 100; assert.equal(g.move(tokens[0]!, 'right'), 'locked', 'pauza blokuje ruch');
  g.setPaused(false);
  p(1).x = 2; p(1).y = 0;
  clock.t += 100; assert.equal(g.move(tokens[0]!, 'right'), 'bump', 'nie wchodzimy na innego elfa');
  assert.equal(g.move('nieznany', 'up'), 'not_joined');
});

test('ruch: mnożnik odstępu kroków (zamieć ×1,4) spowalnia elfy, nowa partia go zeruje', () => {
  const { g, clock, tokens, p } = setup(2);
  g.start();
  p(0).x = 0; p(0).y = 0;
  p(1).x = 0; p(1).y = 5;
  const base = g.balance.moveCooldownMs;
  const between = Math.round(base * 1.2); // dłużej niż bez zamieci, krócej niż w zamieci
  clock.t += 1000; assert.equal(g.move(tokens[0]!, 'right'), 'moved');
  clock.t += between; assert.equal(g.move(tokens[0]!, 'right'), 'moved', 'bez mnożnika: krok po zwykłym odstępie');
  g.modifiers.moveCooldownMult = 1.4;
  clock.t += between; assert.equal(g.move(tokens[0]!, 'right'), 'too_fast', 'zamieć: ten sam odstęp to za szybko');
  clock.t += Math.ceil(base * 1.4) - between; assert.equal(g.move(tokens[0]!, 'right'), 'moved', 'zamieć: krok po odstępie ×1,4');
  // 10 sekund marszu: w zamieci ok. 1,4× mniej kroków
  const steps = (mult: number): number => {
    g.modifiers.moveCooldownMult = mult;
    p(1).x = 0; p(1).y = 5;
    clock.t += 1000;
    let n = 0;
    for (let i = 0; i < 1000; i++) { clock.t += 10; if (g.move(tokens[1]!, p(1).x === 0 ? 'right' : 'left') === 'moved') n++; }
    return n;
  };
  const normal = steps(1);
  const blizzard = steps(1.4);
  assert.ok(blizzard < normal && Math.abs(normal / blizzard - 1.4) < 0.1, `${normal} kroków → ${blizzard} w zamieci`);
  g.toLobby();
  assert.equal(g.modifiers.moveCooldownMult, 1, 'powrót do lobby zeruje mnożniki');
});

test('minigierka: start przy stacji, odrzucenie za szybkiego wyniku, sukces daje węgiel', () => {
  const { g, clock, tokens, p } = setup(2);
  g.start();
  standNextTo(g, tokens[0]!, 'kopalnia');
  assert.equal(g.action(tokens[0]!), 'station');
  const m = p(0).minigame;
  assert.ok(m && (MINE_MINIGAMES as readonly string[]).includes(m.game), `minigierka kopalni (${m?.game})`);
  assert.equal(g.phoneScreen(p(0)).body.kind, 'minigame');
  assert.equal(g.action(tokens[0]!), 'busy');
  clock.t += 200;
  assert.equal(g.minigameDone(tokens[0]!, m.attempt), 'rejected', 'za szybko');
  assert.equal(p(0).carry, null, 'odrzucona = bez węgla');
  assert.equal(p(0).vars.coalMined, 0);
  g.action(tokens[0]!);
  const m2 = p(0).minigame!;
  clock.t += BALANCE.minigameMinMs + 10;
  assert.equal(g.minigameDone(tokens[0]!, 'zle'), 'rejected', 'inne podejście');
  g.action(tokens[0]!);
  const m3 = p(0).minigame!;
  clock.t += BALANCE.minigameMinMs + 10;
  assert.equal(g.minigameDone(tokens[0]!, m3.attempt), 'ok');
  assert.equal(p(0).carry, 'coal', 'węgiel w rękach');
  assert.equal(p(0).vars.coalMined, 1);
  assert.equal(p(0).minigame, null);
  void m2;
});

test('minigierka: ruch przerywa, koniec fazy przerywa, odejście od stacji = odrzucenie', () => {
  const { g, clock, tokens, p } = setup(2);
  g.start();
  standNextTo(g, tokens[0]!, 'kopalnia');
  g.action(tokens[0]!);
  clock.t += 100;
  g.move(tokens[0]!, p(0).facing === 'down' ? 'up' : 'down');
  assert.equal(p(0).minigame, null, 'ruch przerywa');
  standNextTo(g, tokens[0]!, 'kopalnia');
  g.action(tokens[0]!);
  const att = p(0).minigame!.attempt;
  p(0).x = 7; p(0).y = 4; // teleport daleko
  clock.t += BALANCE.minigameMinMs + 10;
  assert.equal(g.minigameDone(tokens[0]!, att), 'rejected');
  standNextTo(g, tokens[0]!, 'kopalnia');
  g.action(tokens[0]!);
  g.skip();
  assert.equal(p(0).minigame, null, 'zmiana fazy przerywa');
});

test('skip w lobby = pełny start (nowy seed, wyzerowane punkty)', () => {
  const { g, p } = setup(2);
  p(0).score = 99;
  assert.equal(g.skip(), null);
  assert.equal(g.phase.id, 'dzien');
  assert.equal(p(0).score, 0);
  assert.ok(g.matchId);
});

test('pauza: czas fazy stoi, skip w pauzie nie daje fazie czasu pauzy', () => {
  const { g, advance } = setup(2);
  g.start();
  const before = g.phaseView().remainingMs!;
  g.setPaused(true);
  advance(10_000);
  assert.equal(g.phaseView().remainingMs, before);
  g.skip(); // wieczór w pauzie
  const fresh = g.phaseView().remainingMs!;
  assert.equal(fresh, g.currentPhase().durationMs(g), 'nowa faza ma pełny czas (bez czasu pauzy)');
  advance(60_000);
  g.setPaused(false);
  assert.equal(g.phaseView().remainingMs, fresh, 'pauza ani nie wydłuża, ani nie skraca nowej fazy');
});

test('pełna partia: 4 × (dzień → wieczór → werdykt) → Wigilia, ankieta, Lud widzi kartę, brak błędów', () => {
  const { g, tokens, advance, errors, p } = setup(2);
  g.setProfile('tokentestLud', 'Widz', 'red', 'lud');
  const phases: string[] = [];
  g.bus.on('phase', (e) => { phases.push(e.id); });
  g.start();
  let guard = 0;
  while (g.phase.id !== 'wigilia' && guard++ < 100_000) {
    if (g.phase.id === 'dzien') g.vars.stack = g.vars.dayPlan; // plan wykonany (prezenty noszą testy stacji)
    advance(500);
  }
  assert.equal(g.phase.id, 'wigilia');
  assert.equal(g.round, BALANCE.days);
  const day = ['dzien', 'wieczor', 'werdykt'];
  assert.deepEqual(phases, [...day, ...day, ...day, ...day, 'wigilia']);
  assert.notEqual(g.vars.dayResult, 'fail');
  for (const v of ['5', '4', '3']) assert.equal(g.choose(tokens[0]!, v), 'ok');
  assert.equal(g.choose(tokens[0]!, '5'), 'invalid', 'ankieta skończona');
  assert.deepEqual(p(0).vars.survey, { fun: 5, clear: 4, again: 3 });
  assert.equal(g.phoneScreen(p(0)).body.kind, 'card');
  const lud = g.get('tokentestLud')!;
  assert.equal(g.phoneScreen(lud).body.kind, 'card');
  assert.deepEqual(errors, []);
  assert.equal(g.skip(), null, 'S na Wigilii = nowa partia');
  assert.equal(g.phase.id, 'lobby');
});

test('pełna partia: dzień poniżej planu = od razu Wigilia (Lista niegrzecznych)', () => {
  const { g, advance, errors } = setup(2);
  const phases: string[] = [];
  g.bus.on('phase', (e) => { phases.push(e.id); });
  g.start();
  let guard = 0;
  while (g.phase.id !== 'wigilia' && guard++ < 100_000) advance(500);
  assert.deepEqual(phases, ['dzien', 'wieczor', 'wigilia']);
  assert.equal(g.round, 1);
  assert.equal(g.vars.dayResult, 'fail');
  assert.deepEqual(errors, []);
});

test('widoki: stan TV ma HUD, nakładki i graczy bez punktów', () => {
  const { g } = setup(2);
  g.start();
  const s = g.hostState({ conns: 0, msgsIn: 0, msgsOut: 0, badMsgs: 0, tooFast: 0, tickMsMax: 0, uptimeS: 0 });
  assert.equal(s.players.length, 2);
  assert.ok(s.hud.meters.length >= 1);
  assert.ok(!('score' in (s.players[0] as object)), 'TV nie zna punktów');
});

test('symulacja botów: bez błędów i powtarzalna', () => {
  const a = simulate(42);
  const b = simulate(42);
  assert.deepEqual(a.errors, []);
  assert.deepEqual(a.scores, b.scores);
  assert.ok(a.scores.some((s) => s > 0), 'boty coś zdobyły (minigierki działają)');
});

test('nick: czyszczenie i limit', () => {
  assert.equal(sanitizeNick('  <b>Wasia</b>\n '), 'bWasia/b');
  assert.equal(sanitizeNick('x'.repeat(40)).length, 12);
});

test('nick: emoji z klawiatury telefonu znikają (TV i telefony rysują je jako kolorowe emoji)', () => {
  assert.equal(sanitizeNick('Mikołaj🎅⭐'), 'Mikołaj');
  assert.equal(sanitizeNick('Ola ❤️ 👩‍🚀'), 'Ola');
  assert.equal(sanitizeNick('Wasia✔︎ 🇵🇱 👍🏽'), 'Wasia');
  assert.equal(sanitizeNick('Gracz 1️⃣'), 'Gracz 1');
  assert.equal(sanitizeNick('Żółć-ŁĘ_7'), 'Żółć-ŁĘ_7');
  assert.equal(sanitizeNick('🎄🎄🎄'), '');
});

// ---------------------------------------------------------------- poprawki z code review

test('pauza: wynik minigierki z czasu pauzy czeka i zostaje zaliczony po wznowieniu', () => {
  const { g, clock, tokens, p } = setup(2);
  g.start();
  standNextTo(g, tokens[0]!, 'kopalnia');
  g.action(tokens[0]!);
  const att = p(0).minigame!.attempt;
  clock.t += BALANCE.minigameMinMs + 10;
  g.setPaused(true);
  assert.equal(g.minigameDone(tokens[0]!, att), 'pending');
  assert.ok(p(0).minigame, 'praca nie przepada');
  assert.equal(p(0).carry, null);
  assert.equal(g.phoneScreen(p(0)).header.paused, true, 'telefon wie o pauzie');
  clock.t += 30_000;
  g.setPaused(false);
  assert.equal(p(0).minigame, null);
  assert.equal(p(0).carry, 'coal', 'zaliczona po wznowieniu');
  assert.equal(p(0).vars.coalMined, 1);
});

test('pauza: czas pauzy nie liczy się do minimalnego czasu minigierki', () => {
  const { g, clock, tokens, p } = setup(2);
  g.start();
  standNextTo(g, tokens[0]!, 'kopalnia');
  g.action(tokens[0]!);
  g.setPaused(true);
  clock.t += 60_000;
  g.setPaused(false);
  assert.equal(g.minigameDone(tokens[0]!, p(0).minigame!.attempt), 'rejected', 'za szybko mimo długiej pauzy');
});

test('powrót do lobby i nowa partia czyszczą stan poprzedniej (runda, pola, komunikaty, mecz)', () => {
  const { g } = setup(2);
  g.start();
  g.skip();
  g.blockTile(5, 5, 'zaspa');
  g.toast('stary komunikat');
  assert.ok(g.round > 0 && g.matchId);
  g.toLobby();
  assert.equal(g.round, 0);
  assert.equal(g.matchId, null);
  assert.equal(g.isDynamicBlocked(5, 5), false);
  assert.equal(g.hostState({ conns: 0, msgsIn: 0, msgsOut: 0, badMsgs: 0, tooFast: 0, tickMsMax: 0, uptimeS: 0 }).hud.subtitle, t('fazy.lobby.podtytul')); // podtytuł poczekalni (faza lobby)
  g.start();
  g.blockTile(6, 6, 'zaspa');
  g.skip(); g.skip(); g.skip();
  // nowa partia bez przejścia przez lobby (start z lobby i tak czyści)
  g.toLobby(); g.start();
  assert.equal(g.isDynamicBlocked(6, 6), false);
});

test('prędkość: zmiana przelicza pozostały czas fazy', () => {
  const { g, clock } = setup(2);
  g.start();
  const before = g.phaseView().remainingMs!;
  g.setSpeed(10);
  const after = g.phaseView().remainingMs!;
  assert.ok(Math.abs(after - before / 10) < 2, `${before} → ${after}`);
  const round = g.round;
  clock.t += after + 5;
  g.tick();
  assert.ok(g.round !== round || g.phase.id !== 'dzien', 'faza skończyła się w przeliczonym czasie');
});

test('R1: każde id fazy i stacji ma definicję w rejestrze', async () => {
  const { PHASE_IDS, STATION_TYPES } = await import('../src/server/game/ids.ts');
  const { PHASES } = await import('../src/server/game/phases/index.ts');
  const { STATIONS } = await import('../src/server/game/stations/index.ts');
  for (const id of PHASE_IDS) assert.equal(PHASES[id].id, id);
  for (const t of STATION_TYPES) assert.equal(STATIONS[t].type, t);
});

test('R4: liczby celu dnia odtwarzają tabelę z PROJEKT.md §5', () => {
  const scaled = (elves: 2 | 3 | 4) => BALANCE.goals.map(([plan, upper]) => [Math.ceil(plan * BALANCE.goalScale[elves]), Math.ceil(upper * BALANCE.goalScale[elves])]);
  assert.deepEqual(scaled(4), [[10, 15], [12, 16], [13, 18], [15, 20]]);
  assert.deepEqual(scaled(3), [[10, 15], [12, 16], [13, 18], [15, 19]]);
  assert.deepEqual(scaled(2), [[8, 12], [10, 13], [11, 15], [12, 16]]);
  assert.equal(BALANCE.goals.length, BALANCE.days);
  assert.equal(BALANCE.minigameLevelByDay.length, BALANCE.days);
  assert.equal(BALANCE.hazardsByDay.length, BALANCE.days);
});

test('R3: zdarzenia NORMY mają typy i przechodzą przez szynę', () => {
  const { g } = setup(2);
  const seen: string[] = [];
  g.bus.onAny((type) => { seen.push(String(type)); });
  g.emit('gift_stacked', { pid: 'p1', stack: 3 });
  g.emit('day_result', { day: 1, stack: 7, plan: 6, upper: 8, result: 'plan' });
  g.emit('verdict', { target: null, votes: 1, needed: 2, lostSack: 0, penalized: [] });
  g.emit('moved', { pid: 'p1', x: 1, y: 2 });
  assert.deepEqual(seen, ['gift_stacked', 'day_result', 'verdict', 'moved']);
});
