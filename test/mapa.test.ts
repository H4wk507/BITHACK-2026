// Testy obszaru mapa: mapa zapasowa NORMY (content/map.json, docs/PLAN-PRACY.md R5) i generator (B1).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { checkReachability, generateMap, loadMapFile, MAX_GEN_ATTEMPTS } from '../src/server/game/map.ts';
import { MAP_TEMPLATES, MIN_ICE, mapTemplate, tryGenerateMap, type MapTemplate } from '../src/server/game/mapgen.ts';
import { MapDataSchema, type MapData, type MapObject } from '../src/shared/map.ts';
import { ROOT } from './helpers.ts';

const map = loadMapFile(path.join(ROOT, 'content/map.json'));

test('R5: mapa zapasowa 14×14 wczytuje się i z każdego startu dojdziesz do każdej stacji', () => {
  assert.equal(map.w, 14);
  assert.equal(map.h, 14);
  assert.deepEqual(checkReachability(map), []);
});

test('R5: każda stacja NORMY stoi na mapie dokładnie raz, stos 2×2', () => {
  for (const type of ['kopalnia', 'kotlownia', 'pakowalnia', 'stos']) {
    assert.equal(map.objects.filter((o) => o.type === type).length, 1, `stacja ${type}`);
  }
  const stos = map.objects.find((o) => o.type === 'stos');
  assert.equal(stos?.w, 2);
  assert.equal(stos?.h, 2);
  assert.ok(map.objects.some((o) => o.type === 'tree'), 'są drzewa');
});

test('R5: 4 dacze ze slotami 0–3, każda w innym rogu mapy', () => {
  const dachas = map.objects.filter((o) => o.type === 'dacza');
  assert.deepEqual(dachas.map((d) => d.slot).sort(), [0, 1, 2, 3]);
  const corners = new Set(dachas.map((d) => `${d.x < map.w / 2 ? 'L' : 'P'}${d.y < map.h / 2 ? 'G' : 'D'}`));
  assert.equal(corners.size, 4, 'po jednej daczy w każdym rogu');
  for (const d of dachas) {
    const nearX = d.x <= 1 || d.x >= map.w - 2;
    const nearY = d.y <= 1 || d.y >= map.h - 2;
    assert.ok(nearX && nearY, `dacza ${d.id} (${d.x},${d.y}) przy rogu`);
  }
});

// ── B1: generator losowej mapy ──────────────────────────────────────────────

const SEEDS = Array.from({ length: 200 }, (_, i) => i * 7919 + 1);
const isFallback = (m: MapData): boolean => m === map;
const thaw = (m: MapData): MapData => ({ ...m, ground: m.ground.map((r) => r.replaceAll('_', '~')) });

// Czas generatora mierzymy czasem CPU procesu (process.cpuUsage), a nie zegarem ściennym. Testy idą równolegle
// (node --test, kilku agentów, CI), więc zegar ścienny liczy też czas, w którym system dał rdzeń innemu procesowi –
// pod obciążeniem pojedyncze mapy „trwały” 21–43 ms, choć generator robi tę samą pracę (~1 ms).
// Pomiar na 8 rdzeniach przy 24 procesach mielących CPU: ścienny max ~95 ms, CPU max ~17 ms, mediana CPU ~1,6 ms.
// Czas CPU też trochę pływa (wątki GC i JIT V8 liczą się do procesu), dlatego:
//  - mediana i p90 ze wszystkich 200 seedów – łapią realne spowolnienie całego generatora (dziś ~1 ms / ~2 ms),
//  - twardy limit z PLAN-PRACY B1 (< 20 ms KAŻDA mapa) zostaje: seed ponad limit mierzymy jeszcze 2 razy i bierzemy
//    najlepszy wynik – patologiczny seed (np. dużo ponowień) jest wolny za każdym razem, szum nie.
const MS_LIMIT = 20;
const MS_MEDIAN = 5;
const MS_P90 = 10;
const cpuMs = (fn: () => void): number => {
  const c0 = process.cpuUsage();
  fn();
  const d = process.cpuUsage(c0);
  return (d.user + d.system) / 1000;
};
const quantile = (sorted: number[], p: number): number => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? NaN;

test('B1: 200 seedów = 200 poprawnych, osiągalnych map, każda < 20 ms czasu CPU (mediana < 5 ms, p90 < 10 ms)', () => {
  generateMap(0, map); // rozgrzewka JIT
  const times: number[] = [];
  for (const seed of SEEDS) {
    let m = map;
    let ms = cpuMs(() => { m = generateMap(seed, map); });
    times.push(ms);
    for (let i = 0; i < 2 && ms >= MS_LIMIT; i++) ms = Math.min(ms, cpuMs(() => { m = generateMap(seed, map); }));
    assert.ok(ms < MS_LIMIT, `seed ${seed}: ${ms.toFixed(1)} ms CPU (najlepszy z 3 pomiarów)`);
    assert.ok(!isFallback(m), `seed ${seed}: generator oddał mapę zapasową`);
    assert.ok(MapDataSchema.safeParse(m).success, `seed ${seed}: schemat`);
    assert.equal(m.w, 14);
    assert.equal(m.h, 14);
    assert.deepEqual(checkReachability(m), [], `seed ${seed}`);
    // odwilż zamienia lód w przerębel – budynki dalej muszą być osiągalne
    assert.deepEqual(checkReachability(thaw(m)), [], `seed ${seed} po odwilży`);
  }
  const sorted = [...times].sort((a, b) => a - b);
  const median = quantile(sorted, 0.5);
  const p90 = quantile(sorted, 0.9);
  assert.ok(median < MS_MEDIAN, `mediana ${median.toFixed(2)} ms CPU na mapę (limit ${MS_MEDIAN} ms)`);
  assert.ok(p90 < MS_P90, `p90 ${p90.toFixed(2)} ms CPU na mapę (limit ${MS_P90} ms)`);
});

test('B1: ten sam seed = ta sama mapa, inny seed = inna mapa', () => {
  assert.deepEqual(generateMap(1234, map), generateMap(1234, map));
  assert.notDeepEqual(generateMap(1234, map), generateMap(1235, map));
});

/** Zasady §4 wspólne dla każdego szablonu: stacje, odległości, dacze w rogach, starty, lód, drogi, przeszkody. */
function assertRules(m: MapData, where: string): void {
  const byType = (t: string): MapObject[] => m.objects.filter((o) => o.type === t);
  const one = (t: string): MapObject => {
    const list = byType(t);
    assert.equal(list.length, 1, `${where}: ${t}`);
    const o = list[0];
    assert.ok(o);
    assert.ok(o.w === 2 && o.h === 2, `${where}: ${t} 2×2`);
    return o;
  };
  const kop = one('kopalnia'), kot = one('kotlownia'), pak = one('pakowalnia'), stos = one('stos');
  const dist = (a: MapObject, b: MapObject): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  assert.ok(dist(kop, kot) >= 6, `${where}: kopalnia–kotłownia ${dist(kop, kot)}`);
  assert.ok(dist(pak, stos) >= 4, `${where}: pakowalnia–stos ${dist(pak, stos)}`);
  // środek stosu 2×2 to (x+1, y+1); środek mapy 14×14 to (7, 7)
  assert.ok(Math.abs(stos.x + 1 - 7) <= 1 && Math.abs(stos.y + 1 - 7) <= 1, `${where}: stos (${stos.x},${stos.y}) przy środku`);
  assert.equal(byType('skrzynka').length, 0, `${where}: bez przykładowych skrzynek`);

  const dachas = byType('dacza');
  assert.deepEqual(dachas.map((d) => d.slot).sort(), [0, 1, 2, 3], where);
  const corners = new Set(dachas.map((d) => `${d.x < 7 ? 'L' : 'P'}${d.y < 7 ? 'G' : 'D'}`));
  assert.equal(corners.size, 4, `${where}: dacza w każdym rogu`);
  for (const d of dachas) assert.ok((d.x <= 2 || d.x >= 11) && (d.y <= 2 || d.y >= 11), `${where}: ${d.id} w rogu`);
  assert.equal(m.spawns.length, 4, where);
  for (const [sx, sy] of m.spawns) {
    assert.ok(dachas.some((d) => Math.abs(d.x - sx) + Math.abs(d.y - sy) === 1), `${where}: start (${sx},${sy}) przy daczy`);
    assert.equal(m.ground[sy]?.[sx], '=', `${where}: start (${sx},${sy}) na drodze`);
  }

  // lód do odwilży (łamie 3–5 pól), drogi, przeszkody – ale plansza nie jest zarośnięta
  const ice = m.ground.join('').split('_').length - 1;
  assert.ok(ice >= MIN_ICE, `${where}: ${ice} pól lodu`);
  assert.ok(m.ground.some((row) => row.includes('=')), `${where}: są drogi`);
  const rocks = m.ground.join('').split('#').length - 1;
  const obstacles = rocks + byType('tree').length;
  assert.ok(obstacles >= 6, `${where}: ${obstacles} przeszkód`);
  const blocked = obstacles + (m.ground.join('').split('~').length - 1);
  assert.ok(blocked <= 0.4 * m.w * m.h, `${where}: ${blocked} zablokowanych pól`);

  // obiekty nie nachodzą na siebie ani na lód / wodę / skały
  const taken = new Set<string>();
  for (const o of m.objects) for (let dx = 0; dx < o.w; dx++) for (let dy = 0; dy < o.h; dy++) {
    const k = `${o.x + dx},${o.y + dy}`;
    assert.ok(!taken.has(k), `${where}: ${o.id} nachodzi na inny obiekt`);
    taken.add(k);
    const ch = m.ground[o.y + dy]?.[o.x + dx];
    assert.ok(ch === '.' || ch === '=', `${where}: ${o.id} stoi na „${ch}”`);
  }
}

test('B1: każda stacja NORMY raz, 4 dacze w rogach ze startami na drodze, lód, drogi, przeszkody', () => {
  for (const seed of SEEDS) assertRules(generateMap(seed, map), `seed ${seed} (${mapTemplate(seed)})`);
});

// ── #186: szablony układu ───────────────────────────────────────────────────

const wet = (ch: string | undefined): boolean => ch === '_' || ch === '~';
const N4: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** Mapa z danego szablonu: generateMap z podmienioną próbą (ten sam rng i walidacja co w grze). */
const fromTemplate = (seed: number, t: MapTemplate): MapData => generateMap(seed, map, (rng) => tryGenerateMap(rng, t));

/** Cechy, które gracz widzi na ekranie gry – po nich rozpoznaje szablon. */
const looksLike: Record<MapTemplate, (m: MapData) => string | null> = {
  // Stos na wyspie: wokół Stosu (pierścień 2–4 pola od niego) dużo lodu/wody, i to z co najmniej 3 stron
  wyspa: (m) => {
    const s = m.objects.find((o) => o.type === 'stos');
    if (!s) return 'brak stosu';
    let n = 0;
    const sides = new Set<string>();
    m.ground.forEach((row, y) => [...row].forEach((ch, x) => {
      const d = Math.max(Math.abs(x + 0.5 - (s.x + 1)), Math.abs(y + 0.5 - (s.y + 1)));
      if (!wet(ch) || d < 1.5 || d > 5) return;
      n++;
      sides.add(Math.abs(x + 0.5 - (s.x + 1)) > Math.abs(y + 0.5 - (s.y + 1)) ? (x > s.x ? 'P' : 'L') : (y > s.y ? 'D' : 'G'));
    }));
    return n >= 14 && sides.size >= 3 ? null : `jezioro wokół stosu: ${n} pól, ${sides.size} strony`;
  },
  // rzeka: woda/lód/most łączą dwie przeciwległe krawędzie mapy, a przez rzekę prowadzi most (droga z wodą po obu stronach)
  rzeka: (m) => {
    const river = (x: number, y: number): boolean => { const ch = m.ground[y]?.[x]; return wet(ch) || ch === '=' && (N4.some(([dx, dy]) => wet(m.ground[y + dy]?.[x + dx]))); };
    const crosses = (vertical: boolean): boolean => {
      const seen = new Set<string>();
      const q: [number, number][] = [];
      for (let i = 0; i < 14; i++) { const [x, y] = vertical ? [i, 0] : [0, i]; if (river(x, y)) { seen.add(`${x},${y}`); q.push([x, y]); } }
      for (let i = 0; i < q.length; i++) {
        const [x, y] = q[i]!;
        if (vertical ? y === 13 : x === 13) return true;
        for (const [dx, dy] of N4) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx > 13 || ny > 13 || seen.has(`${nx},${ny}`) || !river(nx, ny)) continue;
          seen.add(`${nx},${ny}`);
          q.push([nx, ny]);
        }
      }
      return false;
    };
    if (!crosses(false) && !crosses(true)) return 'rzeka nie przecina mapy';
    const bridge = m.ground.some((row, y) => [...row].some((ch, x) => ch === '=' &&
      ((wet(m.ground[y]?.[x - 1]) && wet(m.ground[y]?.[x + 1])) || (wet(m.ground[y - 1]?.[x]) && wet(m.ground[y + 1]?.[x])))));
    return bridge ? null : 'brak mostu';
  },
  // las: pas gęstego lasu – dużo drzew
  las: (m) => {
    const trees = new Set(m.objects.filter((o) => o.type === 'tree').map((o) => `${o.x},${o.y}`));
    return trees.size >= 22 ? null : `tylko ${trees.size} drzew`;
  },
};

for (const t of MAP_TEMPLATES) {
  test(`#186: szablon „${t}” – 60 seedów: zasady mapy, osiągalność (też po odwilży) i widoczne cechy układu`, () => {
    for (let i = 0; i < 60; i++) {
      const seed = i * 104729 + 3;
      const m = fromTemplate(seed, t);
      const where = `${t}, seed ${seed}`;
      assert.notEqual(m, map, `${where}: mapa zapasowa`);
      assert.ok(MapDataSchema.safeParse(m).success, `${where}: schemat`);
      assert.deepEqual(checkReachability(m), [], where);
      assert.deepEqual(checkReachability(thaw(m)), [], `${where} po odwilży`);
      assertRules(m, where);
      assert.equal(looksLike[t](m), null, where);
    }
  });
}

test('#186: szablon zależy tylko od seeda, każdy występuje (200 seedów), mapy z różnych szablonów się różnią', () => {
  const count = new Map<MapTemplate, number>();
  for (const seed of SEEDS) {
    const t = mapTemplate(seed);
    assert.equal(mapTemplate(seed), t, 'ten sam seed = ten sam szablon');
    count.set(t, (count.get(t) ?? 0) + 1);
    // mapa wygenerowana z seeda ma cechy swojego szablonu
    assert.equal(looksLike[t](generateMap(seed, map)), null, `seed ${seed} (${t})`);
  }
  for (const t of MAP_TEMPLATES) assert.ok((count.get(t) ?? 0) >= 30, `szablon ${t}: ${count.get(t) ?? 0} z 200`);
  // przecinające się sygnatury: wyspa nie ma lasu, las nie ma jeziora wokół stosu
  const s = SEEDS.find((x) => mapTemplate(x) === 'wyspa');
  assert.ok(s !== undefined);
  assert.notEqual(looksLike.las(generateMap(s, map)), null, 'wyspa nie jest lasem');
});

test('B1: gdy żadna z 50 prób się nie uda, generator oddaje mapę zapasową', () => {
  assert.equal(MAX_GEN_ATTEMPTS, 50);
  let calls = 0;
  const bad = generateMap(5, map, () => { calls++; return { w: 14, h: 14, ground: [], objects: [], spawns: [[0, 0]] }; });
  assert.equal(bad, map);
  assert.equal(calls, MAX_GEN_ATTEMPTS);
  // poprawny schematowo, ale nieosiągalny kandydat (start zamurowany) też jest odrzucany
  const corner = (below: string): string[] => map.ground.map((row, y) => (y === 0 ? '.#' + row.slice(2) : y === 1 ? below + row.slice(1) : row));
  const walled: MapData = { ...map, ground: corner('#'), spawns: [[0, 0]] };
  assert.ok(MapDataSchema.safeParse(walled).success);
  assert.notDeepEqual(checkReachability(walled), []);
  assert.equal(generateMap(5, map, () => walled), map);
  // kandydat, który psuje się dopiero po odwilży (dojście tylko po lodzie), też jest odrzucany
  const iceOnly: MapData = { ...map, ground: corner('_'), spawns: [[0, 0]] };
  assert.deepEqual(checkReachability(iceOnly), []);
  assert.notDeepEqual(checkReachability(thaw(iceOnly)), []);
  assert.equal(generateMap(5, map, () => iceOnly), map);
});

test('mapa: osiągalność obejmuje dacze (zamurowana dacza = problem)', () => {
  const dacza = map.objects.find((o) => o.type === 'dacza');
  assert.ok(dacza);
  const walled = new Set<string>();
  for (let dx = -1; dx <= dacza.w; dx++) for (let dy = -1; dy <= dacza.h; dy++) walled.add(`${dacza.x + dx},${dacza.y + dy}`);
  const ground = map.ground.map((row, y) => [...row].map((c, x) => (walled.has(`${x},${y}`) && !(x >= dacza.x && x < dacza.x + dacza.w && y >= dacza.y && y < dacza.y + dacza.h) ? '#' : c)).join(''));
  const spawns = map.spawns.filter(([x, y]) => !walled.has(`${x},${y}`));
  const problems = checkReachability({ ...map, ground, spawns });
  assert.ok(problems.some((p) => p.includes(dacza.id)), problems.join('; ') || 'brak problemów');
});
