// Pogoda dnia (docs/PROJEKT.md §7): mróz, zamieć, odwilż – mnożniki, efekt na TV, pęknięty lód, karty dla Ludu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP, scenario } from './helpers.ts';
import type { Game } from '../src/server/game/game.ts';
import type { GameEvents } from '../src/server/game/events.ts';
import { WEATHER_IDS } from '../src/server/game/ids.ts';
import { checkReachability } from '../src/server/game/map.ts';
import { drawWeatherCards, pickRandomWeather, setWeather, startDayWeather, weatherCard } from '../src/server/game/weather.ts';
import type { MapData } from '../src/shared/map.ts';

const NET = { conns: 0, msgsIn: 0, msgsOut: 0, badMsgs: 0, tooFast: 0, tickMsMax: 0, uptimeS: 0 };
const tv = (g: Game) => g.hostState(NET);

/** Mapa zapasowa z jeziorem 3×2 (pola x 4–6, y 9–10). */
const LAKE_MAP: MapData = {
  ...MAP,
  ground: MAP.ground.map((row, y) => (y === 9 || y === 10 ? `${row.slice(0, 4)}___${row.slice(7)}` : row)),
};
const lakeTiles = (map: MapData): string[] => map.ground.flatMap((row, y) => [...row].flatMap((ch, x) => (ch === '_' ? [`${x},${y}`] : [])));

/** Nowy dzień z pogodą wybraną na wieczór (null = brak wyboru Ludu). */
function day(g: Game, n: number, next: string | null) {
  g.round = n;
  g.vars.nextWeather = next;
  const events: GameEvents['weather_set'][] = [];
  let listening = true;
  g.bus.on('weather_set', (e) => { if (listening) events.push(e); });
  const id = startDayWeather(g);
  listening = false;
  return { id, events };
}

test('pogoda: dzień 1 zawsze spokojny, bez mnożników i bez efektu na TV', () => {
  const s = scenario(2);
  const { id, events } = day(s.g, 1, 'mroz');
  assert.equal(id, null);
  assert.equal(s.g.vars.weather, null);
  assert.deepEqual(s.g.modifiers, { moveCooldownMult: 1, heatDecayMult: 1, weatherFx: 'none' });
  assert.equal(tv(s.g).weatherFx, 'none');
  assert.ok(!tv(s.g).toasts.some((t) => t.text.startsWith('Radio:')), 'brak komunikatu o pogodzie');
  assert.deepEqual(events, [{ day: 1, weather: null, by: 'los', cracked: 0 }]);
});

test('pogoda: mróz – ciepło spada 1,5× szybciej, szron na TV, komunikat radia', () => {
  const s = scenario(2);
  const { id, events } = day(s.g, 2, 'mroz');
  assert.equal(id, 'mroz');
  assert.equal(s.g.vars.weather, 'mroz');
  assert.equal(s.g.vars.nextWeather, null, 'wybór Ludu zużyty');
  assert.equal(s.g.modifiers.heatDecayMult, s.g.balance.mrozHeatDecayMult);
  assert.equal(s.g.modifiers.moveCooldownMult, 1, 'mróz nie spowalnia elfów');
  assert.equal(tv(s.g).weatherFx, 'frost');
  assert.match(tv(s.g).toasts.at(-1)?.text ?? '', /MRÓZ.*1,5× szybciej/);
  assert.deepEqual(events, [{ day: 2, weather: 'mroz', by: 'lud', cracked: 0 }]);
});

test('pogoda: zamieć – elfy chodzą o 40% wolniej, śnieżyca na TV', () => {
  const s = scenario(2);
  day(s.g, 2, 'zamiec');
  assert.equal(s.g.modifiers.moveCooldownMult, s.g.balance.zamiecMoveCooldownMult);
  assert.equal(s.g.modifiers.heatDecayMult, 1, 'zamieć nie zmienia ciepła');
  assert.equal(tv(s.g).weatherFx, 'blizzard');
  // Krok po zwykłym odstępie jest „za szybki”, po odstępie ×1,4 przechodzi.
  const p = s.p(0);
  p.x = 0; p.y = 5; p.lastMoveAt = 0;
  assert.equal(s.g.move(s.tokens[0]!, 'right'), 'moved');
  const base = s.g.balance.moveCooldownMs;
  s.clock.t += base;
  assert.equal(s.g.move(s.tokens[0]!, 'right'), 'too_fast');
  s.clock.t += Math.ceil(base * s.g.balance.zamiecMoveCooldownMult) - base;
  assert.equal(s.g.move(s.tokens[0]!, 'right'), 'moved');
});

test('pogoda: odwilż – ciepło spada wolniej, 3–5 pól jeziora pęka i jest nieprzechodnie; rano zamarza', () => {
  const s = scenario(2, LAKE_MAP);
  const lake = lakeTiles(LAKE_MAP);
  const { events } = day(s.g, 2, 'odwilz');
  assert.equal(s.g.modifiers.heatDecayMult, s.g.balance.odwilzHeatDecayMult);
  assert.equal(tv(s.g).weatherFx, 'thaw');
  const cracked = tv(s.g).dynamicTiles.filter(([, , sprite]) => sprite === 'ground.przerebel');
  const [min, max] = s.g.balance.odwilzCrackTiles;
  assert.ok(cracked.length >= min && cracked.length <= max, `pękło ${cracked.length} pól`);
  assert.equal(events[0]?.cracked, cracked.length);
  for (const [x, y] of cracked) {
    assert.ok(lake.includes(`${x},${y}`), `(${x},${y}) to lód jeziora`);
    assert.equal(s.g.isFree(x, y), false, `(${x},${y}) nieprzechodnie`);
  }
  // Elf nie wejdzie na przerębel.
  const [cx, cy] = cracked[0]!;
  const p = s.p(0);
  p.x = cx - 1; p.y = cy;
  if (!s.g.isFree(p.x, p.y, s.tokens[0])) { p.x = cx + 1; }
  const dir = p.x < cx ? 'right' : 'left';
  assert.equal(s.move(0, dir), 'bump');
  assert.match(tv(s.g).toasts.at(-1)?.text ?? '', /ODWILŻ/);

  // Następny dzień (mróz): przerębel zamarza, lód znów przechodni.
  day(s.g, 3, 'mroz');
  assert.equal(tv(s.g).dynamicTiles.length, 0);
  for (const [x, y] of cracked) assert.equal(s.g.isFree(x, y), true, `(${x},${y}) zamarzło`);
  assert.equal(s.g.modifiers.heatDecayMult, s.g.balance.mrozHeatDecayMult, 'mnożniki wczorajszej pogody znikają');
});

test('pogoda: odwilż nie odcina elfów od budynków (jedyne przejście po lodzie nie pęka)', () => {
  // Ściana skał z jednym przejściem po lodzie (3,2); po lewej elfy i lód do pękania, po prawej stos.
  const map: MapData = {
    w: 8, h: 5,
    ground: ['__.#....', '__.#....', '__._....', '__.#....', '__.#....'],
    objects: [{ id: 'stos', type: 'stos', x: 6, y: 2, w: 1, h: 1, blocking: true }],
    spawns: [[2, 1], [2, 3]],
  };
  assert.deepEqual(checkReachability(map), []);
  const s = scenario(2, map);
  for (let d = 0; d < 30; d++) {
    day(s.g, 2 + (d % 3), 'odwilz');
    assert.equal(s.g.isFree(3, 2), true, `przejście całe (próba ${d})`);
    assert.ok(s.g.vars.crackedIce.length >= 3, 'reszta lodu pęka');
  }
});

test('pogoda: karty dla Ludu – 2 różne, wszystkie pogody się trafiają; losowy wybór bez powtórki z rzędu', () => {
  const s = scenario(2);
  const seen = new Set<string>();
  for (let i = 0; i < 60; i++) {
    const cards = drawWeatherCards(s.g);
    assert.equal(cards.length, s.g.balance.weatherCards);
    assert.equal(new Set(cards).size, cards.length, 'karty bez powtórki');
    for (const c of cards) { assert.ok(WEATHER_IDS.includes(c)); seen.add(c); }
    s.g.vars.weather = cards[0]!;
    assert.notEqual(pickRandomWeather(s.g, cards), cards[0], 'nie ta sama pogoda dwa dni z rzędu');
  }
  assert.deepEqual([...seen].sort(), [...WEATHER_IDS].sort());
  assert.match(weatherCard(s.g, 'odwilz').title, /ODWILŻ/);
  assert.match(weatherCard(s.g, 'zamiec').desc, /40% wolniej/);
});

test('pogoda: bez wyboru Ludu od dnia 2 losowa, inna niż wczoraj; nieznane id = losowa', () => {
  const s = scenario(2);
  let prev: string | null = null;
  for (let d = 2; d < 40; d++) {
    const { id, events } = day(s.g, d, d % 5 === 0 ? 'nieznana' : null);
    assert.ok(id !== null && WEATHER_IDS.includes(id));
    assert.equal(events[0]?.by, 'los', 'pogoda wylosowana, nie wybrana przez Lud');
    assert.notEqual(id, prev, `dzień ${d}: bez powtórki`);
    prev = id;
  }
});

test('pogoda: nowa partia i lobby czyszczą pogodę i przerębel', () => {
  const s = scenario(2, LAKE_MAP);
  setWeather(s.g, 'odwilz');
  assert.ok(tv(s.g).dynamicTiles.length > 0);
  s.g.toLobby();
  assert.equal(tv(s.g).weatherFx, 'none');
  assert.equal(tv(s.g).dynamicTiles.length, 0);
  assert.equal(s.g.vars.weather, null);
  assert.deepEqual(s.g.vars.crackedIce, []);
  for (const t of lakeTiles(LAKE_MAP)) { const [x, y] = t.split(',').map(Number) as [number, number]; assert.equal(s.g.isFree(x, y), true); }
});

test('pogoda: odwilż nie topi lodu pod elfem, który na nim stoi', () => {
  const s = scenario(2, LAKE_MAP);
  const p = s.p(0);
  p.x = 5; p.y = 9;
  for (let d = 0; d < 30; d++) {
    day(s.g, 2 + (d % 3), 'odwilz');
    assert.ok(!s.g.vars.crackedIce.some(([x, y]) => x === 5 && y === 9), `próba ${d}: pole elfa całe`);
    assert.equal(s.g.isFree(5, 9, s.tokens[0]), true);
  }
});

test('ikony: teksty pogody i utrudnień używają znaczników [[id]] zamiast emoji', async () => {
  const src = (await import('node:fs')).readFileSync;
  const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const f of ['src/server/game/weather.ts', 'src/server/game/hazards.ts']) {
    const text = src(f, 'utf8');
    assert.ok(!emoji.test(text), `${f} nie ma emoji`);
    assert.match(text, /\[\[[a-z_]+\]\]/, `${f} ma znaczniki ikon`);
  }
});
