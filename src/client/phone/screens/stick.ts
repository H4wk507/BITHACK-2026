// Joystick telefonu: wychylenie gałki → sektor (8 kierunków) → kierunki serwera. Czysta logika (bez DOM): test/telefon.test.ts.
// Protokół zna tylko 4 kierunki (`up/down/left/right` = oś y/x mapy). Ekran gry rysuje mapę izometrycznie (render.ts:
// ekran = ((x−y)·tw/2, (x+y)·th/2)), więc każdy kierunek serwera to na TV skos, a ruch „prosto” po ekranie (w górę,
// w prawo…) to suma dwóch sąsiednich skosów – telefon wysyła je na zmianę. Tabelę liczymy z tego wzoru, nie z głowy.
// Decyzja: docs/decisions/tech/2026-12-06-joystick-8-kierunkow.md.
import { DIRS, DIR_NAMES, type Dir } from '../../../shared/constants.ts';

/** Martwa strefa (część zasięgu gałki). */
export const DEAD = 0.2;
/** Histereza na granicy sektorów (stopnie): kciuk drgający na granicy nie przełącza kierunku w kółko. */
export const HYST_DEG = 8;
/** Szerokość sektora: 8 sektorów po 45°. */
const SECTOR_DEG = 45;

/** Wektor na ekranie gry (w jednostkach tw/2) dla ruchu o (dx, dy) pól – ten sam wzór co `at()` w render.ts (th = tw/2). */
export function isoScreen(dx: number, dy: number): [number, number] {
  return [dx - dy, (dx + dy) / 2];
}

/** Kąt na ekranie telefonu/TV (0° = w prawo, 90° = w dół), 0…360. */
const angleOf = (x: number, y: number): number => (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;

/**
 * Sektory gałki: indeks i = kąt i·45° (0 = w prawo, 2 = w dół, 4 = w lewo, 6 = w górę), wartość = kierunki serwera.
 * Skosy (1, 3, 5, 7): jeden kierunek – ten, którego obraz na TV leży w tej ćwiartce ekranu.
 * Osie ekranu (0, 2, 4, 6): dwa kierunki z sąsiednich skosów – ich suma na TV to ruch dokładnie wzdłuż osi.
 */
export const SECTOR_DIRS: readonly (readonly Dir[])[] = (() => {
  const out: Dir[][] = Array.from({ length: 8 }, () => []);
  for (const d of DIR_NAMES) {
    const [sx, sy] = isoScreen(DIRS[d][0], DIRS[d][1]);
    const i = Math.round(angleOf(Math.sign(sx), Math.sign(sy)) / SECTOR_DEG) % 8; // ćwiartka ekranu → sektor skosu
    out[i]?.push(d);
  }
  for (let i = 0; i < 8; i += 2) {
    const a = out[(i + 7) % 8]?.[0], b = out[(i + 1) % 8]?.[0];
    if (a && b) out[i]?.push(a, b);
  }
  return out;
})();

/** Sektor skosu, w którym leży dany kierunek serwera (do rysowania strzałek). */
export const DIR_SECTOR: Record<Dir, number> = Object.fromEntries(
  DIR_NAMES.map((d) => [d, SECTOR_DIRS.findIndex((s) => s.length === 1 && s[0] === d)]),
) as Record<Dir, number>;

/** Kąt środka sektora (stopnie). */
export const sectorAngle = (i: number): number => i * SECTOR_DEG;

/** Sektor z wychylenia (dx, dy) w jednostkach zasięgu gałki (1 = brzeg); null = martwa strefa. */
export function stickSector(dx: number, dy: number, prev: number | null): number | null {
  if (Math.hypot(dx, dy) < DEAD) return null;
  const a = angleOf(dx, dy);
  if (prev !== null) {
    const x = Math.abs(a - sectorAngle(prev)) % 360;
    if (Math.min(x, 360 - x) <= SECTOR_DEG / 2 + HYST_DEG) return prev;
  }
  return Math.round(a / SECTOR_DEG) % 8;
}

/**
 * Kolejność kroków w sektorze: przy dwóch kierunkach na zmianę. `last` = ostatnio wysłany kierunek – jeśli to jeden
 * z pary, zaczynamy od drugiego (wejście ze skosu w oś nie robi dwóch kroków w tę samą stronę).
 */
export function firstStep(dirs: readonly Dir[], last: Dir | null): number {
  return dirs.length === 2 && dirs[0] === last ? 1 : 0;
}

/**
 * Wektor ruchu sektora w osiach mapy (|v| = 1) dla wiadomości `stick`: skos telefonu = jeden kierunek serwera,
 * oś telefonu = suma dwóch sąsiednich (na TV ruch dokładnie wzdłuż osi ekranu). Ta sama tabela SECTOR_DIRS,
 * tylko zamiast kroków na zmianę – jeden wektor (ruch ciągły, docs/decisions/tech/2026-12-06-swobodny-ruch.md).
 */
export function sectorVector(s: number): [number, number] {
  let x = 0, y = 0;
  for (const d of SECTOR_DIRS[s] ?? []) { x += DIRS[d][0]; y += DIRS[d][1]; }
  const len = Math.hypot(x, y) || 1;
  return [x / len, y / len];
}
