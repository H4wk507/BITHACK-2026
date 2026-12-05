// Generator losowej mapy NORMY (docs/PROJEKT.md §4, zadanie B1). Jedna próba = jeden kandydat;
// walidację (schemat + osiągalność) i ponawianie robi generateMap w map.ts.
import type { MapData, MapObject } from '../../shared/map.ts';
import { DIRS } from '../../shared/constants.ts';
import type { Rng } from './util.ts';
import { tileKey } from './util.ts';

export const GEN_SIZE = 14;
/** Rogi mapy zarezerwowane na dacze (kwadrat CORNER×CORNER w każdym rogu). */
const CORNER = 3;
/** Minimalne odległości (metryka miejska, między lewymi górnymi rogami budynków 2×2). */
export const MIN_KOPALNIA_KOTLOWNIA = 6;
export const MIN_PAKOWALNIA_STOS = 4;
/** Stos: lewy górny róg w kwadracie [STOS_MIN, STOS_MAX]² – środek mapy. */
const STOS_MIN = 5, STOS_MAX = 7;
export const OBSTACLES_MIN = 6, OBSTACLES_MAX = 10;
/** Ile razy losujemy położenie jednego elementu w ramach jednej próby. */
const PLACE_TRIES = 40;

type Rect = { x: number; y: number; w: number; h: number };
type Grid = { ground: string[][]; occupied: Set<string>; reserved: Set<string> };

const DIR_LIST = Object.values(DIRS);
const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < GEN_SIZE && y < GEN_SIZE;
const inCorner = (x: number, y: number): boolean =>
  (x < CORNER || x >= GEN_SIZE - CORNER) && (y < CORNER || y >= GEN_SIZE - CORNER);
const manhattan = (a: Rect, b: Rect): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

function tiles(r: Rect): [number, number][] {
  const out: [number, number][] = [];
  for (let dy = 0; dy < r.h; dy++) for (let dx = 0; dx < r.w; dx++) out.push([r.x + dx, r.y + dy]);
  return out;
}

/** Wolne = śnieg, nie zajęte przez obiekt ani zarezerwowane (start, otoczenie budynku). */
function free(g: Grid, x: number, y: number): boolean {
  return inside(x, y) && g.ground[y]?.[x] === '.' && !g.occupied.has(tileKey(x, y)) && !g.reserved.has(tileKey(x, y));
}

/** Prostokąt wolny razem z obwódką 1 pola (żeby budynki się nie sklejały i dało się je obejść). */
function fitsWithMargin(g: Grid, r: Rect): boolean {
  for (const [x, y] of tiles({ x: r.x - 1, y: r.y - 1, w: r.w + 2, h: r.h + 2 })) {
    if (!inside(x, y)) continue;
    if (g.occupied.has(tileKey(x, y)) || g.ground[y]?.[x] !== '.') return false;
  }
  return tiles(r).every(([x, y]) => inside(x, y) && !inCorner(x, y) && !g.reserved.has(tileKey(x, y)));
}

function occupy(g: Grid, r: Rect): void {
  for (const [x, y] of tiles(r)) g.occupied.add(tileKey(x, y));
}

/** Drogi: BFS od istniejącej sieci (albo pól przy stosie) do celu, omija obiekty, jezioro i skały. */
function road(g: Grid, sources: [number, number][], target: [number, number]): boolean {
  const prev = new Map<string, string | null>();
  const q: [number, number][] = [];
  for (const [x, y] of sources) {
    const k = tileKey(x, y);
    if (!prev.has(k)) { prev.set(k, null); q.push([x, y]); }
  }
  const tk = tileKey(target[0], target[1]);
  for (let i = 0; i < q.length; i++) {
    const cur = q[i];
    if (!cur) break;
    const ck = tileKey(cur[0], cur[1]);
    if (ck === tk) {
      for (let k: string | null | undefined = ck; k; k = prev.get(k)) {
        const [px, py] = k.split(',').map(Number);
        if (px === undefined || py === undefined) return false;
        const row = g.ground[py];
        if (row) row[px] = '=';
      }
      return true;
    }
    for (const [dx, dy] of DIR_LIST) {
      const nx = cur[0] + dx, ny = cur[1] + dy, nk = tileKey(nx, ny);
      if (!inside(nx, ny) || prev.has(nk) || g.occupied.has(nk)) continue;
      const ch = g.ground[ny]?.[nx];
      if (ch !== '.' && ch !== '=') continue;
      prev.set(nk, ck);
      q.push([nx, ny]);
    }
  }
  return false;
}

/** Pola przylegające do prostokąta (w mapie, nie zajęte przez obiekt). */
function around(g: Grid, r: Rect): [number, number][] {
  const out: [number, number][] = [];
  for (const [x, y] of tiles(r)) for (const [dx, dy] of DIR_LIST) {
    const nx = x + dx, ny = y + dy;
    if (inside(nx, ny) && !g.occupied.has(tileKey(nx, ny)) && (g.ground[ny]?.[nx] === '.' || g.ground[ny]?.[nx] === '=')) out.push([nx, ny]);
  }
  return out;
}

function roadTiles(g: Grid): [number, number][] {
  const out: [number, number][] = [];
  g.ground.forEach((row, y) => row.forEach((ch, x) => { if (ch === '=') out.push([x, y]); }));
  return out;
}

/**
 * Jedna próba wygenerowania mapy. Zwraca null, gdy czegoś nie udało się ułożyć (wtedy generateMap losuje dalej
 * tym samym rng). Wynik nie jest jeszcze walidowany.
 */
export function tryGenerateMap(rng: Rng): MapData | null {
  const g: Grid = {
    ground: Array.from({ length: GEN_SIZE }, () => Array.from({ length: GEN_SIZE }, () => '.')),
    occupied: new Set(),
    reserved: new Set(),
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

  // 2. Jezioro lodowe 2×3–3×4 (losowa orientacja), poza rogami. Lód jest przechodni, ale odwilż robi z niego
  //    przerębel – dlatego drogi i budynki go omijają.
  const short = 2 + rng.int(2), long = 3 + rng.int(2);
  const [lw, lh] = rng.chance(0.5) ? [short, long] : [long, short];
  let lake: Rect | null = null;
  for (let t = 0; t < PLACE_TRIES && !lake; t++) {
    const r = { x: 1 + rng.int(GEN_SIZE - lw - 1), y: 1 + rng.int(GEN_SIZE - lh - 1), w: lw, h: lh };
    if (fitsWithMargin(g, r)) lake = r;
  }
  if (!lake) return null;
  for (const [x, y] of tiles(lake)) { const row = g.ground[y]; if (row) row[x] = '_'; }

  // 3. Budynki 2×2: stos w środku, reszta w strefach z minimalnymi odległościami.
  const placed: Record<string, Rect> = {};
  const place = (type: string, ok: (r: Rect) => boolean, lo = 0, hi = GEN_SIZE - 2): boolean => {
    for (let t = 0; t < PLACE_TRIES; t++) {
      const r = { x: lo + rng.int(hi - lo + 1), y: lo + rng.int(hi - lo + 1), w: 2, h: 2 };
      if (!fitsWithMargin(g, r) || !ok(r)) continue;
      occupy(g, r);
      placed[type] = r;
      objects.push({ id: type, type, ...r, blocking: true });
      return true;
    }
    return false;
  };
  const dist = (type: string, r: Rect): number => { const o = placed[type]; return o ? manhattan(o, r) : 0; };
  if (!place('stos', () => true, STOS_MIN, STOS_MAX)) return null;
  if (!place('kopalnia', () => true)) return null;
  if (!place('kotlownia', (r) => dist('kopalnia', r) >= MIN_KOPALNIA_KOTLOWNIA)) return null;
  if (!place('pakowalnia', (r) => dist('stos', r) >= MIN_PAKOWALNIA_STOS)) return null;

  // 4. Drogi: od stosu do każdego budynku i do startu przy każdej daczy (start leży na drodze).
  const stos = placed.stos;
  if (!stos) return null;
  for (const type of ['kopalnia', 'kotlownia', 'pakowalnia']) {
    const r = placed[type];
    if (!r) return null;
    const net = roadTiles(g);
    const targets = around(g, r);
    const target = targets.length ? rng.pick(targets) : null;
    if (!target || !road(g, net.length ? net : around(g, stos), target)) return null;
  }
  for (const spawn of spawns) if (!road(g, roadTiles(g), spawn)) return null;

  // 5. Przeszkody: drzewa (obiekty) i skały (#) na śniegu – nigdy na drodze ani na starcie.
  const n = OBSTACLES_MIN + rng.int(OBSTACLES_MAX - OBSTACLES_MIN + 1);
  const snow: [number, number][] = [];
  for (let y = 0; y < GEN_SIZE; y++) for (let x = 0; x < GEN_SIZE; x++) if (free(g, x, y)) snow.push([x, y]);
  const spots = rng.shuffle(snow).slice(0, n);
  if (spots.length < n) return null;
  let trees = 0;
  for (const [x, y] of spots) {
    if (rng.chance(0.6)) {
      objects.push({ id: `t${++trees}`, type: 'tree', x, y, w: 1, h: 1, blocking: true });
      g.occupied.add(tileKey(x, y));
    } else {
      const row = g.ground[y];
      if (row) row[x] = '#';
    }
  }

  return { w: GEN_SIZE, h: GEN_SIZE, ground: g.ground.map((row) => row.join('')), objects, spawns };
}
