// Stacja „kotlownia” (S1): węgiel do kotła = ciepło w górę (maks.), ciepło cały czas spada (pogoda, lepszy piec).
import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameEvents } from '../src/server/game/events.ts';
import type { Game } from '../src/server/game/game.ts';
import { scenario } from './helpers.ts';
import { setWeather } from '../src/server/game/weather.ts';

const STATS = { conns: 0, msgsIn: 0, msgsOut: 0, badMsgs: 0, tooFast: 0, tickMsMax: 0, uptimeS: 0 };

/** Postaw kotłownię (2×2) na pierwszym wolnym miejscu – mapa zapasowa dostanie ją dopiero w R5. */
function placeKotlownia(g: Game, id = 'kotlownia1'): string {
  for (let y = 1; y < g.map.h - 2; y++) for (let x = 1; x < g.map.w - 2; x++) {
    if (g.addObject({ id, type: 'kotlownia', x, y, w: 2, h: 2, blocking: true })) return id;
  }
  throw new Error('brak miejsca na kotłownię');
}

/** Ciepło po `sec` sekundach gry od podanej wartości (bez dorzucania). */
function heatAfter(s: ReturnType<typeof scenario>, start: number, sec: number): number {
  s.g.vars.heat = start;
  s.run(sec * 1000);
  return s.g.vars.heat;
}

test('kotłownia: ciepło spada z czasem o heatDecayPerSec na sekundę', () => {
  const s = scenario(2);
  placeKotlownia(s.g);
  const b = s.g.balance;
  const heat = heatAfter(s, 50, 10);
  assert.ok(Math.abs(heat - (50 - 10 * b.heatDecayPerSec)) < 1e-6, `ciepło ${heat}`);
});

test('kotłownia: ciepło nie spada poniżej 0', () => {
  const s = scenario(2);
  placeKotlownia(s.g);
  assert.equal(heatAfter(s, 2, 10), 0);
});

test('kotłownia: dwie kotłownie na mapie nie przyspieszają spadku', () => {
  const s = scenario(2);
  placeKotlownia(s.g, 'kotlownia1');
  placeKotlownia(s.g, 'kotlownia2');
  const heat = heatAfter(s, 50, 10);
  assert.ok(Math.abs(heat - (50 - 10 * s.g.balance.heatDecayPerSec)) < 1e-6, `ciepło ${heat}`);
});

test('kotłownia: dorzucony węgiel podnosi ciepło, jest zdarzenie i statystyka', () => {
  const s = scenario(2);
  const id = placeKotlownia(s.g);
  const delivered: GameEvents['coal_delivered'][] = [];
  s.g.bus.on('coal_delivered', (e: GameEvents['coal_delivered']) => delivered.push(e));
  s.at(0, id);
  s.g.vars.heat = 30;
  s.p(0).carry = 'coal';
  assert.equal(s.g.actionLabel(s.p(0)), 'DORZUĆ WĘGIEL');
  assert.equal(s.act(0), 'station');
  assert.equal(s.p(0).carry, null, 'węgiel wrzucony do kotła');
  assert.equal(s.g.vars.heat, 30 + s.g.balance.heatPerCoal);
  assert.deepEqual(delivered, [{ pid: s.p(0).id, heat: 30 + s.g.balance.heatPerCoal }]);
  assert.equal(s.p(0).stats['coalDelivered'], 1);
});

test('kotłownia: ciepło nie przekracza maksimum', () => {
  const s = scenario(2);
  const id = placeKotlownia(s.g);
  s.at(0, id);
  s.g.vars.heat = s.g.balance.heatMax - 5;
  s.p(0).carry = 'coal';
  s.act(0);
  assert.equal(s.g.vars.heat, s.g.balance.heatMax);
});

test('kotłownia: bez węgla AKCJA nic nie robi (puste ręce, prezent)', () => {
  const s = scenario(2);
  const id = placeKotlownia(s.g);
  const blocked: string[] = [];
  s.g.bus.on('blocked', (e: GameEvents['blocked']) => blocked.push(e.reason));
  s.at(0, id);
  s.g.vars.heat = 40;
  assert.equal(s.g.actionLabel(s.p(0)), null);
  s.act(0);
  s.p(0).carry = 'gift';
  assert.equal(s.g.actionLabel(s.p(0)), null);
  s.act(0);
  assert.equal(s.p(0).carry, 'gift', 'prezent zostaje w rękach');
  assert.equal(s.g.vars.heat, 40);
  assert.equal(blocked.length, 2);
});

test('kotłownia: mróz przyspiesza spadek (×1,5), odwilż spowalnia (×0,6) – pogoda ustawiona przez weather.ts', () => {
  const b = scenario(2).g.balance;
  const drop = (weather: 'mroz' | 'odwilz' | null, piec = false): number => {
    const s = scenario(2);
    placeKotlownia(s.g);
    setWeather(s.g, weather);
    if (piec) s.g.vars.upgrades['piec'] = 1;
    return 80 - heatAfter(s, 80, 10);
  };
  const normal = drop(null);
  assert.ok(Math.abs(normal - 10 * b.heatDecayPerSec) < 1e-6, 'bez pogody');
  assert.equal(b.mrozHeatDecayMult, 1.5);
  assert.equal(b.odwilzHeatDecayMult, 0.6);
  assert.equal(b.upgradePiecDecayMult, 0.75);
  assert.ok(Math.abs(drop('mroz') - normal * 1.5) < 1e-6, 'mróz');
  assert.ok(Math.abs(drop('odwilz') - normal * 0.6) < 1e-6, 'odwilż');
  assert.ok(Math.abs(drop('mroz', true) - normal * 1.5 * 0.75) < 1e-6, 'mróz + lepszy piec');
});

test('kotłownia: mnożnik pogody tylko z g.modifiers.heatDecayMult (jedno źródło, bez podwójnego liczenia)', () => {
  const s = scenario(2);
  placeKotlownia(s.g);
  s.g.vars.weather = 'mroz'; // samo id pogody bez mnożnika nic nie zmienia – mnożnik ustawia weather.ts
  s.g.modifiers.heatDecayMult = 2;
  const drop = 80 - heatAfter(s, 80, 10);
  assert.ok(Math.abs(drop - 10 * s.g.balance.heatDecayPerSec * 2) < 1e-6, `spadek ${drop}`);
});

test('kotłownia: lepszy piec spowalnia spadek ciepła', () => {
  const s = scenario(2);
  placeKotlownia(s.g);
  s.g.vars.upgrades['piec'] = 1;
  const drop = 80 - heatAfter(s, 80, 10);
  assert.ok(Math.abs(drop - 10 * s.g.balance.heatDecayPerSec * s.g.balance.upgradePiecDecayMult) < 1e-6, `spadek ${drop}`);
});

test('kotłownia: ekran gry pokazuje pasek ciepła', () => {
  const s = scenario(2);
  const id = placeKotlownia(s.g);
  s.g.vars.heat = 42;
  const bar = s.g.hostState(STATS).overlays.find((o) => o.id === id)?.bar;
  assert.ok(bar, 'pasek ciepła');
  assert.equal(bar.value, 42);
  assert.equal(bar.max, s.g.balance.heatMax);
});
