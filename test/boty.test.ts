// Boty grające w NORMĘ (Q2): węgiel → kotłownia, prezent → stos / dacza, kupka → podnieś, mało ciepła → kopalnia, zaspa → odkop.
// Stacje kotłowni, stosu, pakowalni i zaspy powstają w osobnych PR-ach, więc testy podstawiają ATRAPY z tym samym
// kontraktem (podpis AKCJI + skutek w g.vars / p.carry). Bot nie importuje stacji – patrzy tylko na stan publiczny.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/server/game/game.ts';
import { addBot } from '../src/server/game/bots.ts';
import { BALANCE, type Balance } from '../src/server/game/balance.ts';
import { STATIONS } from '../src/server/game/stations/index.ts';
import type { StationType } from '../src/server/game/ids.ts';
import type { Player, StationDef } from '../src/server/game/types.ts';
import type { MapData } from '../src/shared/map.ts';
import { MAP } from './helpers.ts';

const registry = STATIONS as Record<StationType, StationDef>;

const kotlownia: StationDef = {
  type: 'kotlownia',
  label: (_g, p) => (p.carry === 'coal' ? 'DORZUĆ WĘGIEL' : null),
  action(g, p) {
    if (p.carry !== 'coal') return;
    p.carry = null;
    g.vars.heat = Math.min(g.balance.heatMax, g.vars.heat + g.balance.heatPerCoal);
    g.stat(p, 'coalDelivered');
  },
};
const stos: StationDef = {
  type: 'stos',
  label: (_g, p) => (p.carry === 'gift' ? 'NA STOS' : null),
  action(g, p) {
    if (p.carry !== 'gift') return;
    p.carry = null;
    g.vars.stack++;
  },
};
const pakowalnia: StationDef = {
  type: 'pakowalnia',
  label: (g, p) => (!p.carry && g.vars.pile > 0 ? 'PODNIEŚ PREZENT' : null),
  action(g, p) {
    if (p.carry || g.vars.pile <= 0) return;
    g.vars.pile--;
    p.carry = 'gift';
  },
};
const zaspaDigs = new Map<string, number>();
const zaspa: StationDef = {
  type: 'zaspa',
  label: () => 'ODKOP',
  action(g, _p, obj) {
    const n = (zaspaDigs.get(obj.id) ?? 0) + 1;
    zaspaDigs.set(obj.id, n);
    if (n >= g.balance.zaspaDigs) g.removeObject(obj.id);
  },
};

/** Podstaw atrapy stacji na czas fn (potem przywróć rejestr). */
function withStations<T>(defs: StationDef[], fn: () => T): T {
  const saved = defs.map((d) => [d.type, registry[d.type]] as const);
  for (const d of defs) registry[d.type] = d;
  try { return fn(); } finally { for (const [type, def] of saved) registry[type] = def; }
}

/** Math.random z seedem (jak tools/sim.ts): boty losują przez Math.random. */
function seeded<T>(seed: number, fn: () => T): T {
  const orig = Math.random;
  let s = seed >>> 0;
  Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  try { return fn(); } finally { Math.random = orig; }
}

/** Partia samych botów po starcie, z udawanym zegarem. */
function botGame(opts: { bots?: number; map?: MapData; balance?: Partial<Balance> } = {}) {
  let t = 1_000_000;
  const errors: string[] = [];
  const g = new Game({
    map: opts.map ?? MAP, now: () => t, seed: 11,
    balance: { ...BALANCE, ...opts.balance },
    onError: (e, where) => errors.push(`${where}: ${e instanceof Error ? e.message : String(e)}`),
  });
  const bots: Player[] = [];
  for (let i = 0; i < (opts.bots ?? 2); i++) {
    const r = addBot(g);
    if ('error' in r) throw new Error(r.error);
    bots.push(r.player);
  }
  const err = g.start();
  if (err) throw new Error(err);
  /** Przewiń czas gry (takty po 50 ms); stop = warunek wcześniejszego końca. */
  const run = (ms: number, stop?: () => boolean): void => {
    for (let dt = 0; dt < ms; dt += 50) { t += 50; g.tick(); if (stop?.()) return; }
  };
  return { g, bots, errors, run };
}

test('boty: węgiel niosą do kotłowni i dorzucają', () => {
  withStations([kotlownia], () => seeded(1, () => {
    const { g, bots, errors, run } = botGame();
    g.vars.heat = 10;
    for (const b of bots) b.carry = 'coal';
    run(30_000, () => bots.every((b) => (b.stats['coalDelivered'] ?? 0) > 0));
    assert.deepEqual(errors, []);
    for (const b of bots) assert.equal(b.stats['coalDelivered'], 1, `${b.nick} dorzucił węgiel`);
    assert.ok(g.vars.heat >= 10 + 2 * g.balance.heatPerCoal - 1, `ciepło wzrosło (${g.vars.heat})`);
  }));
});

test('boty: prezent na stos, a przy botStashChance = 1 do własnej daczy', () => {
  withStations([stos], () => seeded(2, () => {
    const { g, bots, errors, run } = botGame({ balance: { botStashChance: 0 } });
    for (const b of bots) b.carry = 'gift';
    run(30_000, () => g.vars.stack >= 2);
    assert.deepEqual(errors, []);
    assert.equal(g.vars.stack, 2, 'oba prezenty na stosie');
    assert.equal(bots.reduce((a, b) => a + b.vars.sack, 0), 0, 'nic w workach');
  }));
  withStations([stos], () => seeded(3, () => {
    const { g, bots, errors, run } = botGame({ balance: { botStashChance: 1 } });
    for (const b of bots) b.carry = 'gift';
    run(30_000, () => bots.every((b) => b.vars.sack > 0));
    assert.deepEqual(errors, []);
    for (const b of bots) assert.equal(b.vars.sack, 1, `${b.nick} schował prezent do swojej daczy`);
    assert.equal(g.vars.stack, 0);
  }));
});

test('boty: z pustymi rękami biorą prezenty z kupki i niosą na stos', () => {
  withStations([stos, pakowalnia, kotlownia], () => seeded(4, () => {
    const { g, errors, run } = botGame({ balance: { botStashChance: 0 } });
    g.vars.heat = g.balance.heatMax;
    g.vars.pile = 3;
    run(40_000, () => g.vars.stack >= 3);
    assert.deepEqual(errors, []);
    assert.equal(g.vars.pile, 0);
    assert.equal(g.vars.stack, 3);
  }));
});

test('boty: mało ciepła = najpierw kopalnia, nawet gdy jest kupka', () => {
  withStations([stos, pakowalnia, kotlownia], () => seeded(5, () => {
    const { g, errors, run } = botGame();
    g.vars.heat = 5;
    g.vars.pile = 4;
    const started: string[] = [];
    g.bus.on('minigame_start', (e) => started.push(e.station));
    run(20_000, () => started.length >= 2);
    assert.deepEqual(errors, []);
    assert.deepEqual(started, ['kopalnia', 'kopalnia'], 'oba boty poszły kopać');
    assert.equal(g.vars.pile, 4, 'kupka nietknięta');
  }));
});

test('boty: odkopują zaspę, która zasypała jedyną drogę', () => {
  const map: MapData = {
    w: 8, h: 4,
    // Jedyna droga: korytarz w wierszu 1 (zaspa na x = 3); przy kotłowni jest miejsce dla obu elfów.
    ground: ['#####...', '........', '#####...', '########'],
    objects: [{ id: 'kotlownia', type: 'kotlownia', x: 7, y: 1, w: 1, h: 1, blocking: true }],
    spawns: [[0, 1], [1, 1]],
  };
  withStations([kotlownia, zaspa], () => seeded(6, () => {
    const { g, bots, errors, run } = botGame({ map });
    assert.ok(g.addObject({ id: 'zaspa1', type: 'zaspa', x: 3, y: 1, w: 1, h: 1, blocking: true }));
    for (const b of bots) b.carry = 'coal';
    run(30_000, () => bots.every((b) => (b.stats['coalDelivered'] ?? 0) > 0));
    assert.deepEqual(errors, []);
    assert.equal(g.objectById('zaspa1'), null, 'zaspa odkopana');
    for (const b of bots) assert.equal(b.stats['coalDelivered'], 1, `${b.nick} doniósł węgiel`);
  }));
});

test('boty: brak stacji na mapie albo zaślepka = bez błędów, partia dochodzi do końca', () => {
  // Mapa bez kotłowni, stosu i pakowalni; reszta stacji to to, co jest na main (część to zaślepki).
  const map: MapData = { ...MAP, objects: MAP.objects.filter((o) => !['kotlownia', 'stos', 'pakowalnia'].includes(o.type)) };
  seeded(7, () => {
    const { g, bots, errors, run } = botGame({ map, bots: 3 });
    bots[0]!.carry = 'coal';
    bots[1]!.carry = 'gift';
    const start = bots.map((b) => `${b.x},${b.y}`);
    run(10_000);
    assert.notDeepEqual(bots.map((b) => `${b.x},${b.y}`), start, 'boty się ruszają (błąkają)');
    run(30 * 60_000, () => g.phase.id === 'wigilia');
    assert.deepEqual(errors, []);
    assert.equal(g.phase.id, 'wigilia');
  });
});

test('boty: ta sama partia z tym samym seedem = ten sam przebieg', () => {
  const play = () => withStations([stos, pakowalnia, kotlownia], () => seeded(8, () => {
    const { g, bots, errors, run } = botGame({ bots: 4 });
    g.vars.pile = 5;
    run(45_000);
    assert.deepEqual(errors, []);
    return { stack: g.vars.stack, snap: JSON.stringify({ vars: g.vars, bots: bots.map((b) => [b.x, b.y, b.carry, b.score, b.vars.sack, b.stats]) }) };
  }));
  const a = play();
  assert.equal(play().snap, a.snap);
  assert.ok(a.stack > 0, 'boty coś zrobiły');
});
