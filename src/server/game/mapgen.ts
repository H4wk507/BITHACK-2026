// Generator losowej mapy NORMY (docs/PROJEKT.md §4, zadania B1 i #186). Jedna próba = jeden kandydat;
// walidację (schemat + osiągalność) i ponawianie robi generateMap w map.ts.
//
// Układ planszy wybiera szablon (z seeda, patrz mapTemplate):
//  - „wyspa”  – Stos na wyspie w środku nieregularnego jeziora, na wyspę prowadzą groble, budynki na brzegu,
//  - „rzeka”  – kręta rzeka (woda + zamarznięte odcinki) przecina mapę, przez nią 1–2 mosty,
//  - „las”    – pas gęstego lasu przez mapę (poziomo, pionowo albo po skosie) z polaną na Stos i przecinkami dróg.
// Wspólne: dacze w rogach (sloty 0–3) ze startami obok, budynki 2×2 z minimalnymi odległościami, kręte drogi
// (Dijkstra po losowych kosztach pól) od Stosu do budynków i startów, drzewa i skały w skupiskach.
// Gwarancja osiągalności: drogi idą tylko po śniegu i istniejących drogach, a przeszkody nigdy nie stają na drodze,
// więc z każdego startu da się dojść drogą do każdego budynku – także po odwilży (drogi nie biegną po lodzie).
import type { MapData, MapObject } from '../../shared/map.ts';
import { DIRS } from '../../shared/constants.ts';
import type { Rng } from './util.ts';
import { createRng, tileKey } from './util.ts';

export const GEN_SIZE = 14;
/** Rogi mapy zarezerwowane na dacze (kwadrat CORNER×CORNER w każdym rogu). */
const CORNER = 3;
/** Minimalne odległości (metryka miejska, między lewymi górnymi rogami budynków 2×2). */
export const MIN_KOPALNIA_KOTLOWNIA = 6;
export const MIN_PAKOWALNIA_STOS = 4;
/** Stos: lewy górny róg w kwadracie [STOS_MIN, STOS_MAX]² – środek mapy. */
const STOS_MIN = 5, STOS_MAX = 7;
/** Ile razy losujemy położenie jednego elementu w ramach jednej próby. */
const PLACE_TRIES = 60;
/** Minimum pól lodu na mapie – odwilż (weather.ts) łamie 3–5 z nich w przerębel. */
export const MIN_ICE = 4;

export const MAP_TEMPLATES = ['wyspa', 'rzeka', 'las'] as const;
export type MapTemplate = (typeof MAP_TEMPLATES)[number];

/** Szablon układu mapy dla seeda (osobny strumień losowy, żeby ponowienia prób nie zmieniały szablonu). */
export function mapTemplate(seed: number): MapTemplate {
  return createRng((seed ^ 0x5eed5eed) >>> 0).pick(MAP_TEMPLATES);
}

type Rect = { x: number; y: number; w: number; h: number };
type Grid = {
  ground: string[][];
  occupied: Set<string>;
  reserved: Set<string>;
  /** Koszt wejścia drogi na pole (kręte drogi: losowy szum + dopłata za las). */
  cost: number[][];
  /** Pola planowanego lasu (szablon „las”) – budynki ich unikają, drogi przecinają je możliwie krótko. */
  forest: Set<string>;
};

const DIR_LIST = Object.values(DIRS);
const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < GEN_SIZE && y < GEN_SIZE;
const inCorner = (x: number, y: number): boolean =>
  (x < CORNER || x >= GEN_SIZE - CORNER) && (y < CORNER || y >= GEN_SIZE - CORNER);
const manhattan = (a: Rect, b: Rect): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const at = (g: Grid, x: number, y: number): string | undefined => g.ground[y]?.[x];
const put = (g: Grid, x: number, y: number, ch: string): void => { const row = g.ground[y]; if (row && x >= 0 && x < GEN_SIZE) row[x] = ch; };
const isWet = (ch: string | undefined): boolean => ch === '_' || ch === '~';

function tiles(r: Rect): [number, number][] {
  const out: [number, number][] = [];
  for (let dy = 0; dy < r.h; dy++) for (let dx = 0; dx < r.w; dx++) out.push([r.x + dx, r.y + dy]);
  return out;
}

/** Wolne = śnieg, nie zajęte przez obiekt ani zarezerwowane (start). */
function free(g: Grid, x: number, y: number): boolean {
  return inside(x, y) && at(g, x, y) === '.' && !g.occupied.has(tileKey(x, y)) && !g.reserved.has(tileKey(x, y));
}

/** Prostokąt na śniegu razem z obwódką 1 pola (żeby budynki się nie sklejały i dało się je obejść). */
function fitsWithMargin(g: Grid, r: Rect): boolean {
  for (const [x, y] of tiles({ x: r.x - 1, y: r.y - 1, w: r.w + 2, h: r.h + 2 })) {
    if (!inside(x, y)) continue;
    if (g.occupied.has(tileKey(x, y)) || at(g, x, y) !== '.') return false;
  }
  return tiles(r).every(([x, y]) => inside(x, y) && !inCorner(x, y) && !g.reserved.has(tileKey(x, y)));
}

const passable = (g: Grid, x: number, y: number): boolean => {
  if (!inside(x, y) || g.occupied.has(tileKey(x, y))) return false;
  const ch = at(g, x, y);
  return ch === '.' || ch === '=';
};

/**
 * Droga: Dijkstra (kolejka kubełkowa, koszty całkowite) od sieci dróg do najbliższego z celów. Istniejąca droga
 * kosztuje 1, śnieg – g.cost (2–4 + dopłaty), więc nowe odcinki wiją się i chętnie dołączają do sieci.
 * Zwraca pola wytyczonej drogi (null = nie da się dojść).
 */
function road(g: Grid, sources: [number, number][], targets: [number, number][]): [number, number][] | null {
  const N = GEN_SIZE * GEN_SIZE;
  const dist = new Array<number>(N).fill(Infinity);
  const prev = new Array<number>(N).fill(-1);
  const goal = new Set(targets.map(([x, y]) => y * GEN_SIZE + x));
  const buckets: number[][] = [[]];
  for (const [x, y] of sources) {
    if (!passable(g, x, y)) continue;
    const i = y * GEN_SIZE + x;
    if (dist[i] === 0) continue;
    dist[i] = 0;
    buckets[0]?.push(i);
  }
  for (let d = 0; d < buckets.length; d++) {
    const bucket = buckets[d];
    if (!bucket) continue;
    for (let j = 0; j < bucket.length; j++) {
      const i = bucket[j];
      if (i === undefined || dist[i] !== d) continue;
      if (goal.has(i)) {
        const path: [number, number][] = [];
        for (let k = i; k >= 0; k = prev[k] ?? -1) {
          const px = k % GEN_SIZE, py = Math.floor(k / GEN_SIZE);
          put(g, px, py, '=');
          path.push([px, py]);
        }
        return path;
      }
      const x = i % GEN_SIZE, y = Math.floor(i / GEN_SIZE);
      for (const [dx, dy] of DIR_LIST) {
        const nx = x + dx, ny = y + dy;
        if (!passable(g, nx, ny)) continue;
        const ni = ny * GEN_SIZE + nx;
        const nd = d + (at(g, nx, ny) === '=' ? 1 : (g.cost[ny]?.[nx] ?? 2));
        if (nd >= (dist[ni] ?? Infinity)) continue;
        dist[ni] = nd;
        prev[ni] = i;
        while (buckets.length <= nd) buckets.push([]);
        buckets[nd]?.push(ni);
      }
    }
  }
  return null;
}

/** Pola przylegające do prostokąta, po których może iść droga. */
function around(g: Grid, r: Rect): [number, number][] {
  const out: [number, number][] = [];
  for (const [x, y] of tiles(r)) for (const [dx, dy] of DIR_LIST) {
    const nx = x + dx, ny = y + dy;
    if (passable(g, nx, ny) && !(nx >= r.x && nx < r.x + r.w && ny >= r.y && ny < r.y + r.h)) out.push([nx, ny]);
  }
  return out;
}

/**
 * Skupisko: rośnie od pola startowego przez losowych sąsiadów już położonych pól (kępa drzew, grupa skał).
 * `ok` decyduje, czy pole się nadaje. Zwraca położone pola.
 */
function cluster(rng: Rng, start: [number, number], size: number, ok: (x: number, y: number) => boolean, lay: (x: number, y: number) => void): number {
  if (!ok(start[0], start[1])) return 0;
  const done: [number, number][] = [start];
  lay(start[0], start[1]);
  for (let t = 0; t < size * 8 && done.length < size; t++) {
    const [bx, by] = rng.pick(done);
    const [dx, dy] = rng.pick(DIR_LIST);
    const nx = bx + dx, ny = by + dy;
    if (!ok(nx, ny)) continue;
    lay(nx, ny);
    done.push([nx, ny]);
  }
  return done.length;
}

/** Nieregularny staw (lód, w środku czasem woda) z dala od budynków, startów i rogów. */
function pond(g: Grid, rng: Rng, size: number, avoid: (x: number, y: number) => boolean): boolean {
  const nearTaken = (x: number, y: number): boolean => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const k = tileKey(x + dx, y + dy);
      if (g.occupied.has(k) || g.reserved.has(k)) return true;
    }
    return false;
  };
  const ok = (x: number, y: number): boolean =>
    inside(x, y) && x > 0 && y > 0 && x < GEN_SIZE - 1 && y < GEN_SIZE - 1 && !inCorner(x, y) && at(g, x, y) === '.' && !nearTaken(x, y) && !avoid(x, y);
  for (let t = 0; t < 12; t++) {
    const start: [number, number] = [1 + rng.int(GEN_SIZE - 2), 1 + rng.int(GEN_SIZE - 2)];
    const laid: [number, number][] = [];
    cluster(rng, start, size, ok, (x, y) => { put(g, x, y, '_'); laid.push([x, y]); });
    if (laid.length >= Math.min(size, MIN_ICE + 1)) {
      // środek stawu (pole otoczone lodem) bywa niezamarzniętą wodą
      for (const [x, y] of laid) if (DIR_LIST.every(([dx, dy]) => isWet(at(g, x + dx, y + dy))) && rng.chance(0.6)) put(g, x, y, '~');
      return true;
    }
    for (const [x, y] of laid) put(g, x, y, '.');
  }
  return false;
}

// ── szablony: teren przed budynkami ────────────────────────────────────────

/** „wyspa”: pierścień jeziora wokół Stosu (promień i brzeg losowe, czasem rogal), groble do wyspy. */
function terrainWyspa(g: Grid, rng: Rng, stos: Rect): void {
  const cx = stos.x + 1, cy = stos.y + 1;
  const rIn = 2.3 + rng.next() * 0.3;
  const R = 3.8 + rng.next() * 0.8;
  const [a2, a3] = [0.25 + rng.next() * 0.4, rng.next() * 0.35];
  const [p2, p3] = [rng.next() * Math.PI * 2, rng.next() * Math.PI * 2];
  // rogal: w 40% map jezioro nie zamyka się (przesmyk lądu szeroki na ~90°)
  const gap = rng.chance(0.4) ? rng.next() * Math.PI * 2 : null;
  // groble: 1–3 kierunki, każda wzdłuż jednego z dwóch rzędów / kolumn Stosu
  const dirs = rng.shuffle(DIR_LIST).slice(0, 1 + rng.int(3));
  const dike = new Set<string>();
  for (const [dx, dy] of dirs) {
    const lane = rng.int(2);
    for (let s = 0; s < 8; s++) {
      const x = dx ? (dx > 0 ? stos.x + 2 + s : stos.x - 1 - s) : stos.x + lane;
      const y = dy ? (dy > 0 ? stos.y + 2 + s : stos.y - 1 - s) : stos.y + lane;
      dike.add(tileKey(x, y));
    }
  }
  for (let y = 0; y < GEN_SIZE; y++) for (let x = 0; x < GEN_SIZE; x++) {
    const vx = x + 0.5 - cx, vy = y + 0.5 - cy;
    const d = Math.hypot(vx, vy), th = Math.atan2(vy, vx);
    const rOut = R + a2 * Math.sin(2 * th + p2) + a3 * Math.sin(3 * th + p3);
    if (d < rIn || d > rOut) continue;
    if (gap !== null && Math.abs(((th - gap + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) < 0.8) continue;
    const k = tileKey(x, y);
    if (dike.has(k) || inCorner(x, y) || g.occupied.has(k) || g.reserved.has(k)) continue;
    put(g, x, y, '_');
  }
  // przeręble w głębi jeziora (pole otoczone wodą/lodem z czterech stron)
  const deep: [number, number][] = [];
  for (let y = 0; y < GEN_SIZE; y++) for (let x = 0; x < GEN_SIZE; x++) {
    if (at(g, x, y) === '_' && DIR_LIST.every(([dx, dy]) => isWet(at(g, x + dx, y + dy)))) deep.push([x, y]);
  }
  for (const [x, y] of deep) if (rng.chance(0.55)) put(g, x, y, '~');
}

/**
 * „rzeka”: kręta rzeka od krawędzi do krawędzi (poziomo albo pionowo), omija Stos z jednej strony.
 * Woda z 1–2 zamarzniętymi odcinkami, szersze rozlewiska; przeprawy: 1–2 mosty (droga).
 */
function terrainRzeka(g: Grid, rng: Rng, stos: Rect): boolean {
  const vertical = rng.chance(0.5);
  const P = (a: number, b: number): [number, number] => (vertical ? [b, a] : [a, b]);
  const sa = vertical ? stos.y : stos.x, sb = vertical ? stos.x : stos.y;
  const above = rng.chance(0.5);
  const lo = 3, hi = 10;
  const bandLo = above ? lo : sb + 3, bandHi = above ? sb - 2 : hi;
  const frozen = new Set<number>();
  for (let n = 1 + rng.int(2), i = 0; i < n; i++) {
    const f0 = rng.int(GEN_SIZE - 3), len = 3 + rng.int(3);
    for (let a = f0; a < f0 + len; a++) frozen.add(a);
  }
  const cols: number[][] = [];
  let b = lo + rng.int(hi - lo + 1), prevB = b;
  for (let a = 0; a < GEN_SIZE; a++) {
    if (a > 0) b += rng.pick([-1, 0, 0, 1]);
    b = Math.max(lo, Math.min(hi, b));
    if (a >= sa - 2 && a <= sa + 3) b = Math.max(bandLo, Math.min(bandHi, b));
    const col: number[] = [];
    for (let k = Math.min(prevB, b); k <= Math.max(prevB, b); k++) col.push(k);
    // rozlewisko: z dala od Stosu rzeka bywa szeroka na 2 pola
    const wideOk = (a < sa - 2 || a > sa + 3) && b + 1 <= hi && col.length === 1;
    if (wideOk && rng.chance(0.35)) col.push(b + 1);
    cols.push(col);
    prevB = b;
  }
  cols.forEach((col, a) => {
    for (const k of col) {
      const [x, y] = P(a, k);
      if (g.occupied.has(tileKey(x, y)) || g.reserved.has(tileKey(x, y)) || inCorner(x, y)) continue; // przy starcie zostaje bród (śnieg)
      put(g, x, y, frozen.has(a) ? '_' : '~');
    }
  });
  // mosty: tam, gdzie rzeka płynie prosto (1–2 pola w poprzek, woda po obu stronach mostu), co najmniej 3 pola od siebie
  const straight = (a: number): boolean => {
    const col = cols[a] ?? [];
    return col.length >= 1 && col.length <= 2 && col.every((k) => {
      const [x0, y0] = P(a - 1, k), [x1, y1] = P(a, k), [x2, y2] = P(a + 1, k);
      return isWet(at(g, x0, y0)) && isWet(at(g, x1, y1)) && isWet(at(g, x2, y2));
    });
  };
  const spots = rng.shuffle(cols.map((_c, a) => a).filter((a) => a >= 1 && a <= GEN_SIZE - 2 && straight(a)));
  const chosen: number[] = [];
  const want = rng.chance(0.65) ? 2 : 1;
  for (const a of spots) if (chosen.length < want && chosen.every((c) => Math.abs(c - a) >= 3)) chosen.push(a);
  if (!chosen.length) return false;
  for (const a of chosen) for (const k of cols[a] ?? []) { const [x, y] = P(a, k); put(g, x, y, '='); }
  return true;
}

/** „las”: pas lasu (poziomy, pionowy albo ukośny) z falującym środkiem; polana na Stos i 1–2 polanki. */
function terrainLas(g: Grid, rng: Rng, stos: Rect): void {
  const kind = rng.pick(['h', 'v', 'd1', 'd2'] as const);
  const diag = kind === 'd1' || kind === 'd2';
  // pas ukośny nie idzie przez środek (tam przekątna to róg–róg), tylko obok Stosu: odcina jeden róg mapy
  const hw = diag ? 2 + rng.next() * 0.6 : 1.8 + rng.next() * 0.6;
  const side = rng.chance(0.5) ? 1 : -1;
  const [cLo, cHi] = diag ? (side > 0 ? [3.5, 5.5] : [-5.5, -3.5]) : [5.5, 8.5];
  const center: number[] = [];
  let c = cLo + rng.next() * (cHi - cLo);
  for (let a = 0; a < 2 * GEN_SIZE; a++) {
    c += (rng.next() - 0.5) * 0.9;
    c = Math.max(cLo, Math.min(cHi, c));
    center.push(c);
  }
  for (let y = 0; y < GEN_SIZE; y++) for (let x = 0; x < GEN_SIZE; x++) {
    const [a, b] = kind === 'h' ? [x, y + 0.5] : kind === 'v' ? [y, x + 0.5] : kind === 'd1' ? [x + y, x - y] : [x - y + GEN_SIZE, x + y + 1 - GEN_SIZE];
    if (Math.abs(b - (center[a] ?? c)) <= hw && !inCorner(x, y)) g.forest.add(tileKey(x, y));
  }
  // polana na Stos (czasem większa) i czasem mała polanka w lesie
  const pad = !diag && rng.chance(0.3) ? 2 : 1;
  for (const [x, y] of tiles({ x: stos.x - pad, y: stos.y - pad, w: 2 + 2 * pad, h: 2 + 2 * pad })) g.forest.delete(tileKey(x, y));
  const inForest = [...g.forest];
  for (let n = rng.int(2), i = 0; i < n && inForest.length; i++) {
    const [x, y] = rng.pick(inForest).split(',').map(Number);
    if (x === undefined || y === undefined) continue;
    g.forest.delete(tileKey(x, y));
    for (const [dx, dy] of DIR_LIST) if (rng.chance(0.6)) g.forest.delete(tileKey(x + dx, y + dy));
  }
  for (const k of g.forest) {
    const [x, y] = k.split(',').map(Number);
    const row = y === undefined ? undefined : g.cost[y];
    if (row && x !== undefined) row[x] = (row[x] ?? 2) + 5;
  }
}

/**
 * Jedna próba wygenerowania mapy. Zwraca null, gdy czegoś nie udało się ułożyć (wtedy generateMap losuje dalej
 * tym samym rng). Wynik nie jest jeszcze walidowany.
 */
export function tryGenerateMap(rng: Rng, template: MapTemplate = rng.pick(MAP_TEMPLATES)): MapData | null {
  const g: Grid = {
    ground: Array.from({ length: GEN_SIZE }, () => Array.from({ length: GEN_SIZE }, () => '.')),
    occupied: new Set(),
    reserved: new Set(),
    cost: Array.from({ length: GEN_SIZE }, () => Array.from({ length: GEN_SIZE }, () => 2 + rng.int(3))),
    forest: new Set(),
  };
  const objects: MapObject[] = [];
  const spawns: [number, number][] = [];

  // 1. Dacze: po jednej w każdym rogu (slot 0 = lewy górny, 1 = prawy górny, 2 = lewy dolny, 3 = prawy dolny),
  //    start elfa tuż obok daczy, od strony środka mapy.
  const corners: [boolean, boolean][] = [[false, false], [true, false], [false, true], [true, true]];
  for (const [slot, [right, bottom]] of corners.entries()) {
    const x = right ? GEN_SIZE - 1 - rng.int(CORNER - 1) : rng.int(CORNER - 1);
    const y = bottom ? GEN_SIZE - 1 - rng.int(CORNER - 1) : rng.int(CORNER - 1);
    const sx = right ? -1 : 1, sy = bottom ? -1 : 1;
    const spawn: [number, number] = rng.chance(0.5) ? [x + sx, y] : [x, y + sy];
    objects.push({ id: `dacza${slot}`, type: 'dacza', x, y, w: 1, h: 1, slot, blocking: true });
    g.occupied.add(tileKey(x, y));
    g.reserved.add(tileKey(spawn[0], spawn[1]));
    spawns.push(spawn);
  }

  // 2. Budynki 2×2: najpierw Stos w środku, potem teren szablonu, potem reszta w strefach z minimalnymi odległościami.
  const placed: Record<string, Rect> = {};
  const place = (type: string, ok: (r: Rect) => boolean, lo = 0, hi = GEN_SIZE - 2): boolean => {
    for (let t = 0; t < PLACE_TRIES; t++) {
      const r = { x: lo + rng.int(hi - lo + 1), y: lo + rng.int(hi - lo + 1), w: 2, h: 2 };
      if (!fitsWithMargin(g, r) || !ok(r)) continue;
      for (const [x, y] of tiles(r)) g.occupied.add(tileKey(x, y));
      placed[type] = r;
      objects.push({ id: type, type, ...r, blocking: true });
      return true;
    }
    return false;
  };
  const dist = (type: string, r: Rect): number => { const o = placed[type]; return o ? manhattan(o, r) : 0; };
  if (!place('stos', () => true, STOS_MIN, STOS_MAX)) return null;
  const stos = placed.stos;
  if (!stos) return null;

  if (template === 'wyspa') terrainWyspa(g, rng, stos);
  else if (template === 'rzeka') { if (!terrainRzeka(g, rng, stos)) return null; }
  else terrainLas(g, rng, stos);

  const outOfForest = (r: Rect): boolean =>
    tiles({ x: r.x - 1, y: r.y - 1, w: 4, h: 4 }).every(([x, y]) => !g.forest.has(tileKey(x, y)));
  if (!place('kopalnia', outOfForest)) return null;
  if (!place('kotlownia', (r) => outOfForest(r) && dist('kopalnia', r) >= MIN_KOPALNIA_KOTLOWNIA)) return null;
  if (!place('pakowalnia', (r) => outOfForest(r) && dist('stos', r) >= MIN_PAKOWALNIA_STOS)) return null;

  // 3. Staw (las) – po budynkach, żeby nie zabierał im miejsca.
  if (template === 'las' && !pond(g, rng, 4 + rng.int(4), (x, y) => g.forest.has(tileKey(x, y)))) return null;

  // 4. Kręte drogi: od Stosu do każdego budynku i do startu przy każdej daczy (start leży na drodze).
  const net: [number, number][] = [];
  const connect = (targets: [number, number][]): boolean => {
    const path = road(g, net.length ? net : around(g, stos), targets);
    if (!path) return false;
    net.push(...path);
    return true;
  };
  for (const type of rng.shuffle(['kopalnia', 'kotlownia', 'pakowalnia'])) {
    const r = placed[type];
    if (!r || !connect(around(g, r))) return null;
  }
  for (const spawn of rng.shuffle(spawns)) if (!connect([spawn])) return null;
  // Mosty, z których nie skorzystała żadna droga, też łączymy z siecią (oba brzegi).
  if (template === 'rzeka') {
    const inNet = new Set(net.map(([x, y]) => tileKey(x, y)));
    for (let y = 0; y < GEN_SIZE; y++) for (let x = 0; x < GEN_SIZE; x++) {
      if (at(g, x, y) !== '=' || inNet.has(tileKey(x, y))) continue;
      const ends = DIR_LIST.map(([dx, dy]): [number, number] => [x + dx, y + dy]).filter(([ex, ey]) => at(g, ex, ey) === '.' && passable(g, ex, ey));
      for (const e of ends) if (!connect([e])) return null;
      for (const [px, py] of net) inNet.add(tileKey(px, py));
    }
  }

  // 5. Przeszkody w skupiskach: drzewa (obiekty) i skały (#) tylko na wolnym śniegu – nigdy na drodze ani na starcie.
  let trees = 0;
  const tree = (x: number, y: number): void => {
    objects.push({ id: `t${++trees}`, type: 'tree', x, y, w: 1, h: 1, blocking: true });
    g.occupied.add(tileKey(x, y));
  };
  const rock = (x: number, y: number): void => put(g, x, y, '#');
  const snow = (): [number, number][] => {
    const out: [number, number][] = [];
    for (let y = 0; y < GEN_SIZE; y++) for (let x = 0; x < GEN_SIZE; x++) if (free(g, x, y)) out.push([x, y]);
    return out;
  };
  // Skupiska nie przylegają do budynków 2×2 – w izometrii drzewo przed budynkiem zasłania go na ekranie gry.
  const yard = new Set<string>();
  for (const r of Object.values(placed)) for (const [x, y] of tiles({ x: r.x - 1, y: r.y - 1, w: r.w + 2, h: r.h + 2 })) yard.add(tileKey(x, y));
  const okDeco = (x: number, y: number): boolean => free(g, x, y) && !yard.has(tileKey(x, y));
  const nearWater = (x: number, y: number): boolean => DIR_LIST.some(([dx, dy]) => isWet(at(g, x + dx, y + dy)));

  if (template === 'las') {
    for (const k of g.forest) {
      const [x, y] = k.split(',').map(Number);
      if (x === undefined || y === undefined || !free(g, x, y)) continue;
      const roll = rng.next();
      if (roll < 0.9) tree(x, y);
      else if (roll < 0.95) rock(x, y);
    }
  }
  const [clustersMin, clustersMax] = template === 'las' ? [1, 2] : [3, 4];
  for (let n = clustersMin + rng.int(clustersMax - clustersMin + 1), i = 0; i < n; i++) {
    const cand = snow().filter(([x, y]) => okDeco(x, y));
    if (!cand.length) break;
    // nad rzeką i jeziorem drzewa chętniej rosną przy brzegu
    const shore = cand.filter(([x, y]) => nearWater(x, y));
    const start = template !== 'las' && shore.length && rng.chance(0.5) ? rng.pick(shore) : rng.pick(cand);
    cluster(rng, start, 3 + rng.int(4), okDeco, tree);
  }
  for (let n = 1 + rng.int(2), i = 0; i < n; i++) {
    const cand = snow().filter(([x, y]) => okDeco(x, y));
    if (!cand.length) break;
    cluster(rng, rng.pick(cand), 2 + rng.int(3), okDeco, rock);
  }

  // 6. Odwilż potrzebuje lodu.
  if (g.ground.reduce((s, row) => s + row.filter((ch) => ch === '_').length, 0) < MIN_ICE) return null;

  return { w: GEN_SIZE, h: GEN_SIZE, ground: g.ground.map((row) => row.join('')), objects, spawns };
}
