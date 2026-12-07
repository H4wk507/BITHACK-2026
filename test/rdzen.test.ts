// Testy rdzenia: format mapy wspólny dla serwera i ekranu gry, ruch i poślizg.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MapDataSchema, type MapData } from '../src/shared/map.ts';
import { Game } from '../src/server/game/game.ts';
import { generateMap, checkReachability } from '../src/server/game/map.ts';
import { mapFileFromEnv, randomMapFromEnv } from '../src/server/config.ts';
import fs from 'node:fs';
import path from 'node:path';
import { PHASE_IDS, STATION_TYPES } from '../src/server/game/ids.ts';
import { BALANCE } from '../src/server/game/balance.ts';
import { MAP, ROOT, scenario } from './helpers.ts';
import { ICON_IDS, icon, splitIcons, stripIcons } from '../src/shared/icons.ts';
import { t } from '../src/shared/teksty.ts';

test('R10: lód jeziora (_) jest przechodni, a odwilż robi z niego przerębel', () => {
  const ground = MAP.ground.map((row, y) => (y === 5 ? row.slice(0, 5) + '_' + row.slice(6) : row));
  const map = { ...MAP, ground };
  assert.ok(MapDataSchema.safeParse(map).success, 'znak _ w schemacie');
  const g = new Game({ map: MapDataSchema.parse(map), now: () => 0, seed: 1 });
  assert.equal(g.isFree(5, 5), true, 'po lodzie się chodzi');
  g.blockTile(5, 5, 'ground.przerebel');
  assert.equal(g.isFree(5, 5), false, 'przerębel blokuje');
});

// ------------------------------------------------------------------ B2: nowa mapa przy starcie partii

/** Udawany generator: wariant mapy testowej zależny od seeda (inna kolejność punktów startu). */
const fakeGen = (seed: number): MapData => {
  const k = seed % MAP.spawns.length;
  return { ...MAP, spawns: [...MAP.spawns.slice(k), ...MAP.spawns.slice(0, k)] };
};

function matchGame(seed: number | null, mapForMatch?: (seed: number) => MapData): Game {
  const g = new Game({ map: MAP, now: () => 0, seed, ...(mapForMatch ? { mapForMatch } : {}) });
  for (const [i, color] of (['red', 'blue', 'green'] as const).entries()) {
    const r = g.setProfile(`tokb2${i}`, `E${i}`, color, 'elf');
    if ('error' in r) throw new Error(r.error.msg);
  }
  return g;
}

test('B2: każda partia dostaje nową mapę z seeda partii', () => {
  const g = matchGame(10, fakeGen);
  assert.equal(g.start(), null);
  const first = g.map;
  assert.deepEqual(first, fakeGen(g.seed), 'mapa z seeda 1. partii');
  g.toLobby();
  assert.equal(g.start(), null);
  assert.deepEqual(g.map, fakeGen(g.seed), 'mapa z seeda 2. partii');
  assert.notDeepEqual(g.map, first, 'druga partia na innej mapie');
});

test('B2: ten sam seed = ta sama mapa (też z prawdziwym generatorem)', () => {
  const a = matchGame(42, fakeGen), b = matchGame(42, fakeGen);
  a.start(); b.start();
  assert.deepEqual(a.map, b.map);
  const gen = (s: number): MapData => generateMap(s, MAP);
  const c = matchGame(7, gen), d = matchGame(7, gen);
  c.start(); d.start();
  assert.deepEqual(c.map, d.map);
  assert.deepEqual(checkReachability(c.map), [], 'mapa partii jest grywalna');
});

test('domyślnie mapa wzorcowa content/pokaz.json bez losowania; MAP=losowa losuje, MAP=fallback = content/map.json', () => {
  assert.equal(randomMapFromEnv({}), false, 'domyślnie mapa wzorcowa');
  assert.ok(mapFileFromEnv({}).endsWith(path.join('content', 'pokaz.json')));
  assert.equal(randomMapFromEnv({ MAP: 'pokaz' }), false);
  assert.ok(mapFileFromEnv({ MAP: 'pokaz' }).endsWith(path.join('content', 'pokaz.json')));
  assert.equal(randomMapFromEnv({ MAP: 'losowa' }), true);
  assert.ok(mapFileFromEnv({ MAP: 'losowa' }).endsWith(path.join('content', 'pokaz.json')), 'wzorcowa, do której wraca odznaczenie pola');
  assert.ok(mapFileFromEnv({ MAP: 'fallback' }).endsWith(path.join('content', 'map.json')));
});

test('B2: MAP=fallback = stała mapa content/map.json w każdej partii', () => {
  assert.equal(randomMapFromEnv({ MAP: 'fallback' }), false);
  assert.equal(randomMapFromEnv({ SEED: '1' }), false, 'SEED sam nie włącza losowania, tylko je powtarza');
  const g = matchGame(1);
  g.start();
  assert.equal(g.map, MAP);
  g.toLobby(); g.start();
  assert.equal(g.map, MAP);
});

test('B2: elfy stają na punktach startu nowej mapy, a TV widzi ją już przy match_start', () => {
  const g = matchGame(11, fakeGen);
  let mapAtStart: MapData | null = null;
  g.bus.on('match_start', () => { mapAtStart = g.map; });
  g.start();
  const map = fakeGen(g.seed);
  assert.notDeepEqual(map.spawns.slice(0, 3), MAP.spawns.slice(0, 3), 'test ma sens: inne punkty startu');
  assert.deepEqual(g.elves().map((p) => [p.x, p.y]), map.spawns.slice(0, 3));
  assert.deepEqual(mapAtStart, map, 'zdarzenie match_start (wysyłka world na TV) widzi już nową mapę');
});

test('B2: mapa wybrana przez admina w lobby (new_map) zostaje na najbliższą partię', () => {
  const g = matchGame(10, fakeGen);
  const chosen = fakeGen(3);
  g.chooseMap(chosen);
  g.start();
  assert.equal(g.map, chosen);
  g.toLobby(); g.start();
  assert.deepEqual(g.map, fakeGen(g.seed), 'kolejna partia znowu losuje');
});

// --- mapa wzorcowa domyślnie, pole „losowa mapa (test)” w poczekalni (decyzja 2026-12-07-mapa-wzorcowa-domyslnie)

const stats0 = { conns: 0, msgsIn: 0, msgsOut: 0, badMsgs: 0, tooFast: 0, tickMsMax: 0, uptimeS: 0 };

test('mapa wzorcowa: z generatorem, ale bez losowania każda partia gra na tej samej mapie; TV widzi pole odznaczone', () => {
  const g = new Game({ map: MAP, now: () => 0, seed: 10, mapForMatch: fakeGen, randomMap: false });
  for (const [i, color] of (['red', 'blue'] as const).entries()) assert.ok(!('error' in g.setProfile(`tokw${i}`, `W${i}`, color, 'elf')));
  assert.equal(g.hostState(stats0).lobby?.randomMap, false);
  g.start();
  assert.equal(g.map, MAP);
  g.toLobby(); g.start();
  assert.equal(g.map, MAP, 'druga partia też na mapie wzorcowej');
});

test('pole „losowa mapa”: zaznaczenie od razu losuje mapę (elfy na jej startach), partie losują dalej; odznaczenie wraca do wzorcowej', () => {
  const g = new Game({ map: MAP, now: () => 0, seed: 10, mapForMatch: fakeGen, randomMap: false });
  for (const [i, color] of (['red', 'blue', 'green'] as const).entries()) assert.ok(!('error' in g.setProfile(`tokr${i}`, `R${i}`, color, 'elf')));
  const preview = fakeGen(5);
  assert.notDeepEqual(preview.spawns.slice(0, 3), MAP.spawns.slice(0, 3), 'test ma sens: inne punkty startu');
  assert.equal(g.setRandomMap(true, 5), null);
  assert.deepEqual(g.map, preview, 'w poczekalni od razu widać losową mapę');
  assert.deepEqual(g.elves().map((p) => [p.x, p.y]), preview.spawns.slice(0, 3), 'elfy na startach nowej mapy');
  assert.equal(g.hostState(stats0).lobby?.randomMap, true);
  g.start();
  assert.deepEqual(g.map, preview, 'pierwsza partia na mapie z podglądu');
  g.toLobby(); g.start();
  assert.deepEqual(g.map, fakeGen(g.seed), 'kolejna partia losuje własną');
  assert.equal(g.setRandomMap(false, 1), t('gra.ekran.mapaTylkoWLobby'), 'w trakcie partii nie zmienia mapy');
  g.toLobby();
  assert.equal(g.setRandomMap(false, 1), null);
  assert.equal(g.map, MAP, 'z powrotem mapa wzorcowa');
  assert.deepEqual(g.elves().map((p) => [p.x, p.y]), MAP.spawns.slice(0, 3));
  g.start();
  assert.equal(g.map, MAP);
});

test('pole „losowa mapa”: bez generatora ukryte (null) i nic nie zmienia', () => {
  const g = new Game({ map: MAP, now: () => 0 });
  assert.equal(g.hostState(stats0).lobby?.randomMap, null);
  assert.equal(g.setRandomMap(true, 1), t('gra.ekran.mapaBezGeneratora'));
  assert.equal(g.map, MAP);
});

// --- R9: zdarzenie moved i poślizg (ślizgawica)

/** Gra po starcie; elf 0 stoi na polu, za którym w prawo jest 5 wolnych pól. */
function slideSetup() {
  const s = scenario(2);
  const e = s.p(0);
  s.p(1).x = -1; s.p(1).y = -1; // drugi elf z dala od pasa
  for (let y = 0; y < s.g.map.h; y++) for (let x = 0; x < s.g.map.w - 6; x++) {
    if ([0, 1, 2, 3, 4, 5].every((i) => s.g.isFree(x + i, y, e.token))) { e.x = x; e.y = y; return s; }
  }
  throw new Error('brak wolnego pasa na mapie testowej');
}

function movedLog(g: Game): { pid: string; x: number; y: number }[] {
  const log: { pid: string; x: number; y: number }[] = [];
  g.bus.on('moved', (d) => { log.push(d); });
  return log;
}

test('R9: każdy udany krok emituje moved z nową pozycją, odbicie – nie', () => {
  const s = slideSetup();
  const log = movedLog(s.g);
  const { x, y, id } = s.p(0);
  assert.equal(s.move(0, 'right'), 'moved');
  assert.equal(s.move(0, 'right'), 'moved');
  assert.deepEqual(log, [{ pid: id, x: x + 1, y }, { pid: id, x: x + 2, y }]);
  s.g.blockTile(x + 3, y, 'ground.przerebel');
  assert.equal(s.move(0, 'right'), 'bump');
  assert.equal(log.length, 2, 'odbicie od przeszkody to nie ruch');
});

test('R9: slide przesuwa elfa o 2 pola i emituje moved na każdym', () => {
  const s = slideSetup();
  const log = movedLog(s.g);
  const { x, y } = s.p(0);
  assert.equal(s.g.slide(s.p(0), 'right', 2), 2);
  assert.deepEqual([s.p(0).x, s.p(0).y], [x + 2, y]);
  assert.deepEqual(log.map((d) => [d.x, d.y]), [[x + 1, y], [x + 2, y]]);
});

test('R9: slide staje przed przeszkodą i przed innym elfem', () => {
  const s = slideSetup();
  const { x, y } = s.p(0);
  s.g.blockTile(x + 2, y, 'ground.przerebel');
  assert.equal(s.g.slide(s.p(0), 'right', 2), 1, 'stop przed przeszkodą');
  assert.equal(s.p(0).x, x + 1);
  s.g.unblockTile(x + 2, y);
  s.p(1).x = x + 3; s.p(1).y = y;
  assert.equal(s.g.slide(s.p(0), 'right', 5), 1, 'stop przed elfem');
  assert.equal(s.p(0).x, x + 2);
});

test('R9: slide nie działa w pauzie ani w fazie bez ruchu', () => {
  const s = slideSetup();
  const { x } = s.p(0);
  s.g.setPaused(true);
  assert.equal(s.g.slide(s.p(0), 'right', 2), 0, 'pauza');
  s.g.setPaused(false);
  s.phase('wieczor');
  assert.equal(s.g.currentPhase().allowMove, false);
  assert.equal(s.g.slide(s.p(0), 'right', 2), 0, 'faza bez ruchu');
  assert.equal(s.p(0).x, x);
});

test('R9: nasłuchiwacz moved wołający slide nie zapętla się', () => {
  const s = slideSetup();
  const { x } = s.p(0);
  let calls = 0;
  s.g.bus.on('moved', (d) => {
    calls++;
    if (calls > 50) throw new Error('rekurencja poślizgu');
    const p = s.g.byId(d.pid);
    if (p) s.g.slide(p, 'right', 1); // „ślizgawica” na każdym polu
  });
  assert.equal(s.move(0, 'right'), 'moved');
  assert.equal(s.p(0).x, x + 2, 'krok + jeden poślizg, bez poślizgu z poślizgu');
  assert.equal(calls, 2);
  assert.deepEqual(s.errors, []);
});

// ------------------------------------------------------------------ R6: pełna partia NORMY zamiast przykładu

test('R6: start partii = dzień 1 z celem dnia; TV pokazuje numer dnia także wieczorem', () => {
  const s = scenario(2);
  assert.equal(s.g.phase.id, 'dzien');
  assert.equal(s.g.round, 1);
  assert.ok(s.g.vars.dayPlan > 0, 'plan dnia ustawiony');
  s.g.skip();
  assert.equal(s.g.phase.id, 'wieczor');
  const stats = { conns: 0, msgsIn: 0, msgsOut: 0, badMsgs: 0, tooFast: 0, tickMsMax: 0, uptimeS: 0 };
  assert.match(s.g.hostState(stats).hud.subtitle, /dzień 1\/4/);
});

test('R6: zero przykładu – tylko fazy i stacje NORMY, mapa i grafiki bez skrzynek, bez minigierki „klik”', () => {
  assert.deepEqual([...PHASE_IDS], ['lobby', 'dzien', 'wieczor', 'werdykt', 'wigilia']);
  assert.deepEqual([...STATION_TYPES], ['kopalnia', 'kotlownia', 'pakowalnia', 'stos', 'dacza', 'zaspa']);
  for (const k of ['rounds', 'roundSec', 'chestPoints', 'chestMinigameLevel']) assert.ok(!(k in BALANCE), `balance bez ${k}`);
  assert.equal(MAP.objects.filter((o) => o.type === 'skrzynka').length, 0, 'mapa zapasowa bez skrzynek');
  assert.ok(!fs.readFileSync(path.join(ROOT, 'public/assets/manifest.json'), 'utf8').includes('skrzynka'), 'manifest bez skrzynki');
  assert.ok(!fs.existsSync(path.join(ROOT, 'src/client/phone/minigames/klik.ts')), 'bez minigierki klik');
});

// ------------------------------------------------------------------ ikony pikselowe zamiast emoji: tokeny [[id]]

test('ikony: splitIcons dzieli tekst na kawałki tekstu i ikony', () => {
  assert.deepEqual(splitIcons(''), []);
  assert.deepEqual(splitIcons('bez ikon'), ['bez ikon']);
  assert.deepEqual(splitIcons('[[kilof]]'), [{ icon: 'kilof' }]);
  assert.deepEqual(splitIcons('dzień 2/4 · [[pogoda_mroz]] mróz'), ['dzień 2/4 · ', { icon: 'pogoda_mroz' }, ' mróz']);
  assert.deepEqual(splitIcons('[[ok]][[gwiazda]] brawo'), [{ icon: 'ok' }, { icon: 'gwiazda' }, ' brawo']);
  assert.deepEqual(splitIcons('a [[uwaga]]'), ['a ', { icon: 'uwaga' }]);
});

test('ikony: nieznany albo niepełny token zostaje tekstem', () => {
  assert.deepEqual(splitIcons('[[smok]] i [[ok]]'), ['[[smok]] i ', { icon: 'ok' }]);
  assert.deepEqual(splitIcons('[[Kilof]] [kilof] [[kilof] [[ ok ]]'), ['[[Kilof]] [kilof] [[kilof] [[ ok ]]']);
  assert.deepEqual(splitIcons('x [[nie]] [[znam]] y'), ['x [[nie]] [[znam]] y']);
  // wielokrotne wywołania nie psują się przez stan wyrażenia z flagą g
  for (let i = 0; i < 3; i++) assert.deepEqual(splitIcons('[[radio]] Partia'), [{ icon: 'radio' }, ' Partia']);
});

test('ikony: każde id ma token, stripIcons usuwa tylko znane tokeny', () => {
  for (const id of ICON_IDS) assert.deepEqual(splitIcons(icon(id)), [{ icon: id }], id);
  assert.equal(new Set(ICON_IDS).size, ICON_IDS.length, 'id bez powtórzeń');
  assert.equal(stripIcons('[[zaspa]] Zaspa na drodze [[smok]]'), 'Zaspa na drodze [[smok]]');
});

test('ikony: elf w minigierce ma nad głową ikonę kilofa (token), a nie emoji', () => {
  const s = scenario(2);
  const kop = s.g.objectsOfType('kopalnia')[0];
  assert.ok(kop, 'mapa zapasowa ma kopalnię');
  s.at(0, kop.id);
  s.act(0);
  const stats = { conns: 0, msgsIn: 0, msgsOut: 0, badMsgs: 0, tooFast: 0, tickMsMax: 0, uptimeS: 0 };
  const badge = s.g.hostState(stats).players.find((v) => v.id === s.p(0).id)?.badge;
  assert.equal(badge, '[[kilof]]');
  assert.deepEqual(splitIcons(badge ?? ''), [{ icon: 'kilof' }]);
});
