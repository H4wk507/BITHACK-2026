// Faza „dzien” (F1 + F2): przebieg dnia, cel dnia wg liczby elfów, HUD z kreskami, nagłówek telefonu, puste ręce na koniec dnia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { scenario } from './helpers.ts';
import type { GameEvents } from '../src/server/game/events.ts';

/**
 * Gra po starcie (lobby → dzień 1), cofnięta przed dzień 1: zerujemy licznik dni, żeby każdy test
 * sam wchodził w dzień (s.phase('dzien')) i sprawdzał enter() od początku.
 */
function norma(elves: number) {
  const s = scenario(elves);
  s.g.round = 0;
  return s;
}

// PROJEKT.md §5.2: [plan, górna kreska] dla dni 1–4; inna liczba elfów = × goalScale w górę.
const EXPECTED: Record<number, [number, number][]> = {
  2: [[8, 12], [10, 13], [11, 15], [12, 16]],
  3: [[10, 15], [12, 16], [13, 18], [15, 19]],
  4: [[10, 15], [12, 16], [13, 18], [15, 20]],
};

for (const elves of [2, 3, 4]) {
  test(`dzień: cel dnia (PLAN / górna kreska) dla ${elves} elfów, dni 1–4`, () => {
    const s = norma(elves);
    for (let day = 1; day <= 4; day++) {
      s.phase('dzien');
      assert.equal(s.g.round, day, 'numer dnia');
      assert.deepEqual([s.g.vars.dayPlan, s.g.vars.dayUpper], EXPECTED[elves]?.[day - 1], `dzień ${day}`);
    }
  });
}

test('dzień: start dnia = dzień++, pusty stos, wyzerowane „schowane dziś”, komunikat, ruch i akcja', () => {
  const s = norma(2);
  const toasts: string[] = [];
  s.g.bus.on('toast', (e: GameEvents['toast']) => toasts.push(e.text));
  s.g.vars.stack = 7;
  s.p(0).vars.stashedToday = 2;
  s.phase('dzien');
  assert.equal(s.g.round, 1);
  assert.equal(s.g.vars.stack, 0);
  assert.equal(s.p(0).vars.stashedToday, 0);
  assert.ok(toasts.some((t) => t.includes('Dzień 1/4')), `komunikat: ${toasts.join(' | ')}`);
  const ph = s.g.currentPhase();
  assert.ok(ph.allowMove && ph.allowAction);
  assert.equal(ph.durationMs(s.g), s.g.balance.daySec * 1000);
  assert.equal(ph.next(s.g), 'wieczor');
});

test('dzień: HUD – podtytuł, pasek celu z kreskami PLAN i ULEPSZENIE, ciepło', () => {
  const s = norma(4);
  s.phase('dzien');
  s.g.vars.stack = 4;
  const hud = s.g.currentPhase().hud?.(s.g);
  assert.ok(hud);
  assert.equal(hud.progress, '1/4');
  const [goal, heat] = hud.meters;
  assert.ok(goal && heat);
  assert.equal(goal.value, 4);
  assert.equal(goal.max, 15);
  assert.equal(goal.text, '4/10 [[prezent]]', 'liczba celu z ikoną prezentu po prawej');
  assert.deepEqual(goal.marks, [{ at: 10, label: 'NORMA' }, { at: 15, label: 'PONAD NORMĘ', reached: false }]);
  assert.equal(heat.label, 'CIEPŁO');
  assert.equal(heat.value, s.g.vars.heat);
  assert.equal(heat.max, s.g.balance.heatMax);
});

test('dzień 4: kreska „PONAD NORMĘ” daje Premię (nagroda w nazwie miernika)', () => {
  const s = norma(3);
  for (let i = 0; i < 4; i++) s.phase('dzien');
  const hud = s.g.currentPhase().hud?.(s.g);
  assert.equal(hud?.progress, '4/4');
  assert.deepEqual(hud?.meters[0]?.marks, [{ at: 15, label: 'NORMA' }, { at: 19, label: 'PONAD NORMĘ', reached: false }]);
  assert.equal(hud?.meters[0]?.label, 'CEL DNIA · ponad normę: Premia Mikołaja');
});

test('dzień: nagłówek telefonu – co niesiesz · twoje prezenty · cel', () => {
  const s = norma(2);
  s.phase('dzien');
  s.p(0).carry = 'gift';
  s.p(0).vars.sack = 3;
  s.g.vars.stack = 2;
  const ph = s.g.currentPhase();
  assert.equal(ph.phoneInfo?.(s.g, s.p(0)), 'niesiesz: prezent · twoje prezenty 3 · cel 2/8');
  assert.equal(ph.phoneInfo?.(s.g, s.p(1)), 'puste ręce · twoje prezenty 0 · cel 2/8');
});

test('dzień: koniec dnia (po czasie) czyści ręce, kupka zostaje', () => {
  const s = norma(2);
  s.phase('dzien');
  s.p(0).carry = 'coal';
  s.p(1).carry = 'gift';
  s.g.vars.pile = 3;
  s.run(s.g.balance.daySec * 1000 + 100);
  assert.equal(s.g.phase.id, 'wieczor');
  assert.equal(s.p(0).carry, null);
  assert.equal(s.p(1).carry, null);
  assert.ok(s.g.vars.pile >= 3, 'kupka przy pakowalni zostaje na jutro');
});

test('dzień: pogoda startuje na początku dnia – dzień 1 spokojny, potem wybór Ludu albo losowo', () => {
  const s = norma(2);
  const events: GameEvents['weather_set'][] = [];
  s.g.bus.on('weather_set', (e: GameEvents['weather_set']) => events.push(e));

  // Dzień 1: spokojnie, nawet gdy ktoś coś wybrał.
  s.g.vars.nextWeather = 'mroz';
  s.phase('dzien');
  assert.equal(s.g.vars.weather, null);
  assert.equal(s.g.modifiers.weatherFx, 'none');
  assert.equal(s.g.modifiers.heatDecayMult, 1);
  assert.deepEqual(events.map((e) => [e.day, e.weather]), [[1, null]]);

  // Dzień 2: wybór Ludu z wieczora obowiązuje (mróz = szybszy spadek ciepła, szron na TV).
  s.g.vars.nextWeather = 'mroz';
  s.phase('dzien');
  assert.equal(s.g.vars.weather, 'mroz');
  assert.equal(s.g.vars.nextWeather, null, 'wybór zużyty');
  assert.equal(s.g.modifiers.heatDecayMult, s.g.balance.mrozHeatDecayMult);
  assert.equal(s.g.modifiers.weatherFx, 'frost');
  assert.deepEqual(events.at(-1), { day: 2, weather: 'mroz', by: 'lud', cracked: 0 });

  // Dzień 3 bez wyboru: jakaś pogoda losowo, inna niż wczoraj.
  s.phase('dzien');
  assert.ok(s.g.vars.weather !== null && s.g.vars.weather !== 'mroz', `pogoda dnia 3: ${s.g.vars.weather}`);
  assert.equal(events.at(-1)?.day, 3);
  assert.equal(events.at(-1)?.by, 'los');
  assert.notEqual(s.g.modifiers.weatherFx, 'none');
});

test('dzień: utrudnienia dnia – w prawdziwym dniu 3 ruszają oba zaplanowane, z radiem, a koniec dnia je sprząta', () => {
  const s = norma(2);
  const starts: string[] = [];
  const toasts: string[] = [];
  s.g.bus.on('hazard_start', (e: GameEvents['hazard_start']) => starts.push(e.hazard));
  s.g.bus.on('toast', (e: GameEvents['toast']) => toasts.push(e.text));

  // Dzień 1 i 2 przechodzą normalnie; nikt nie woła installHazards poza fazą „dzien”.
  for (let day = 1; day <= 3; day++) s.phase('dzien');
  assert.equal(s.g.round, 3);
  const plan = s.g.vars.hazardPlan.map((h) => h.hazard);
  assert.equal(plan.length, s.g.balance.hazardsByDay[2], 'plan dnia 3');
  const before = starts.length;

  s.run(s.g.balance.hazardWindowSec[1] * 1000 + 1000);
  assert.deepEqual(starts.slice(before).sort(), [...plan].sort(), 'wszystkie zaplanowane utrudnienia ruszyły');
  assert.ok(toasts.some((t) => t.startsWith('Radio:')), `komunikat radia: ${toasts.join(' | ')}`);

  // Koniec dnia (wieczór albo – gdy elfy nic nie robią i zamarzły – inna faza) sprząta utrudnienia.
  s.run(s.g.balance.daySec * 1000);
  assert.notEqual(s.g.phase.id, 'dzien');
  assert.deepEqual(s.g.vars.hazardActive, []);
  assert.deepEqual(s.g.vars.slizgawica, []);
});
