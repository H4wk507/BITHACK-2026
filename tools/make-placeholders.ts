// Generuje proste grafiki zastępcze (pixel art) do public/assets/.
// Grafik podmienia je później własnymi plikami PNG o tych samych nazwach. Zasady w docs/assets.md.
// Użycie: npm run placeholders [-- --force]   (bez --force nie nadpisuje istniejących plików)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ASSETS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/assets');
const FORCE = process.argv.includes('--force');

// ---------------------------------------------------------------- minimalny koder PNG
const CRC = new Uint32Array(256).map((_, n): number => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (buf: Buffer): number => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePng(img: Img): Buffer {
  const { w, h, px } = img;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) px.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// ---------------------------------------------------------------- rysowanie
const rgba = (hex: string): number[] => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255]; };
class Img {
  readonly px: Buffer;
  constructor(readonly w: number, readonly h: number) { this.px = Buffer.alloc(w * h * 4); }
  set(x: number, y: number, hex: string): void {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.px.set(rgba(hex), (y * this.w + x) * 4);
  }
  /** Piksel półprzezroczysty (szablony z siatką). alpha 0–255. */
  setA(x: number, y: number, hex: string, alpha: number): void {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const [r, g, b] = rgba(hex);
    this.px.set([r ?? 0, g ?? 0, b ?? 0, alpha], (y * this.w + x) * 4);
  }
  get(x: number, y: number): number { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.px[(y * this.w + x) * 4 + 3]! : 0; }
  rect(x: number, y: number, w: number, h: number, hex: string): void { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, hex); }
  poly(pts: [number, number][], hex: string): void {
    // Wypełnienie wielokąta (test parzystości dla środka każdego piksela).
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i]!, [xj, yj] = pts[j]!;
        if ((yi > y + 0.5) !== (yj > y + 0.5) && x + 0.5 < ((xj - xi) * (y + 0.5 - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) this.set(x, y, hex);
    }
  }
  outline(hex: string): void {
    // Ciemny kontur 1 px wokół nieprzezroczystych pikseli (czytelność na każdym tle).
    const add: [number, number][] = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.get(x, y)) continue;
      if (this.get(x + 1, y) || this.get(x - 1, y) || this.get(x, y + 1) || this.get(x, y - 1)) add.push([x, y]);
    }
    for (const [x, y] of add) this.set(x, y, hex);
  }
}
// Romb izometryczny 32x16 (tw x th), środek (cx, cy).
const diamond = (img: Img, cx: number, cy: number, tw: number, th: number, fill: string): void => img.poly([[cx, cy - th / 2], [cx + tw / 2, cy], [cx, cy + th / 2], [cx - tw / 2, cy]], fill);

// ---------------------------------------------------------------- sprite'y
const sprites: Record<string, Img> = {};

for (const [name, fill, edge] of [['snow_a', '#E8F0F7', '#C9D6E3'], ['snow_b', '#DCE7F1', '#C2CFDD'], ['road', '#B7A894', '#8F8170'], ['ice', '#A9D3F0', '#7FB2D9'], ['rock', '#6B6F78', '#4A4E56']] as const) {
  const img = new Img(32, 16);
  diamond(img, 16, 8, 32, 16, edge);
  diamond(img, 16, 8, 28, 14, fill);
  sprites[`tiles/${name}.png`] = img;
}

{ // choinka 32x48, stopa w (16, 44)
  const img = new Img(32, 48);
  img.rect(14, 36, 4, 8, '#5A3A22');
  img.poly([[16, 14], [27, 38], [5, 38]], '#2E8B57');
  img.poly([[16, 4], [24, 24], [8, 24]], '#1F5E3B');
  img.rect(11, 22, 10, 2, '#F3F7FA');
  img.rect(9, 35, 14, 2, '#F3F7FA');
  img.outline('#14301F');
  sprites['objects/tree.png'] = img;
}

// Budynek 2x2 pola: 64x72, środek podstawy w (32, 56). Każda stacja ma inny kolor i znak rozpoznawczy.
function building({ wallL, wallR, roof, edge, H = 26 }: { wallL: string; wallR: string; roof: string; edge: string; H?: number }) {
  const img = new Img(64, 72);
  img.poly([[0, 56], [32, 72], [32, 72 - H], [0, 56 - H]], wallL);
  img.poly([[64, 56], [32, 72], [32, 72 - H], [64, 56 - H]], wallR);
  img.poly([[32, 40 - H], [64, 56 - H], [32, 72 - H], [0, 56 - H]], roof);
  img.rect(28, 61, 8, 10, '#2A1712'); // drzwi
  return { img, edge, H };
}
{ // KOPALNIA (2x2 pola, 64x72, środek podstawy 32,56) w duchu rysunku Bartosza: ciemna skała z cyjanowymi kryształami.
  // Świat izometryczny jak przy stosie: X w prawo-w-dół, Y w lewo-w-dół (pole = 8), Z w górę w pikselach;
  // ekran: sx = 32 + 2(X − Y), sy = 40 + X + Y − Z. Rysujemy „promieniem”: dla każdego piksela idziemy od widza w głąb
  // (X i Y maleją, Z maleje 2× szybciej) i bierzemy pierwszą pełną bryłę. Światło z lewej: lewe ściany jasne, prawe w cieniu.
  const hash = (a: number, b: number, c: number): number => {
    let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const noise = (x: number, y: number, z: number): number => { // gładki szum wartości 3D
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = x - xi, fy = y - yi, fz = z - zi;
    const sm = (t: number): number => t * t * (3 - 2 * t), u = sm(fx), v = sm(fy), w = sm(fz);
    const l = (a: number, b: number, t: number): number => a + (b - a) * t;
    const c = (dx: number, dy: number, dz: number): number => hash(xi + dx, yi + dy, zi + dz);
    return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w);
  };
  // Góra = kilka graniastych szczytów (płaskie ściany jak w pixel arcie), wnęka na wejście od lewej-przodu.
  const PEAKS: [number, number, number, number, number][] = [ // środek X, Y, wysokość, nachylenie, obrót ścian
    [5.5, 5, 40, 4.4, 0.08], [11.5, 4, 28, 4.6, 0.2], [3, 10.5, 18, 4, -0.15], [12, 9.5, 19, 4.4, 0.1], [8.5, 6.5, 31, 4.6, 0.785],
    [3.5, 4, 30, 5, 0.3],
  ];
  const IN = (X: number, Y: number): boolean => X >= 0.5 && Y >= 0.5 && X <= 15.5 && Y <= 15.5;
  const NOTCH = (X: number, Y: number): boolean => X >= 4.4 && X <= 11.6 && Y >= 10;
  const hill = (X: number, Y: number): number => {
    if (!IN(X, Y)) return 0;
    if (NOTCH(X, Y)) return 1;
    let h = 1.5;
    for (const [cx, cy, H, k, rot] of PEAKS) {
      let d = 0;
      for (let i = 0; i < 4; i++) { const a = rot + (i * Math.PI) / 2; d = Math.max(d, (X - cx) * Math.cos(a) + (Y - cy) * Math.sin(a)); }
      h = Math.max(h, H - k * d);
    }
    return h;
  };
  const box = (X: number, Y: number, Z: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): boolean =>
    X >= x0 && X <= x1 && Y >= y0 && Y <= y1 && Z >= z0 && Z <= z1;
  type Crystal = [number, number, number, number, number, number, number]; // X, Y, Z podstawy, długość, promień, pochylenie X, Y
  const crystal = (X: number, Y: number, Z: number, [cx, cy, cz, len, r, tx, ty]: Crystal): boolean => {
    if (Z < cz || Z > cz + len) return false;
    const t = (Z - cz) / len, rad = t < 0.65 ? r : (r * (1 - t)) / 0.35;
    return Math.max(Math.abs(X - cx - tx * t), Math.abs(Y - cy - ty * t)) <= rad;
  };

  const mine = (up: boolean): Img => {
    const CRYSTALS: Crystal[] = [
      [5.6, 4.6, 30, 11, 1.3, -1.5, 0.5], [7.2, 5.4, 28, 8, 1, 1.5, 1], [4.6, 6.4, 25, 6, 0.8, -1.5, 1.5], // korona na szczycie
      [12.6, 5.4, 16, 6, 0.8, 1, 0.5], [3, 11, 11, 6, 0.8, -1, 1.5], [14, 11.5, 6, 5, 0.7, 1, 0.8], [11.2, 9.6, 14, 4, 0.6, 0.4, 0.8],
      ...(up ? [[9.8, 7.4, 22, 7, 0.9, 0.5, 1], [2.2, 7.5, 14, 5, 0.7, -1.2, 0.5], [14.8, 7, 9, 5, 0.7, 1.2, 0]] as Crystal[] : []),
    ];
    const OX0 = 5.7, OX1 = 10.3, OZ = 12; // otwór sztolni w ścianie Y = 10
    const solid = (X: number, Y: number, Z: number): string | null => {
      for (const c of CRYSTALS) if (crystal(X, Y, Z, c)) return 'krysztal';
      // stemple (słupy), oczep (belka) i zastrzały
      if (box(X, Y, Z, 4.7, 5.7, 10, 11.2, 1.5, 14)) return up && ((Z > 4 && Z < 5.3) || (Z > 10 && Z < 11.3)) ? 'zelazo' : 'drewno';
      if (box(X, Y, Z, 10.3, 11.3, 10, 11.2, 1.5, 14)) return up && ((Z > 4 && Z < 5.3) || (Z > 10 && Z < 11.3)) ? 'zelazo' : 'drewno';
      if (box(X, Y, Z, 4.1, 11.9, 9.9, 11.4, 14, 16.5)) return up && (X < 4.7 || X > 11.3) ? 'zelazo' : 'drewno';
      // tory i podkłady
      if (Y >= 10 && Y <= 15.5 && Z >= 1.5 && Z <= 2.2 && ((X >= 7 && X <= 7.4) || (X >= 8.6 && X <= 9))) return 'szyna';
      if (Y >= 10 && Y <= 15.5 && Z >= 1.5 && Z <= 1.85 && X >= 6.5 && X <= 9.5 && (Y * 2) % 3 < 0.9) return 'podklad';
      // wózek z urobkiem
      if (box(X, Y, Z, 6.2, 9.8, 12, 15.2, 2.6, 6)) return Z > 5.5 || X < 6.5 || Y < 12.3 ? 'wozek_rant' : 'wozek';
      if (box(X, Y, Z, 6.5, 9.5, 12.3, 14.9, 6, 8) && Z - 6 < 2 - 1.2 * Math.abs(X - 8) / 1.5 - 0.6 * Math.abs(Y - 13.6)) return hash(X * 3, Y * 3, 7) < (up ? 0.55 : 0.35) ? 'krysztal' : 'urobek';
      if (box(X, Y, Z, 6.4, 9.6, 12.4, 13.2, 2, 3.2) || box(X, Y, Z, 6.4, 9.6, 14, 14.8, 2, 3.2)) return 'kolo';
      if (Z > hill(X, Y)) return null;
      // sztolnia: ciemny tunel w głąb skały
      if (Y < 10.1 && Y > 6 && X > OX0 && X < OX1 && Z > 1.5 && Z < OZ + 1.2 * Math.min(1, Math.min(X - OX0, OX1 - X))) return null;
      if (Y <= 6 && X > OX0 - 0.2 && X < OX1 + 0.2 && Z > 0.8 && Z < OZ + 1.5) return 'tunel';
      return hill(X, Y) <= 1.55 ? 'zwir' : 'skala';
    };
    const ROCK = ['#141313', '#232323', '#383737', '#595652', '#808E96', '#9BADB7']; // od najciemniejszego
    const L = [-0.35, 0.75, 0.9], LN = Math.hypot(...L);
    const color = (m: string, face: 'top' | 'left' | 'right', X: number, Y: number, Z: number): string => {
      const pick = (top: string, left: string, right: string): string => (face === 'top' ? top : face === 'left' ? left : right);
      switch (m) {
        case 'krysztal': return pick('#CBDBFC', '#5FCDE4', '#4A8490');
        case 'drewno': { const grain = noise(X * 0.8, Y * 0.8, Z * 2.5) > 0.62; return pick('#B07A45', grain ? '#663931' : '#8F563B', grain ? '#3E2614' : '#663931'); }
        case 'zelazo': return pick('#9BADB7', '#808E96', '#595652');
        case 'szyna': return pick('#9BADB7', '#808E96', '#383737');
        case 'podklad': return pick('#8F563B', '#663931', '#3E2614');
        case 'wozek': return pick('#595652', '#595652', '#383737');
        case 'wozek_rant': return pick('#808E96', '#808E96', '#595652');
        case 'kolo': return '#141313';
        case 'urobek': return pick('#383737', '#232323', '#141313');
        case 'tunel': return '#0A0A0A';
        case 'zwir': return hash(X * 4, Y * 4, 3) < 0.2 ? '#383737' : '#595652';
      }
      // skała: odcień z nachylenia ściany + spękania, warstwy, żyły kryształu i jasne okruchy
      const e = 0.2, hx = (hill(X + e, Y) - hill(X - e, Y)) / (2 * e), hy = (hill(X, Y + e) - hill(X, Y - e)) / (2 * e);
      const n = [-hx, -hy, 1], b = (n[0]! * L[0]! + n[1]! * L[1]! + n[2]! * L[2]!) / (Math.hypot(...n) * LN);
      if (Y < 10.1 && Y > 6 && X > OX0 - 0.3 && X < OX1 + 0.3 && Z < OZ + 1.5) return Y < 9 ? '#0A0A0A' : '#141313'; // ściany sztolni w mroku
      let t = b > 0.86 ? 4 : b > 0.6 ? 3 : b > 0.15 ? 2 : 1;
      const crack = Math.abs(noise(X * 0.7, Y * 0.7, Z * 0.3) - 0.5);
      if (crack < 0.018) return ROCK[Math.max(0, t - 2)]!;
      const vein = Math.abs(noise(X * 0.45 + 9, Y * 0.45, Z * 0.18) - 0.5);
      if (vein < (up ? 0.014 : 0.01) && Z > 4) return b > 0.5 ? '#5FCDE4' : '#4A8490';
      if (Math.abs((Z + noise(X, Y, 0) * 4) % 8) < 0.5 && t > 1) t--;                       // warstwy skały
      const r = hash(Math.floor(X * 2), Math.floor(Y * 2), Math.floor(Z / 2));
      if (r < 0.03 && t < 4) t++;
      return ROCK[t]!;
    };

    const img = new Img(64, 72);
    const depth = new Float32Array(64 * 72).fill(-1), mat: string[] = new Array<string>(64 * 72).fill('');
    const DS = 0.03;
    for (let sy = 0; sy < 72; sy++) for (let sx = 0; sx < 64; sx++) {
      const u = (sx + 0.5 - 32) / 2, v = sy + 0.5 - 40;
      let prev: [number, number, number] | null = null;
      for (let s = 32; s >= 0; s -= DS) {
        const X = (s + u) / 2, Y = (s - u) / 2, Z = s - v;
        if (Z < 0) break;
        if (X < 0 || Y < 0 || X > 16 || Y > 16) { prev = null; continue; }
        const m = solid(X, Y, Z);
        if (!m) { prev = [X, Y, Z]; continue; }
        let face: 'top' | 'left' | 'right' = 'left';
        if (!prev) face = Math.abs(X - 15.5) < Math.abs(Y - 15.5) ? 'right' : 'left';
        else if (solid(prev[0], prev[1], Z)) face = 'top';
        else if (solid(X, prev[1], prev[2])) face = 'right';
        img.set(sx, sy, color(m, face, X, Y, Z));
        depth[sy * 64 + sx] = s; mat[sy * 64 + sx] = m;
        break;
      }
    }
    // kontury: wokół bryły i tam, gdzie coś wyraźnie stoi przed czymś (inna rzecz albo uskok skały)
    const K = '#0A0A0A', line: number[] = [], OBJ = new Set(['krysztal', 'drewno', 'zelazo', 'wozek', 'wozek_rant', 'urobek', 'kolo']);
    for (let y = 0; y < 72; y++) for (let x = 0; x < 64; x++) {
      const i = y * 64 + x, d = depth[i]!;
      if (d < 0) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= 64 || yy >= 72) continue;
        const j = yy * 64 + xx, dj = depth[j]!;
        if (dj < 0) continue;
        if (dj > d + 1.6 || (mat[j] !== mat[i] && dj > d + 0.3 && OBJ.has(mat[j]!) && !OBJ.has(mat[i]!))) { line.push(i); break; }
      }
    }
    for (const i of line) img.set(i % 64, Math.floor(i / 64), K);
    // jasna krawędź grani: piksel skały, nad którym jest niebo albo coś dużo dalej
    const UP: Record<string, string> = { '#232323': '#383737', '#383737': '#595652', '#595652': '#808E96', '#808E96': '#9BADB7' };
    for (let y = 1; y < 72; y++) for (let x = 0; x < 64; x++) {
      const i = y * 64 + x; if (mat[i] !== 'skala' || line.includes(i)) continue;
      const above = depth[i - 64]!;
      if (above >= 0 && above > depth[i]! - 2.5) continue;
      const o = i * 4, hex = '#' + [0, 1, 2].map((k) => img.px[o + k]!.toString(16).padStart(2, '0')).join('').toUpperCase();
      const lit = UP[hex]; if (lit) img.set(x, y, lit);
    }
    img.outline('#000000');
    // blask kryształów: jasny piksel na czubkach, różowy błysk jak u Bartosza
    for (const [cx, cy, cz, len, , tx, ty] of CRYSTALS) {
      const X = cx + tx, Y = cy + ty, Z = cz + len - 1.2;
      const px = 32 + 2 * (X - Y), py = 40 + X + Y - Z;
      if (img.get(px, py)) img.set(px, py, '#FFFFFF');
    }
    for (const [px, py] of [[17, 18], [47, 33]] as const) if (img.get(px, py)) img.set(px, py, '#D77BBA');
    if (up) { // znak ulepszenia: tabliczka ze skrzyżowanymi kilofami nad wejściem + latarnia na stemplu
      // żelazna tabliczka na dwóch kołkach, na niej dwa skrzyżowane kilofy (trzonki na krzyż, groty jak łuk u góry)
      const [bx, by] = [19, 27];
      img.rect(bx, by, 15, 12, '#000000'); img.rect(bx + 1, by + 1, 13, 10, '#383737'); img.rect(bx + 1, by + 1, 13, 1, '#595652');
      img.rect(bx + 4, by + 12, 1, 4, '#000000'); img.rect(bx + 10, by + 12, 1, 4, '#000000');
      for (let i = 0; i < 7; i++) { img.set(bx + 4 + i, by + 3 + i, '#B07A45'); img.set(bx + 10 - i, by + 3 + i, '#B07A45'); } // trzonki
      img.set(bx + 7, by + 6, '#8F563B');
      for (const [x, y, c] of [[2, 4, 'S'], [2, 3, 's'], [3, 2, 's'], [4, 2, 's'], [5, 2, 's'], [6, 2, 's'], [7, 3, 'S'], [5, 3, 'S'],
        [12, 4, 'S'], [12, 3, 's'], [11, 2, 's'], [10, 2, 's'], [9, 2, 's'], [8, 2, 's'], [9, 3, 'S']] as const) img.set(bx + x, by + y, c === 's' ? '#CBDBFC' : '#808E96');
      const [lx, ly] = [37, 44]; // latarnia na prawym stemplu
      img.rect(lx - 1, ly - 2, 4, 5, '#000000'); img.rect(lx, ly - 1, 2, 3, '#FFD34D'); img.set(lx, ly - 1, '#FFFFFF');
    }
    return img;
  };
  sprites['objects/kopalnia.png'] = mine(false);
  sprites['objects/kopalnia_kilof.png'] = mine(true);
}
{ // kotłownia: ceglana, wysoki komin, ogień w oknie
  const { img, edge } = building({ wallL: '#6B2E2A', wallR: '#8C3B33', roof: '#4A4A4A', edge: '#2A0F0C', H: 26 });
  img.rect(44, 0, 8, 30, '#5A3A2E'); img.rect(44, 0, 8, 3, '#2A1712');
  img.rect(10, 46, 6, 6, '#FF7A1A'); img.rect(11, 47, 4, 3, '#FFD34D'); img.rect(48, 46, 6, 6, '#FF7A1A');
  img.outline(edge); sprites['objects/kotlownia.png'] = img;
}
{ // PAKOWALNIA (2x2 pola, 64x72, środek podstawy 32,56): różowa ceglana fabryka w izometrii 2:1 jak kopalnia i stos.
  // Świat: X w prawo-w-dół, Y w lewo-w-dół (pole = 8), Z w górę w pikselach; ekran: sx = 32 + 2(X − Y), sy = 40 + X + Y − Z.
  // Światło z lewej: lewa ściana (Y = 15) jasna, prawa (X = 15) w cieniu. Wersje: bazowa, z taśmą (ulepszenie), awaria (4 klatki).
  const K = '#140D06';
  type P3 = [number, number, number];
  type Box = { x: number; y: number; z: number; a: number; b: number; h: number };
  const scr = (X: number, Y: number, Z: number): [number, number] => [32 + 2 * (X - Y), 40 + X + Y - Z];
  const quad = (img: Img, pts: P3[], c: string): void => img.poly(pts.map(([X, Y, Z]) => scr(X, Y, Z)), c);
  const faces = (img: Img, { x, y, z, a, b, h }: Box, top: string, left: string, right: string): void => {
    const X1 = x + a, Y1 = y + b, Z1 = z + h;
    quad(img, [[x, Y1, z], [X1, Y1, z], [X1, Y1, Z1], [x, Y1, Z1]], left);
    quad(img, [[X1, y, z], [X1, Y1, z], [X1, Y1, Z1], [X1, y, Z1]], right);
    quad(img, [[x, y, Z1], [X1, y, Z1], [X1, Y1, Z1], [x, Y1, Z1]], top);
  };
  // Bryła z własnym konturem 1 px (rysowane od tyłu do przodu, więc bliższa odcina się od dalszej).
  const box = (img: Img, bx: Box, top: string, left: string, right: string): void => {
    const m = new Img(img.w, img.h); faces(m, bx, K, K, K);
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
      if (m.get(x, y)) continue;
      if (m.get(x + 1, y) || m.get(x - 1, y) || m.get(x, y + 1) || m.get(x, y - 1)) img.set(x, y, K);
    }
    faces(img, bx, top, left, right);
  };
  // Prostokąt na lewej ścianie (Y = Yf: od X x, szer. w) i na prawej (X = Xf: od Y y, szer. w); od Z z, wys. h.
  const onL = (img: Img, Yf: number, x: number, w: number, z: number, h: number, c: string): void => quad(img, [[x, Yf, z], [x + w, Yf, z], [x + w, Yf, z + h], [x, Yf, z + h]], c);
  const onR = (img: Img, Xf: number, y: number, w: number, z: number, h: number, c: string): void => quad(img, [[Xf, y, z], [Xf, y + w, z], [Xf, y + w, z + h], [Xf, y, z + h]], c);
  const factory = (belt: boolean): Img => {
    const img = new Img(64, 72);
    box(img, { x: 0, y: 0, z: 0, a: 16, b: 16, h: 2 }, '#E6D8C0', '#CDBD9F', '#A8987A'); // betonowy cokół
    box(img, { x: 1, y: 1, z: 2, a: 14, b: 14, h: 22 }, '#C9B9A8', '#B0709E', '#7E4C72');
    quad(img, [[2, 2, 24], [14, 2, 24], [14, 14, 24], [2, 14, 24]], '#8E817A'); // płaski dach z attyką
    quad(img, [[2, 2, 24], [14, 2, 24], [14, 3, 24], [2, 3, 24]], '#6F635D');
    quad(img, [[2, 2, 24], [3, 2, 24], [3, 14, 24], [2, 14, 24]], '#6F635D');
    for (let z = 5; z < 24; z += 3) { onL(img, 15, 1, 14, z, 0.5, '#9A5E8A'); onR(img, 15, 1, 14, z, 0.5, '#6A3E60'); } // rzędy cegieł
    for (const x of [8, 11]) { onL(img, 15, x, 2, 13, 6, K); onL(img, 15, x + 0.25, 1.5, 13.5, 5, '#7FC6C6'); onL(img, 15, x + 0.25, 0.5, 16, 2.5, '#BFEAEA'); }
    for (const y of [3, 6, 9, 12]) for (const z of [7, 15]) { onR(img, 15, y, 2, z, 6, K); onR(img, 15, y + 0.25, 1.5, z + 0.5, 5, '#3E8E8E'); }
    onL(img, 15, 2, 5, 2, 12, K); onL(img, 15, 2.5, 4, 2, 11, '#9FB4C3'); // brama załadunkowa
    for (let z = 4; z < 13; z += 2) onL(img, 15, 2.5, 4, z, 0.5, '#7F95A6');
    quad(img, [[1.5, 15, 15], [7.5, 15, 15], [7.5, 17, 13], [1.5, 17, 13]], '#C8372D'); // czerwony daszek nad bramą
    onL(img, 15, 8, 5, 20, 3, K); onL(img, 15, 8.5, 4, 20.5, 2, '#FFD34D'); onL(img, 15, 10.25, 0.5, 20.5, 2, '#C8372D'); // szyld-prezent
    for (const X of [4, 8, 12]) box(img, { x: X, y: 3, z: 24, a: 2, b: 2, h: 16 }, '#E8F4F4', '#CFE3E3', '#94B3B5'); // kominy
    if (belt) { // ulepszenie: brama podniesiona, z wnętrza wyjeżdża taśma z paczką
      onL(img, 15, 2.5, 4, 2, 8, '#2B2B2B'); onL(img, 15, 2.5, 4, 9.5, 0.5, '#7F95A6'); // otwarta brama (roleta u góry)
      for (const Y of [16.2, 17.8]) box(img, { x: 3.8, y: Y, z: 0, a: 0.5, b: 0.5, h: 3 }, '#6B6F78', '#6B6F78', '#4A4E56'); // nóżki
      box(img, { x: 3.4, y: 15, z: 3, a: 3, b: 3.6, h: 1 }, '#6B6F78', '#4A4E56', '#3A3A3A');
      for (let Y = 15.4; Y < 18.5; Y += 0.9) quad(img, [[3.4, Y, 4], [6.4, Y, 4], [6.4, Y + 0.35, 4], [3.4, Y + 0.35, 4]], '#9AA0AA'); // rolki
      box(img, { x: 4, y: 16.3, z: 4, a: 2, b: 2, h: 2.5 }, '#E0533F', '#C8372D', '#7A1F19'); // paczka ze wstążką
      quad(img, [[4.8, 16.3, 6.5], [5.2, 16.3, 6.5], [5.2, 18.3, 6.5], [4.8, 18.3, 6.5]], '#FFE08A');
      quad(img, [[4, 17.1, 6.5], [6, 17.1, 6.5], [6, 17.5, 6.5], [4, 17.5, 6.5]], '#FFE08A');
      onL(img, 18.3, 4.8, 0.4, 4, 2.5, '#FFD34D'); onR(img, 6, 17.1, 0.4, 4, 2.5, '#B07A10');
    }
    return img;
  };
  sprites['objects/pakowalnia.png'] = factory(false);
  sprites['objects/pakowalnia_tasma.png'] = factory(true);
  // Awaria: 4 klatki 64x72 obok siebie, nad fabryką pulsuje żółty trójkąt ostrzegawczy (największy w 3. klatce).
  const strip = new Img(64 * 4, 72), base = factory(false);
  [0, 1, 2, 1].forEach((grow, f) => {
    const fr = new Img(64, 72);
    for (let y = 0; y < 72; y++) for (let x = 0; x < 64; x++) { const i = (y * 64 + x) * 4; if (base.px[i + 3]) fr.px.set(base.px.subarray(i, i + 4), i); }
    const cx = 32, by = 52 + grow, hw = 15 + 2 * grow, top = 24 - 2 * grow;
    fr.poly([[cx, top - 3], [cx + hw + 3, by + 1], [cx - hw - 3, by + 1]], K);
    fr.poly([[cx, top], [cx + hw, by - 1], [cx - hw, by - 1]], grow === 2 ? '#FFE08A' : '#FFD34D');
    fr.rect(cx - 1, top + 9, 3, 12 + grow, K); fr.rect(cx - 1, by - 7, 3, 3, K); // wykrzyknik
    for (let y = 0; y < 72; y++) for (let x = 0; x < 64; x++) { const i = (y * 64 + x) * 4; if (fr.px[i + 3]) strip.px.set(fr.px.subarray(i, i + 4), (y * strip.w + f * 64 + x) * 4); }
  });
  sprites['objects/pakowalnia_awaria.png'] = strip;
}
{ // (stary magazyn – zastąpiony przez stos_*; zostawiony tylko jako wzór)
  const { img, edge } = building({ wallL: '#7D7F86', wallR: '#9A9DA5', roof: '#C8372D', edge: '#2A2A2E', H: 26 });
  img.poly([[32, 14], [36, 20], [32, 26], [28, 20]], '#FFD34D');
  img.rect(22, 58, 20, 13, '#4A4C52'); img.rect(22, 63, 20, 1, '#2A2A2E');
  img.outline(edge); void img;
}
{ // dacza 1x1: 32x40, stopa w (16, 32). Dach w magencie = kolor właściciela.
  const img = new Img(32, 40);
  const P = '#FF00FF', PS = '#B400B4';
  img.poly([[2, 30], [16, 38], [16, 24], [2, 16]], '#8B5A2B');
  img.poly([[30, 30], [16, 38], [16, 24], [30, 16]], '#A0693A');
  img.poly([[16, 2], [31, 17], [16, 25], [1, 17]], P); img.poly([[16, 2], [31, 17], [16, 25]], PS);
  img.rect(7, 22, 4, 4, '#FFB347'); img.rect(20, 26, 4, 7, '#3A1A14');
  img.outline('#1E120A'); sprites['objects/dacza.png'] = img;
}
{ // przedmioty nad głową: małe izometryczne bryły 14×14, anchor = dolny róg bryły (stoi na głowie albo na ziemi)
  const grid = (img: Img, rows: string[], pal: Record<string, string>): void => rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const c = pal[r[x]!]; if (c) img.set(x, y, c); } });
  // Prezent: czerwone pudełko (góra jasna T, lewa L, prawa ciemna R), złota wstążka na krzyż przez górę (g) i w dół ścian (y/o), kokarda (B/b).
  const gift = new Img(14, 14);
  grid(gift, [
    '..............',
    '..............',
    '....BB..BB....',
    '....BbBBbB....',
    '...ggTbbTgg...',
    '.TTTTggggTTTT.',
    '.TTTTggggTTTT.',
    '.LLggTTTTggRR.',
    '.LLyyTTTTooRR.',
    '.LLyyLLRRooRR.',
    '.LLyyLLRRooRR.',
    '...yyLLRRoo...',
    '.....LLRR.....',
  ], { T: '#EE6A4E', L: '#C8372D', R: '#7A1F19', g: '#FFD34D', y: '#FFB000', o: '#B07A00', B: '#FFD34D', b: '#B07A00' });
  gift.outline('#140D06');
  sprites['items/gift.png'] = gift;
  // Węgiel: bryłka w tym samym stylu (jaśniejsza góra, ciemne boki, błysk w).
  const coal = new Img(14, 14);
  grid(coal, [
    '..............',
    '..............',
    '..............',
    '..............',
    '..............',
    '.....aaT......',
    '...aaTwTTT....',
    '..LaTTTTTTTR..',
    '.LLLTTTTTRRRR.',
    '.LLLLLTRRRRRR.',
    '..LLLLLRRRRR..',
    '....LLLRRR....',
  ], { a: '#6B6F78', T: '#4A4E56', w: '#C9D6E3', L: '#2B2B2B', R: '#14141A' });
  coal.outline('#000000');
  sprites['items/coal.png'] = coal;
}

{ // elf 16x24, stopy w (8, 23). Magenta #FF00FF = kolor gracza, #B400B4 = cień koloru gracza.
  const img = new Img(16, 24);
  const P = '#FF00FF', PS = '#B400B4';
  img.rect(4, 13, 8, 6, P); img.rect(4, 18, 8, 2, PS);           // kurtka
  img.rect(4, 20, 3, 3, '#2A1C0E'); img.rect(9, 20, 3, 3, '#2A1C0E'); // buty
  img.rect(5, 7, 6, 6, '#F2C9A0');                                // twarz
  img.set(6, 9, '#140D06'); img.set(9, 9, '#140D06');             // oczy
  img.poly([[4, 7], [12, 7], [13, 0]], P); img.poly([[9, 7], [12, 7], [13, 0]], PS); // czapka
  img.rect(4, 6, 8, 2, '#FFFFFF');                                // otok
  img.rect(12, 0, 3, 2, '#FFFFFF');                               // pompon
  img.outline('#140D06');
  sprites['chars/elf.png'] = img;
}

{ // zaspa (pole zablokowane w trakcie gry) 32x24, stopa w (16, 16)
  const img = new Img(32, 24);
  img.poly([[2, 16], [8, 8], [16, 5], [24, 8], [30, 16], [16, 22]], '#F7FBFF');
  img.poly([[6, 16], [16, 12], [26, 16], [16, 20]], '#DCE7F1');
  img.outline('#9FB3C8');
  sprites['objects/zaspa.png'] = img;
}

// ================================================================ grafiki z planu gry (docs/PROJEKT.md)

{ // kafle: przerębel (woda po pęknięciu lodu) i ślizgawica (błyszczący lód) – 32x16, środek (16, 8)
  const water = new Img(32, 16); diamond(water, 16, 8, 32, 16, '#2E5E8C'); diamond(water, 16, 8, 26, 12, '#3E7DB8');
  water.rect(10, 7, 5, 1, '#9FD3FF'); water.rect(18, 9, 4, 1, '#9FD3FF');
  sprites['tiles/przerebel.png'] = water;
  const slide = new Img(32, 16); diamond(slide, 16, 8, 32, 16, '#BFE3F7'); diamond(slide, 16, 8, 26, 12, '#DFF3FF');
  for (const [x, y] of [[9, 6], [15, 8], [21, 7]] as const) slide.rect(x, y, 3, 1, '#FFFFFF');
  sprites['tiles/slizgawica.png'] = slide;
}

{ // STOS MIKOŁAJA w 4 etapach (2x2 pola, 64x72, środek podstawy 32,56): drewniana paleta w izometrii → piramida prezentów
  // Świat izometryczny: X w prawo-w-dół, Y w lewo-w-dół (1 pole = 8 jednostek), Z w górę w pikselach.
  // Ekran: sx = 32 + 2(X − Y), sy = 40 + X + Y − Z  →  środek podstawy 2x2 (X = Y = 8, Z = 0) ląduje w (32, 56).
  const K = '#140D06';
  const scr = (X: number, Y: number, Z: number): [number, number] => [32 + 2 * (X - Y), 40 + X + Y - Z];
  type Box = { x: number; y: number; z: number; a: number; b: number; h: number };
  const quad = (img: Img, pts: [number, number, number][], c: string): void => img.poly(pts.map(([X, Y, Z]) => scr(X, Y, Z)), c);
  const faces = (img: Img, { x, y, z, a, b, h }: Box, top: string, left: string, right: string): void => {
    const X1 = x + a, Y1 = y + b, Z1 = z + h;
    quad(img, [[x, Y1, z], [X1, Y1, z], [X1, Y1, Z1], [x, Y1, Z1]], left);     // ściana lewa (Y = Y1)
    quad(img, [[X1, y, z], [X1, Y1, z], [X1, Y1, Z1], [X1, y, Z1]], right);    // ściana prawa (X = X1)
    quad(img, [[x, y, Z1], [X1, y, Z1], [X1, Y1, Z1], [x, Y1, Z1]], top);      // wierzch
  };
  // Kontur 1 px wokół jednej bryły (rysowane od tyłu, więc bryła z przodu odcina się od tej za nią).
  const outlineBox = (img: Img, bx: Box): void => {
    const m = new Img(64, 72); faces(m, bx, K, K, K);
    for (let yy = 0; yy < 72; yy++) for (let xx = 0; xx < 64; xx++) {
      if (m.get(xx, yy)) continue;
      if (m.get(xx + 1, yy) || m.get(xx - 1, yy) || m.get(xx, yy + 1) || m.get(xx, yy - 1)) img.set(xx, yy, K);
    }
  };
  const WOOD = { top: '#B07A45', seam: '#8B5A2B', left: '#8B5A2B', right: '#5A3A22', dark: '#3E2614' };
  const pallet = (img: Img): void => {
    const p: Box = { x: 0.5, y: 0.5, z: 0, a: 15, b: 15, h: 5 };
    outlineBox(img, p); faces(img, p, WOOD.top, WOOD.left, WOOD.right);
    for (const Y of [3.5, 6.5, 9.5, 12.5]) quad(img, [[0.5, Y, 5], [15.5, Y, 5], [15.5, Y + 0.5, 5], [0.5, Y + 0.5, 5]], WOOD.seam); // deski wierzchu
    quad(img, [[0.5, 15.5, 2], [15.5, 15.5, 2], [15.5, 15.5, 3], [0.5, 15.5, 3]], WOOD.dark);        // szczelina palety (lewa ściana)
    quad(img, [[15.5, 0.5, 2], [15.5, 15.5, 2], [15.5, 15.5, 3], [15.5, 0.5, 3]], K);                // (prawa ściana)
    for (const X of [5.5, 10.5]) quad(img, [[X, 15.5, 0], [X + 0.5, 15.5, 0], [X + 0.5, 15.5, 2], [X, 15.5, 2]], WOOD.dark); // klocki
    for (const Y of [5.5, 10.5]) quad(img, [[15.5, Y, 0], [15.5, Y + 0.5, 0], [15.5, Y + 0.5, 2], [15.5, Y, 2]], K);
  };
  const flag = (img: Img): void => { // maszt z czerwoną flagą Partii, z tyłu palety
    const [px, py] = scr(2.5, 2.5, 5);
    img.rect(px - 2, 1, 4, py - 1, K); img.rect(px - 1, 2, 2, py - 2, '#8B5A2B'); img.set(px - 1, 2, '#B07A45');
    img.rect(px - 1, 0, 2, 2, '#FFD34D'); img.set(px - 2, 1, K); img.set(px + 1, 0, K);  // gałka
    img.poly([[px + 1, 2], [px + 14, 4], [px + 12, 7], [px + 14, 11], [px + 1, 10]], K);
    img.poly([[px + 1, 3], [px + 12, 5], [px + 10, 7], [px + 12, 10], [px + 1, 9]], '#C8372D');
    img.poly([[px + 1, 7], [px + 10, 7], [px + 12, 10], [px + 1, 9]], '#7A1F19');
  };
  const GIFT: Record<string, [string, string, string, string, string, string]> = { // wierzch, lewa, prawa, wstążka ×3
    r: ['#E0533F', '#C8372D', '#7A1F19', '#FFE08A', '#FFD34D', '#B07A10'],
    b: ['#6FAAE0', '#3E7DB8', '#24507A', '#FFE08A', '#FFD34D', '#B07A10'],
    g: ['#4FB37A', '#2E8B57', '#1F5E3B', '#FFFFFF', '#F3E6C8', '#B7A894'],
    y: ['#FFE08A', '#F2B21A', '#A86E0E', '#E0533F', '#C8372D', '#7A1F19'],
    p: ['#B07ADB', '#7E46B0', '#4E2672', '#FFE08A', '#FFD34D', '#B07A10'],
  };
  const gift = (img: Img, bx: Box, col: string): void => {
    const [t, l, r, rt, rl, rr] = GIFT[col]!;
    outlineBox(img, bx); faces(img, bx, t, l, r);
    const { x, y, z, a, b, h } = bx, xm = x + a / 2, ym = y + b / 2, Z1 = z + h, w = 0.5;
    quad(img, [[xm - w, y, Z1], [xm + w, y, Z1], [xm + w, y + b, Z1], [xm - w, y + b, Z1]], rt);  // wstążka na wierzchu
    quad(img, [[x, ym - w, Z1], [x + a, ym - w, Z1], [x + a, ym + w, Z1], [x, ym + w, Z1]], rt);
    quad(img, [[xm - w, y + b, z], [xm + w, y + b, z], [xm + w, y + b, Z1], [xm - w, y + b, Z1]], rl); // w dół ścian
    quad(img, [[x + a, ym - w, z], [x + a, ym + w, z], [x + a, ym + w, Z1], [x + a, ym - w, Z1]], rr);
    const [cx, cy] = scr(xm, ym, Z1); // kokarda
    for (const [dx, dy] of [[-3, -1], [-2, -2], [-2, -1], [2, -2], [2, -1], [3, -1]] as const) img.set(cx + dx - 0.5, cy + dy, rl);
    for (const [dx, dy] of [[-4, -1], [-3, -2], [-2, -3], [-1, -2], [1, -2], [2, -3], [3, -2], [4, -1]] as const) img.set(cx + dx - 0.5, cy + dy, K);
    img.set(cx - 1, cy - 1, rt); img.set(cx, cy - 1, rt);
  };
  // Prezenty [x, y, z, bok, wysokość, kolor] – kolejność rysowania od tyłu (X + Y rośnie, potem Z).
  const S = 5;
  const L1 = (x: number, y: number, c: string): [number, number, number, number, number, string] => [x, y, 5, 4.5, 10, c]; // dolna warstwa (z rantem palety)
  const STAGES: [number, number, number, number, number, string][][] = [
    [],
    [L1(10, 9.5, 'r'), L1(5, 10.5, 'b'), [9.5, 4.5, 5, 4, 8, 'y']],
    [L1(6, 1.5, 'p'), L1(10.5, 1.5, 'g'), L1(1.5, 6, 'y'), L1(6, 6, 'b'), L1(10.5, 6, 'r'), L1(6, 10.5, 'g'), L1(10.5, 10.5, 'y'),
      [8, 8, 15, S, 10, 'r'], [8, 3, 15, S, 10, 'p']],
    [L1(1.5, 1.5, 'g'), L1(6, 1.5, 'p'), L1(10.5, 1.5, 'y'), L1(1.5, 6, 'r'), L1(6, 6, 'b'), L1(10.5, 6, 'g'),
      L1(1.5, 10.5, 'y'), L1(6, 10.5, 'p'), L1(10.5, 10.5, 'r'),
      [3, 3, 15, S, 10, 'b'], [8, 3, 15, S, 10, 'r'], [3, 8, 15, S, 10, 'g'], [8, 8, 15, S, 10, 'y'], [5.5, 5.5, 25, S, 10, 'p']],
  ];
  STAGES.forEach((gifts, stage) => {
    const img = new Img(64, 72);
    pallet(img); flag(img);
    for (const [x, y, z, s, h, c] of [...gifts].sort((p, q) => p[2] - q[2] || p[0] + p[1] - (q[0] + q[1]))) gift(img, { x, y, z, a: s, b: s, h }, c);
    sprites[`objects/stos_${stage}.png`] = img;
  });
}

{ // ulepszone budynki i awaria (te same wymiary co bazowe: 64x72, środek podstawy 32,56)
  const kot = building({ wallL: '#6B2E2A', wallR: '#8C3B33', roof: '#4A4A4A', edge: '#2A0F0C', H: 26 }).img; // lepszy piec: 2 kominy, mocny ogień
  kot.rect(40, 0, 8, 30, '#5A3A2E'); kot.rect(50, 6, 6, 24, '#5A3A2E');
  for (const x of [8, 18, 40, 50]) { kot.rect(x, 44, 7, 8, '#FF7A1A'); kot.rect(x + 1, 46, 5, 4, '#FFD34D'); }
  kot.outline('#2A0F0C'); sprites['objects/kotlownia_piec.png'] = kot;

  // pakowalnia_tasma i pakowalnia_awaria: wyżej, w bloku PAKOWALNIA
  // kopalnia_kilof (nowy kilof): wyżej, w bloku KOPALNIA
}

{ // ikony 16x16 (HUD, telefon, karty pogody)
  const icon = (): Img => new Img(16, 16);
  // pogoda_mroz, pogoda_zamiec, pogoda_odwilz i kilof: niżej, w UI_ICONS (z konturem, czytelne też na jasnym tle)
  const weg = icon(); weg.poly([[2, 12], [5, 4], [11, 3], [14, 11], [8, 14]], '#2B2B2B'); weg.rect(6, 6, 2, 2, '#5B5F66'); weg.outline('#000000'); sprites['icons/wegiel.png'] = weg;
  const pre = icon(); pre.rect(2, 5, 12, 10, '#D7263D'); pre.rect(7, 5, 2, 10, '#FFD34D'); pre.rect(2, 9, 12, 2, '#FFD34D'); pre.rect(4, 2, 3, 3, '#FFD34D'); pre.rect(9, 2, 3, 3, '#FFD34D'); pre.outline('#3A0A10'); sprites['icons/prezent.png'] = pre;
  const cie = icon(); cie.poly([[8, 1], [13, 9], [12, 14], [4, 14], [3, 9]], '#F76B15'); cie.poly([[8, 6], [11, 11], [10, 14], [6, 14], [5, 11]], '#FFD34D'); sprites['icons/cieplo.png'] = cie;
  const wor = icon(); wor.poly([[4, 4], [12, 4], [14, 13], [2, 13]], '#A0693A'); wor.rect(6, 2, 4, 3, '#8B5A2B'); wor.rect(5, 4, 6, 1, '#5A3A22'); wor.outline('#2A1A0C'); sprites['icons/worek.png'] = wor;
}

// ================================================================ ikony UI zamiast emoji (16x16, klasy .px-ico--<id> w ui/pixel.css)
// Rysowane z „mapek” ASCII: 1 znak = 1 piksel, kolory tylko z _paleta.gpl, kontur dokłada outline().
// Lista: public/assets/README.md, sekcja „Ikony do podmiany”.
const ICON_INK: Record<string, string> = {
  K: '#140D06', P: '#F3E6C8', A: '#FFB000', R: '#C8372D', r: '#7A1F19', S: '#E8F0F7', s: '#C9D6E3', I: '#A9D3F0', W: '#3E7DB8',
  B: '#8F8170', G: '#6B6F78', g: '#2E8B57', d: '#1F5E3B', D: '#5A3A22', w: '#8B5A2B', l: '#B07A45', F: '#FF7A1A', Y: '#FFD34D', C: '#2B2B2B', H: '#FFFFFF',
  L: '#E8584A', // jasna czerwień (blask na kokardzie)
  c: '#C9B48E', // kremowy cień (ptaszek na medalu normy)
};
function asciiIcon(rows: string[]): Img {
  const img = new Img(16, 16);
  rows.forEach((row, y) => [...row].forEach((ch, x) => { const hex = ICON_INK[ch]; if (hex) img.set(x, y, hex); }));
  img.outline('#140D06');
  return img;
}
const UI_ICONS: Record<string, string[]> = {
  pauza: [ // ⏸
    '', '',
    '...PPs....PPs...', '...PPs....PPs...', '...PPs....PPs...', '...PPs....PPs...', '...PPs....PPs...', '...PPs....PPs...',
    '...PPs....PPs...', '...PPs....PPs...', '...PPs....PPs...', '...PPs....PPs...', '...PPs....PPs...', '...PPs....PPs...',
  ],
  start: [ // ▶
    '',
    '....g...........', '....gg..........', '....ggg.........', '....gggg........', '....ggggg.......', '....gggggg......', '....ggggggg.....',
    '....ggggggd.....', '....gggggd......', '....ggggd.......', '....gggd........', '....ggd.........', '....gd..........', '....d...........',
  ],
  powrot: [ // ↩
    '', '',
    '....A...........', '...AA...........', '..AAAAAAAAAA....', '.AAAAAAAAAAAA...', '..AAAAAAAAAAAA..', '...AA......AAA..',
    '....A.......AA..', '............AA..', '...........AAA..', '.....AAAAAAAAA..', '.....AAAAAAAA...',
  ],
  zamknij: [ // ✕
    '', '',
    '..RR........RR..', '..RRR......RRR..', '...RRR....RRR...', '....RRR..RRR....', '.....RRRRRR.....', '......RRRR......',
    '......RRRR......', '.....RRRRRR.....', '....RRR..RRR....', '...RRR....RRR...', '..RRR......RRR..', '..RR........RR..',
  ],
  aparat: [ // 📷
    '', '', '',
    '....GGGG........', '.GGGGGGGGGGGGGG.', '.GCCCCCCCCCCCYG.', '.GCCCCGGGGCCCCG.', '.GCCCGWWWWGCCCG.', '.GCCCGWHIWGCCCG.',
    '.GCCCGWIWWGCCCG.', '.GCCCGWWWWGCCCG.', '.GCCCCGGGGCCCCG.', '.GGGGGGGGGGGGGG.',
  ],
  mapa: [ // 🗺
    '', '',
    '.PPPPBPPPPBPPPP.', '.PPPPBPPPPBPPPP.', '.PggPBPPPPBPRPR.', '.gggPBPPPPBPPRP.', '.PggPBPPPPBPRPR.', '.PPPPBPPPPBPPPP.',
    '.PPPPBPRRPRRPPP.', '.PPPRRPPPPBPPPP.', '.PPPPBPPPPBPPPP.', '.PWWPBPPPPBPPPP.', '.WWWWBPPPPBPPPP.', '.PPPPBPPPPBPPPP.',
  ],
  uwaga: [ // ⚠
    '',
    '.......AA.......', '......AAAA......', '......AAAA......', '.....AAKKAA.....', '.....AAKKAA.....', '....AAAKKAAA....', '....AAAKKAAA....',
    '...AAAAKKAAAA...', '...AAAAAAAAAA...', '..AAAAAKKAAAAA..', '..AAAAAKKAAAAA..', '.AAAAAAAAAAAAAA.', '.FFFFFFFFFFFFFF.',
  ],
  muzyka: [ // 🎵
    '', '',
    '.....YYYYYYYY...', '.....YYYYYYYY...', '.....Y......Y...', '.....Y......Y...', '.....Y......Y...', '.....Y......Y...',
    '.....Y......Y...', '..YYYY...YYYY...', '.YYYYY..YYYYY...', '.YYYYA..YYYYA...', '..YAA....YAA....',
  ],
  ok: [ // ✓
    '', '', '',
    '.............gg.', '............ggg.', '...........ggg..', '..........ggg...', '.gg......ggg....', '.ggg....ggg.....',
    '..ggg..ggg......', '...ggggggd......', '....ggggd.......', '.....ggd........',
  ],
  radio: [ // 📻 (radio Partii): drewniane retro z zaokrągloną górą, jasna maskownica, złota skala
    '', '.....wwwwww.....', '...wwllllllww...', '..wllPPPPPPllw..', '..wlPPBPPBPPlw..', '.wlPPPBPPBPPPlw.', '.wlPBPBPPBPBPlw.',
    '.wlPBPBPPBPBPlw.', '.wlPPPPPPPPPPlw.', '.wllllllllllllw.', '.wlYlAAAAAAlYlw.', '.wllllllllllllw.', '.wwwwwwwwwwwwww.', '..DD........DD..',
  ],
  wycisz: [ // 🔇
    '', '', '',
    '......P.........', '.....PP.........', '....PPP.RR...RR.', '.PPPPPP..RR.RR..', '.PPPPPP...RRR...', '.PPPPPP...RRR...',
    '.PPPPPP..RR.RR..', '....PPP.RR...RR.', '.....PP.........', '......P.........',
  ],
  gwiazda: [ // ⭐ czteroramienny złoty błysk z białym środkiem (zasady, korona zwycięzcy)
    '', '.......Y........', '.......Y........', '......YAY..Y....', '......YAY.......', '.....YAHAY......', '...YYAHHHAYY....',
    '.YYAAHHHHHAAYY..', '...YYAHHHAYY....', '.....YAHAY......', '......YAY.......', '...Y..YAY.......', '.......Y........', '.......Y........',
  ],
  zaspa: [ // ❄ (zaspa na drodze)
    '',
    '..H.........H...', '................', '......H.........', '...........H....', '......SSSS......', '....SSSSSSSS....', '...SSSSSSSSSSS..',
    '..SSSSSSSSSSSSs.', '.SSSSSSSSSSSSss.', '.SSSSSSSSSSssss.', '.SSSSSSSSSsssss.', '.ssssssssssssss.', '.IIIIIIIIIIIIII.',
  ],
  awaria: [ // ⚙ (zepsuta maszyna)
    '',
    '......GGGG......', '..GG..GGGG..RR..', '..GGsGGGGGGRRG..', '...GsGGGGGRRG...', '.GGsGGGGGRRGGGG.', '.GGsGG....GGGGG.', '.GGGGG....GGGGG.',
    '.GGGGG....GGGGG.', '.GGGGG....GGGGG.', '.GGGGRRGGGGGGGG.', '...GRRGGGGGGG...', '..GRRGGGGGGGGG..', '..RR..GGGG..GG..', '......GGGG......',
  ],
  zawal: [ // 🪨 (zawał w kopalni)
    '',
    '..........GG....', '.........GGs....', '....GG...GG.....', '...GGs..........', '................', '......GGGG......', '....GGGsGGG.....',
    '...GGGsGGGGG....', '..GGGGGGGCGGGG..', '..GGsGGCGGGsGGG.', '.GGsGGCGGGsGGGG.', '.GGGGGGGGGGGCGG.', '.BBBBBBBBBBBBBB.',
  ],
  slizgawica: [ // 🧊 (ślizgawica)
    '',
    '......SSSS......', '....SSHHSSSS....', '..SSSSHSSSSSSS..', '..ISSSSSSSSSSW..', '..IIISSSSSSWWW..', '..IIIIISSWWWWW..', '..IIIIIIWWWWWW..',
    '..IIHIIIWWWWWW..', '..IHIIIIWWWWWW..', '..IIIIIIWWWWWW..', '..IIIIIIWWWWWW..', '....IIIIWWWW....', '......IIWW......',
  ],
  kilof: [ // ⛏ (ulepszenie kopalni, plakietka wydobycia): krępy, grot-półksiężyc w prawym górnym rogu przebity grubym trzonkiem, iskry spod szpica
    '................', '................', '................', '....GGGSSS.D....', '...GGGssssHH....', '........sssH....',
    '........DsssS...', '.......Dw.ssS...', '......Dl...sS...', '.....Dw....sG...', '....Dl.....GG..A', '...Dw......GG...',
    '..Dl.......G..Y.', '.Dw.............', '.l..........H...', '.............Y..',
  ],
  pogoda_mroz: [ // ❄ / 🥶 (karta pogody: mróz)
    '', '',
    '.......I........', '......III.......', '...I...I...I....', '....I..I..I.....', '.....I.I.I......', '......IHI.......',
    '.IIIIIIHIIIIII..', '......IHI.......', '.....I.I.I......', '....I..I..I.....', '...I...I...I....', '......III.......', '.......I........',
  ],
  pogoda_zamiec: [ // 🌨 (karta pogody: zamieć)
    '', '',
    '..SSSSSSSSs.....', '..........ss..H.', '.....SSSSSs.....', '................', '.SSSSSSSSSSSSs..', '.............ss.',
    '..H....SSSSSSs..', '................', '..SSSSSSSSSs....', '...........ss.H.', '....SSSSSSSs....', '.H..............',
  ],
  pogoda_odwilz: [ // 💧 (karta pogody: odwilż)
    '',
    '.......WW.......', '......WWWW......', '......WWWW......', '.....WWWWWW.....', '.....WWWWWW.....', '....WWWWWWWW....', '...WWIWWWWWWW...',
    '...WIIWWWWWWW...', '..WWIWWWWWWWWW..', '..WWIWWWWWWWWW..', '..WWWWWWWWWWWW..', '...WWWWWWWWWW...', '....WWWWWWWW....', '......WWWW......',
  ],
  budzik: [ // ⏰ czerwony budzik z dwoma złotymi dzwonkami i nóżkami, tarcza z czarnymi wskazówkami (ramka czasu w HUD-zie ekranu gry);
    // obudowa 12 px szerokości (kolumny 2–13), wyższa niż szersza
    '...YY......YY...', '..YYY.KKKK.YYY..', '..YY...KK...YY..', '....RRRRRRRR....', '...RPPPPPPPPR...', '..RPPPPKPPPPPR..',
    '..RPPPPKPPPPPR..', '..RPPPPKPPPPPR..', '..RPPPPKKKPPPR..', '..RPPPPPPPPPPR..', '..RPPPPPPPPPPR..', '...RPPPPPPPPR...',
    '...rRPPPPPPRr...', '....rrRRRRrr....', '...GG......GG...',
  ],
  zebatka: [ // ⚙ dwie zazębione zębatki: duża złota (lewy dół) i mała czerwona (prawa góra), jak kokardki (nagłówek USTAWIENIA w pasku bocznym)
    '', '..........L.L...', '.........LLLRR..', '........LLL.RRr.', '.....YYY.L...r..', '..YY.YYYLRR.rrr.', '..YYYYYAARRrrr..',
    '...YYYAAAAr.r...', '.YYYY...AAFF....', '.YYYA...AFFF....', '.YYAA...FFFF....', '...AAAAFFF......', '..AAAAFFFFF.....',
    '..AA.FFF.FF.....', '.....FFF........',
  ],
  kokarda: [ // 🎀 czerwona kokarda z otwartymi pętlami (dziurki = kontur) i złotym węzłem, na środku linii pod logo NORMA
    // i nagłówkami panelu; węzeł w wierszach 5–8 (linia przechodzi przez jego środek)
    '', '', '',
    '.RRRRR....RRRRR.', '.RLLLRR..RRrrrR.', '.RL..rRYYRr..rR.', '.RL..rYAAYr..rR.', '.RLLrrYAAYrrrrR.', '.RRRRRRYYRRRRRR.',
    '..rrrrRRRRrrrr..', '.....RRr.RRr....', '....RRr...RRr...', '...RRr.....RRr..', '...rr.......rr..',
  ],
  ptaszek: [ // ✓ gruby kremowy ptaszek z cieniem (medal NORMA na pasku celu dnia – kontrast na zielonym tle)
    '', '', '',
    '............PPP.', '...........PPPc.', '..........PPPc..', '.PPP.....PPPc...', '.cPPP...PPPc....', '..cPPP.PPPc.....',
    '...cPPPPPc......', '....cPPPc.......', '.....cPc........',
  ],
};
for (const [id, rows] of Object.entries(UI_ICONS)) sprites[`icons/${id}.png`] = asciiIcon(rows);

{ // gwiazdka świąteczna (logo NORMA na ekranie gry): 16x16 + pasek migotania 4 klatki (64x16, .px-ico--gwiazdka-migot)
  // Fasetki: każde ramię dzielone wzdłuż osi – strona od światła (lewo-góra) złota, dalej bursztyn i cień (ogień).
  const star = (): Img => asciiIcon([
    '',
    '.......YA.......', '.......YA.......', '......YYAA......', '......YHAA......', '.YYYYYYHYAAAAAA.', '..YYYYYYYAAAAF..', '...AAYYYYYAFF...',
    '....AAYYYAFF....', '....AAYYAAFF....', '...AAAYAAAFFF...', '...AAAA..FFFF...', '..AAAA....FFFF..', '..AAA......FFF..', '..AA........FF..',
  ]);
  sprites['icons/gwiazdka.png'] = star();
  // Migotanie: iskry (bez konturu, świecą na ciemnym tle) wędrują po rogach; klatka 0 = sama gwiazdka.
  const SPARKS: [number, number, 'S' | 'L'][][] = [[], [[2, 2, 'S']], [[2, 2, 'L'], [13, 2, 'S']], [[13, 2, 'L'], [7, 13, 'S']]];
  const strip = new Img(64, 16);
  SPARKS.forEach((sparks, f) => {
    paste(strip, star(), f * 16, 0);
    for (const [x, y, size] of sparks) {
      const sx = f * 16 + x;
      strip.set(sx, y, '#FFFFFF');
      if (size === 'L') for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) strip.set(sx + dx, y + dy, '#FFD34D');
    }
  });
  sprites['icons/gwiazdka_migot.png'] = strip;
}

// ================================================================ szablony do LibreSprite (_szablony/)
// Półprzezroczyste prowadnice: romb podstawy (turkus), punkt kotwicy (czerwony), oś środka (szara).
// W LibreSprite: otwórz szablon, rysuj na NOWEJ warstwie nad nim, przed eksportem ukryj warstwę szablonu.
const templates: Record<string, Img> = {};
function template(w: number, h: number, footprints: [number, number, number, number?][], anchor: [number, number]): Img {
  const img = new Img(w, h);
  for (let y = 0; y < h; y++) img.setA(Math.floor(w / 2), y, '#808080', 70);
  for (const [cx, cy, tw] of footprints) {
    // obrys rombu 2:1 (piksel po pikselu, jak w izometrii pixel art)
    for (let x = 0; x <= tw / 2; x++) {
      const dy = Math.floor(x / 2);
      for (const [sx, sy] of [[cx - tw / 2 + x, cy - dy], [cx + tw / 2 - x, cy - dy], [cx - tw / 2 + x, cy + dy], [cx + tw / 2 - x, cy + dy]] as const) img.setA(sx, sy, '#00E5FF', 170);
    }
  }
  img.setA(anchor[0], anchor[1], '#FF0000', 255);
  return img;
}
templates['_szablony/kafel_32x16.png'] = template(32, 16, [[16, 8, 32, 16]], [16, 8]);
templates['_szablony/budynek_2x2_64x72.png'] = template(64, 72, [[32, 56, 64, 32], [16, 48, 32, 16], [48, 48, 32, 16], [16, 64, 32, 16], [48, 64, 32, 16]], [32, 56]);
templates['_szablony/obiekt_1x1_32x48_drzewo.png'] = template(32, 48, [[16, 44, 32, 16]], [16, 44]);
templates['_szablony/obiekt_1x1_32x40_dacza.png'] = template(32, 40, [[16, 32, 32, 16]], [16, 32]);
templates['_szablony/obiekt_1x1_32x24_zaspa.png'] = template(32, 24, [[16, 16, 32, 16]], [16, 16]);
templates['_szablony/postac_16x24_elf.png'] = template(16, 24, [], [8, 23]);
templates['_szablony/przedmiot_8x8.png'] = template(8, 8, [], [4, 8 - 1]);
templates['_szablony/ikona_16x16.png'] = template(16, 16, [], [8, 8]);
Object.assign(sprites, templates);

// ================================================================ paleta (LibreSprite: Palette → Load, format .gpl)
const PALETTE: [string, string][] = [
  ['#140D06', 'tło / kontur'], ['#F3E6C8', 'tekst / papier'], ['#FFB000', 'akcent'], ['#C8372D', 'czerwień Partii'], ['#7A1F19', 'czerwień ciemna'],
  ['#E8F0F7', 'śnieg jasny'], ['#DCE7F1', 'śnieg'], ['#C9D6E3', 'śnieg cień'], ['#A9D3F0', 'lód'], ['#3E7DB8', 'woda'],
  ['#B7A894', 'droga'], ['#8F8170', 'droga cień'], ['#6B6F78', 'skała'], ['#2E8B57', 'choinka'], ['#1F5E3B', 'choinka cień'],
  ['#5A3A22', 'drewno ciemne'], ['#8B5A2B', 'drewno'], ['#B07A45', 'drewno jasne'], ['#6B2E2A', 'cegła cień'], ['#8C3B33', 'cegła'],
  ['#FF7A1A', 'ogień'], ['#FFD34D', 'złoto / światło'], ['#F2C9A0', 'skóra'], ['#2B2B2B', 'węgiel'], ['#FFFFFF', 'biel'],
  ['#FF00FF', 'KOLOR GRACZA (magenta)'], ['#B400B4', 'KOLOR GRACZA cień'],
];
const gpl = ['GIMP Palette', 'Name: NORMA', 'Columns: 8', '#', ...PALETTE.map(([hex, name]) => {
  const n = parseInt(hex.slice(1), 16);
  return `${String((n >> 16) & 255).padStart(3)} ${String((n >> 8) & 255).padStart(3)} ${String(n & 255).padStart(3)}\t${name}`;
})].join('\n') + '\n';
const palFile = path.join(ASSETS, '_paleta.gpl');
if (!fs.existsSync(palFile) || FORCE) { fs.writeFileSync(palFile, gpl); console.log('zapisano: _paleta.gpl'); }

// ---------------------------------------------------------------- zapis
let written = 0;
for (const [rel, img] of Object.entries(sprites)) {
  const file = path.join(ASSETS, rel);
  if (fs.existsSync(file) && !FORCE) { console.log(`pomijam (istnieje): ${rel}`); continue; }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, encodePng(img));
  console.log(`zapisano: ${rel} (${img.w}x${img.h})`);
  written++;
}

// ================================================================ animacje (paski klatek z ręcznie rysowanych PNG)
// Pasek = klatki obok siebie (szerokość × liczba klatek), w manifest.json `frames` i `fps`. Rysunek zespołu NIE jest
// przerysowywany: każda klatka to ten sam PNG, a ruch dokłada skrypt (np. dym nad kominem). Zasady: public/assets/README.md.
// Plik bazowy się zmienił (nowszy niż pasek) albo paska brak → pasek generowany od nowa.

/** Minimalny dekoder PNG (8 bitów, RGBA albo RGB, bez przeplotu) – na tyle, ile eksportuje LibreSprite. */
function decodePng(buf: Buffer): Img {
  let pos = 8, w = 0, h = 0, ct = 0;
  const idat: Buffer[] = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos), type = buf.toString('latin1', pos + 4, pos + 8), data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4); ct = data[9]!;
      if (data[8] !== 8 || (ct !== 6 && ct !== 2) || data[12] !== 0) throw new Error(`obsługiwane tylko PNG RGBA/RGB 8 bit bez przeplotu (bit ${data[8]}, typ ${ct})`);
    }
    if (type === 'IDAT') idat.push(data);
    pos += 12 + len;
  }
  const bpp = ct === 6 ? 4 : 3, stride = w * bpp, raw = zlib.inflateSync(Buffer.concat(idat)), img = new Img(w, h);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)]!, line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? line[x - bpp]! : 0, b = prev[x]!, c = x >= bpp ? prev[x - bpp]! : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const add = f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? b : c) : 0;
      line[x] = (line[x]! + add) & 255;
    }
    for (let x = 0; x < w; x++) img.px.set([line[x * bpp]!, line[x * bpp + 1]!, line[x * bpp + 2]!, bpp === 4 ? line[x * bpp + 3]! : 255], (y * w + x) * 4);
    prev = line;
  }
  return img;
}

/** Wkleja obrazek (bez przezroczystych pikseli) w (dx, dy). */
function paste(dst: Img, src: Img, dx: number, dy: number): void {
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
    const i = (y * src.w + x) * 4;
    if (src.px[i + 3]! > 0) dst.px.set(src.px.subarray(i, i + 4), ((dy + y) * dst.w + dx + x) * 4);
  }
}

/**
 * Przykład: kotłownia z dymem z komina, 4 klatki. Płótno klatki 64×88 = rysunek 64×72 przesunięty o 16 px w dół
 * (miejsce na dym nad kominem), więc anchor w manifeście to 32,72 zamiast 32,56. Komin: środek x = 48, góra y = 1 rysunku.
 */
function kotlowniaSmoke(base: Img): Img {
  const FRAMES = 4, FW = base.w, FH = base.h + 16, TOP = 16, CX = 48, CY = TOP + 1;
  const strip = new Img(FW * FRAMES, FH);
  for (let f = 0; f < FRAMES; f++) {
    const smoke = new Img(FW, FH);
    // Dwa kłęby dymu przesunięte o pół cyklu: rosną i odpływają w górę w prawo, w pętli bez skoku.
    for (const off of [0, 2]) {
      const t = (f + off) % FRAMES;
      const r = 2 + Math.floor(t / 2), x = CX + t, y = CY - 3 - t * 4;
      const fill = t === FRAMES - 1 ? '#C9D6E3' : '#E8F0F7';
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + 1) smoke.set(x + i, y + j, fill);
    }
    smoke.outline('#6B6F78');
    paste(strip, smoke, f * FW, 0);
    paste(strip, base, f * FW, TOP); // rysunek zespołu 1:1, z przodu (dym nie zasłania komina)
  }
  return strip;
}

const ANIMATIONS: { from: string; to: string; make: (base: Img) => Img }[] = [
  { from: 'objects/kotlownia.png', to: 'objects/kotlownia_anim.png', make: kotlowniaSmoke },
];
for (const a of ANIMATIONS) {
  const src = path.join(ASSETS, a.from), dst = path.join(ASSETS, a.to);
  if (!fs.existsSync(src)) continue;
  if (fs.existsSync(dst) && !FORCE && fs.statSync(dst).mtimeMs >= fs.statSync(src).mtimeMs) { console.log(`pomijam (aktualny): ${a.to}`); continue; }
  const img = a.make(decodePng(fs.readFileSync(src)));
  fs.writeFileSync(dst, encodePng(img));
  console.log(`zapisano animację: ${a.to} (${img.w}x${img.h}) z ${a.from}`);
  written++;
}
console.log(`gotowe, nowych plików: ${written}`);
