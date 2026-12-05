// Generuje proste grafiki zastępcze (pixel art) do public/assets/.
// Grafik podmienia je później własnymi plikami PNG o tych samych nazwach. Zasady w docs/assets.md.
// Użycie: npm run placeholders [-- --force]   (bez --force nie nadpisuje istniejących plików)
//        npm run placeholders -- --only=objects/,tiles/   (nadpisuje tylko pliki o tych prefiksach)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ASSETS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/assets');
const FORCE = process.argv.includes('--force');
/** `--only=objects/,tiles/snow_a.png` – zapisuje (nadpisując) tylko pliki o tych prefiksach; reszta zostaje. */
const ONLY = process.argv.find((a) => a.startsWith('--only='))?.slice('--only='.length).split(',').filter(Boolean) ?? null;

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

// ---------------------------------------------------------------- sprite'y
const sprites: Record<string, Img> = {};

// ================================================================ świat: kafle, drzewa, budynki (pixel art w izometrii 2:1)
// Światło z lewej-góry: góra najjaśniejsza, lewa ściana (od strony widza, wy = max) średnia, prawa (wx = max) ciemna.
// Kafle bez obrysu – sąsiednie pola zlewają się w teren (żadnej siatki na planszy).

/** Deterministyczny „los” (mulberry32) – te same piksele przy każdym uruchomieniu. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function line(img: Img, [x0, y0]: [number, number], [x1, y1]: [number, number], hex: string): void {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    img.set(x0, y0, hex);
    if (x0 === x1 && y0 === y1) return;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}
/** Piksel tylko na pustym miejscu (cień na ziemi pod obrysem budynku). */
function under(img: Img, x: number, y: number, hex: string): void { if (!img.get(Math.round(x), Math.round(y))) img.set(x, y, hex); }

type V3 = readonly [number, number, number];
/** Rzut izometryczny: wx (w prawo-w dół) i wy (w lewo-w dół) w polach (1 pole = romb 32x16), z w pikselach w górę; (ox, oy) = tylny róg pola (0, 0). */
class Iso {
  constructor(readonly img: Img, readonly ox: number, readonly oy: number) {}
  p([wx, wy, z]: V3): [number, number] { return [this.ox + (wx - wy) * 16, this.oy + (wx + wy) * 8 - z]; }
  face(pts: V3[], hex: string): void { this.img.poly(pts.map((v) => this.p(v)), hex); }
  line(a: V3, b: V3, hex: string): void { line(this.img, this.p(a), this.p(b), hex); }
  /** Prostopadłościan [x0,x1]×[y0,y1]×[z0,z1]: lewa ściana (wy = y1), prawa (wx = x1), góra. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, top: string, left: string, right: string): void {
    this.face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], left);
    this.face([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], right);
    this.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], top);
  }
  /** Prostokąt na lewej ścianie (wy = y): u0..u1 wzdłuż wx, z0..z1. */
  onLeft(y: number, u0: number, u1: number, z0: number, z1: number, hex: string): void { this.face([[u0, y, z0], [u1, y, z0], [u1, y, z1], [u0, y, z1]], hex); }
  /** Prostokąt na prawej ścianie (wx = x): v0..v1 wzdłuż wy, z0..z1. */
  onRight(x: number, v0: number, v1: number, z0: number, z1: number, hex: string): void { this.face([[x, v0, z0], [x, v1, z0], [x, v1, z1], [x, v0, z1]], hex); }
  /** Cień na śniegu (tylko na pustych pikselach – rysować PO obrysie): podstawa przesunięta w prawo. */
  shadow(x0: number, x1: number, y0: number, y1: number, hex = '#C9D6E3'): void {
    const tmp = new Img(this.img.w, this.img.h);
    const base: V3[] = [[x0 + 0.1, y0 - 0.05, 0], [x1 + 0.28, y0 - 0.05, 0], [x1 + 0.28, y1 + 0.02, 0], [x0 + 0.1, y1 + 0.02, 0]];
    tmp.poly(base.map((v) => this.p(v)), hex);
    for (let y = 0; y < tmp.h; y++) for (let x = 0; x < tmp.w; x++) if (tmp.get(x, y)) under(this.img, x, y, hex);
  }
}
const SNOW = { hi: '#FFFFFF', top: '#E8F0F7', mid: '#DCE7F1', lo: '#C9D6E3', edge: '#9FB3C8' } as const;

// ---------------------------------------------------------------- kafle 32x16 (bez obrysu, ziarno zamiast siatki)
/** Maska kafla 32x16, która styka się z sąsiadami bez szpar i bez nakładania. */
function tileMask(x: number, y: number): boolean { const r = y < 8 ? y : 15 - y; return x >= 15 - 2 * r && x <= 16 + 2 * r; }
function tile(base: string, grains: [string, number][], seed: number): Img {
  const img = new Img(32, 16), r = rng(seed);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) if (tileMask(x, y)) img.set(x, y, base);
  for (const [hex, n] of grains) for (let i = 0; i < n; i++) {
    const x = Math.floor(r() * 32), y = Math.floor(r() * 16);
    if (tileMask(x, y)) img.set(x, y, hex);
  }
  return img;
}
// Śnieg: ten sam kolor bazowy na obu wariantach (inaczej szachownica), różni się tylko ziarno.
sprites['tiles/snow_a.png'] = tile(SNOW.top, [[SNOW.mid, 14], [SNOW.hi, 4]], 11);
sprites['tiles/snow_b.png'] = tile(SNOW.top, [[SNOW.mid, 10], [SNOW.lo, 3], [SNOW.hi, 5]], 23);
// Droga: ubity śnieg z piaskiem – jasna, żeby elfy i napisy były czytelne.
sprites['tiles/road.png'] = tile('#CDBFAA', [['#B7A894', 26], ['#E0D6C6', 12], ['#A89A85', 6]], 37);
{ // lód: odblaski ukośnie (2:1)
  const img = tile('#A9D3F0', [['#BFE3F7', 18], ['#93C3E6', 8]], 41);
  for (const [x, y, n] of [[8, 9, 6], [17, 6, 4], [19, 11, 3]] as const) for (let i = 0; i < n; i++) if (tileMask(x + i, y - (i >> 1))) img.set(x + i, y - (i >> 1), '#E8F6FF');
  sprites['tiles/ice.png'] = img;
}
sprites['tiles/rock.png'] = tile('#6B6F78', [['#7E838C', 22], ['#4A4E56', 18], [SNOW.lo, 5]], 53);
{ // przerębel: ciemna woda z kawałkami kry przy brzegu
  const img = tile('#2E5E8C', [['#3E7DB8', 24], ['#24496E', 10]], 61);
  img.rect(10, 7, 5, 1, '#9FD3FF'); img.rect(18, 9, 4, 1, '#9FD3FF');
  for (const [x, y] of [[6, 8], [7, 8], [24, 7], [25, 8], [15, 2], [16, 13]] as const) img.set(x, y, '#DFF3FF');
  sprites['tiles/przerebel.png'] = img;
}
{ // ślizgawica: błyszczący lód z długimi odblaskami
  const img = tile('#CFEBFA', [['#BFE3F7', 16], [SNOW.hi, 10]], 67);
  for (const [x, y, n] of [[6, 9, 8], [15, 7, 7], [20, 12, 4]] as const) for (let i = 0; i < n; i++) if (tileMask(x + i, y - (i >> 1))) img.set(x + i, y - (i >> 1), SNOW.hi);
  sprites['tiles/slizgawica.png'] = img;
}

// ---------------------------------------------------------------- choinka 32x48, stopa (16, 44): świerk z trzech pięter i czapami śniegu
{
  const img = new Img(32, 48);
  img.rect(14, 37, 4, 7, '#5A3A22'); img.rect(14, 37, 1, 7, '#8B5A2B');
  // piętra: [góra, dół, połowa szerokości u dołu]
  const tiers: [number, number, number][] = [[3, 18, 7], [11, 29, 10], [19, 39, 13]];
  for (const [t, b, hw] of tiers) {
    for (let y = t; y <= b; y++) {
      const f = (y - t) / (b - t), w = Math.round(1 + f * hw);
      for (let x = 16 - w; x < 16 + w; x++) img.set(x, y, x < 16 - w / 3 ? '#2E8B57' : x < 16 + w / 3 ? '#237048' : '#1F5E3B');
    }
    // poszarpany dół piętra: co drugi piksel zwisa
    const hw2 = hw + 1;
    for (let x = 16 - hw2 + 1; x < 16 + hw2 - 1; x += 2) img.set(x, b + 1, x < 16 ? '#237048' : '#1F5E3B');
    // śnieg: czapa na szczycie piętra i nawis na lewej (oświetlonej) krawędzi
    for (let y = t; y <= t + 3; y++) {
      const w = Math.round(1 + ((y - t) / (b - t)) * hw);
      for (let x = 16 - w; x < 16 + w; x++) img.set(x, y, x < 16 ? SNOW.hi : SNOW.top);
    }
    for (let y = t + 4; y <= b; y++) {
      const w = Math.round(1 + ((y - t) / (b - t)) * hw);
      img.set(16 - w, y, SNOW.top); if ((y + t) % 3 === 0) img.set(17 - w, y, SNOW.top);
    }
    for (let x = 16 - hw; x < 16 - 2; x += 4) { img.set(x, b, SNOW.top); img.set(x + 1, b, SNOW.lo); }
  }
  img.outline('#0E2416');
  sprites['objects/tree.png'] = img;
}

// ---------------------------------------------------------------- zaspa 32x24, stopa (16, 16)
{
  const img = new Img(32, 24);
  for (let y = 0; y < 24; y++) for (let x = 0; x < 32; x++) {
    const dx = (x + 0.5 - 16) / 14, dy = (y + 0.5 - 15) / 7, bump = (y + 0.5 < 15 ? 0.18 * Math.sin(x * 0.7) : 0);
    if (dx * dx + dy * dy <= 1 + bump) img.set(x, y, dx + dy < -0.55 ? SNOW.hi : dx + dy > 0.6 || dy > 0.55 ? SNOW.lo : SNOW.top);
  }
  img.outline('#8FA5BC');
  sprites['objects/zaspa.png'] = img;
}

// ---------------------------------------------------------------- dacza 1x1: 32x40, stopa (16, 32). Magenta = kolor właściciela (szczyt i okap).
// Chatka z bali, kalenica wzdłuż wx: dach i szczyt w kolorze właściciela (czapa śniegu tylko u góry), żeby z daleka było widać, czyja.
{
  const img = new Img(32, 40), iso = new Iso(img, 16, 24);
  const P = '#FF00FF', PS = '#B400B4';
  const [x0, x1, y0, y1, H, R] = [0.18, 0.82, 0.2, 0.8, 12, 18];
  iso.box(x0, x1, y0, y1, 0, H, '#8B5A2B', '#8B5A2B', '#5A3A22');
  for (let z = 2; z < H; z += 3) {
    iso.line([x0, y1, z], [x1, y1, z], '#5A3A22'); iso.line([x0, y1, z + 1], [x1, y1, z + 1], '#B07A45');
    iso.line([x1, y0, z], [x1, y1, z], '#3A2414');
  }
  // komin na tylnej połaci (bez dymu – GAME.md: „dym z komina daczy” na liście NIE robimy)
  iso.box(0.34, 0.44, 0.3, 0.4, R - 7, R + 1, '#2B2B2B', '#8C3B33', '#6B2E2A');
  // dach w kolorze właściciela (gonty), na górze czapa śniegu z soplami
  const [r0, rm, eave] = [0.1, (y0 + y1) / 2, 0.9];
  const zAt = (wy: number): number => R - ((wy - rm) / (eave - rm)) * (R - H + 1);
  iso.face([[r0, rm, R], [x1, rm, R], [x1, 0.12, H - 1], [r0, 0.12, H - 1]], PS);
  iso.face([[r0, rm, R], [x1, rm, R], [x1, eave, H - 1], [r0, eave, H - 1]], P);
  for (let wy = rm + 0.12; wy < eave; wy += 0.1) iso.line([r0, wy, zAt(wy)], [x1, wy, zAt(wy)], PS);
  const ws = rm + 0.2;
  iso.face([[r0, rm, R], [x1, rm, R], [x1, ws, zAt(ws)], [r0, ws, zAt(ws)]], SNOW.top);
  for (let u = r0 + 0.04, i = 0; u < x1; u += 0.09, i++) iso.line([u, ws, zAt(ws)], [u, ws, zAt(ws) - (i % 3 === 1 ? 3 : i % 2 ? 1 : 2)], SNOW.top);
  iso.line([r0, rm, R], [x1, rm, R], SNOW.hi);
  iso.line([r0, eave, H - 1], [x1, eave, H - 1], PS);
  // szczyt po prawej: deski w kolorze właściciela, okienko na strychu
  iso.face([[x1, y0, H], [x1, y1, H], [x1, rm, R - 1]], P);
  for (let z = H + 2; z < R - 2; z += 2) { const hw = ((R - 1 - z) / (R - 1 - H)) * 0.3; iso.line([x1, rm - hw + 0.04, z], [x1, rm + hw - 0.04, z], PS); }
  iso.line([x1, 0.12, H - 1], [x1, rm, R], '#5A3A22'); iso.line([x1, rm, R], [x1, eave, H - 1], '#5A3A22'); // deska szczytowa
  iso.onRight(x1, 0.44, 0.56, H + 1, H + 4, '#FFD34D');
  // drzwi i okno z ciepłym światłem na lewej ścianie, okno na prawej
  iso.onLeft(y1, 0.26, 0.42, 0, 8, '#3A2414'); iso.onLeft(y1, 0.28, 0.4, 0, 7, '#5A3A22'); iso.onLeft(y1, 0.37, 0.39, 3, 4, '#FFD34D');
  iso.onLeft(y1, 0.52, 0.72, 3, 8, '#3A2414'); iso.onLeft(y1, 0.54, 0.7, 4, 7, '#FFD34D'); iso.onLeft(y1, 0.54, 0.6, 4, 5, '#FF7A1A');
  iso.onRight(x1, 0.36, 0.64, 3, 8, '#3A2414'); iso.onRight(x1, 0.39, 0.61, 4, 7, '#F5B400');
  img.outline('#1E120A');
  iso.shadow(x0, x1, y0, y1);
  sprites['objects/dacza.png'] = img;
}

// ---------------------------------------------------------------- budynki 2x2: 64x72, środek podstawy (32, 56), tylny róg (32, 40)
const giftColors: [string, string, string][] = [
  ['#E5484D', '#C8372D', '#7A1F19'], ['#6FA8DC', '#3E7DB8', '#2A5A8A'], ['#5FC271', '#2E8B57', '#1F5E3B'], ['#B98AE0', '#8E4EC6', '#5E2F8A'],
];
/** Prezent jako sześcian z żółtą wstążką. */
function gift(iso: Iso, x: number, y: number, z: number, s: number, h: number, c: [string, string, string]): void {
  iso.box(x, x + s, y, y + s, z, z + h, c[0], c[1], c[2]);
  const m = s / 2;
  iso.line([x + m, y, z + h], [x + m, y + s, z + h], '#FFD34D'); iso.line([x, y + m, z + h], [x + s, y + m, z + h], '#FFD34D');
  iso.line([x + m, y + s, z], [x + m, y + s, z + h], '#FFD34D'); iso.line([x + s, y + m, z], [x + s, y + m, z + h], '#F5B400');
}

function kotlownia(upgraded: boolean): Img {
  const img = new Img(64, 72), iso = new Iso(img, 32, 40);
  const [x0, x1, y0, y1, H] = [0.2, 1.75, 0.25, 1.8, 18];
  iso.box(x0, x1, y0, y1, 0, H, SNOW.top, '#8C3B33', '#6B2E2A');
  // cegły: rzędy co 3 px, spoiny pionowe na przemian
  for (let z = 3, row = 0; z < H; z += 3, row++) {
    iso.line([x0, y1, z], [x1, y1, z], '#6B2E2A'); iso.line([x1, y0, z], [x1, y1, z], '#4E201C');
    for (let u = x0 + (row % 2 ? 0.1 : 0.2); u < x1; u += 0.2) iso.line([u, y1, z + 1], [u, y1, z + 2], '#6B2E2A');
    for (let v = y0 + (row % 2 ? 0.1 : 0.2); v < y1; v += 0.2) iso.line([x1, v, z + 1], [x1, v, z + 2], '#4E201C');
  }
  // gzyms ze śniegiem
  iso.line([x0, y1, H], [x1, y1, H], SNOW.lo); iso.line([x1, y0, H], [x1, y1, H], SNOW.edge);
  // okna z ogniem (łukowe: ciemna rama, pomarańcz, żółty środek)
  for (const u of [0.38, 0.8, 1.22]) {
    iso.onLeft(y1, u, u + 0.24, 4, 13, '#2A0F0C');
    iso.onLeft(y1, u + 0.03, u + 0.21, 5, 12, '#FF7A1A');
    iso.onLeft(y1, u + 0.06, u + 0.18, 5, upgraded ? 11 : 8, '#FFD34D');
  }
  // drzwi kotła na prawej ścianie z poświatą
  iso.onRight(x1, 0.85, 1.3, 0, 11, '#2B2B2B'); iso.onRight(x1, 0.9, 1.25, 0, 2, '#FF7A1A'); iso.onRight(x1, 0.9, 1.25, 9, 10, '#4A4A4A');
  // hałda węgla przy drzwiach
  for (const [x, y, s] of [[1.82, 1.3, 0.22], [1.8, 1.48, 0.18], [1.9, 1.42, 0.14]] as const) iso.box(x, x + s, y, y + s, 0, 3, '#4A4A4A', '#2B2B2B', '#1A1A1A');
  // komin w pasy (czerwień Partii / śnieg)
  const chim = (cx0: number, cx1: number, cy0: number, cy1: number, top: number): void => {
    for (let z = H, i = 0; z < top; z += 6, i++) iso.box(cx0, cx1, cy0, cy1, z, Math.min(top, z + 6), '#2B2B2B', i % 2 ? SNOW.top : '#C8372D', i % 2 ? SNOW.lo : '#7A1F19');
    iso.box(cx0 - 0.03, cx1 + 0.03, cy0 - 0.03, cy1 + 0.03, top - 2, top, '#140D06', '#4A4A4A', '#2B2B2B');
  };
  chim(1.25, 1.5, 0.4, 0.62, 50);
  if (upgraded) chim(0.42, 0.62, 0.42, 0.6, 40);
  img.outline('#2A0F0C');
  iso.shadow(x0, x1, y0, y1);
  return img;
}
sprites['objects/kotlownia.png'] = kotlownia(false);
sprites['objects/kotlownia_piec.png'] = kotlownia(true); // ulepszenie: drugi komin, mocniejszy ogień

function kopalnia(upgraded: boolean): Img {
  const img = new Img(64, 72), iso = new Iso(img, 32, 40), r = rng(97);
  const [x0, x1, y0, y1, H] = [0.15, 1.85, 0.15, 1.3, 15];
  // skalne wzgórze ze śnieżną czapą
  iso.box(x0, x1, y0, y1, 0, H, SNOW.top, '#6B6F78', '#4A4E56');
  for (let i = 0; i < 70; i++) {
    const u = x0 + r() * (x1 - x0), z = r() * (H - 2), left = r() < 0.6;
    const hex = r() < 0.5 ? (left ? '#8E939C' : '#5B5F66') : (left ? '#4A4E56' : '#33363C');
    const p = left ? iso.p([u, y1, z]) : iso.p([x1, y0 + r() * (y1 - y0), z]);
    img.set(p[0], p[1], hex);
  }
  // sople śniegu z czapy na ściany
  for (let u = x0 + 0.05; u < x1; u += 0.12) { const n = 1 + Math.floor(r() * 3); iso.line([u, y1, H], [u, y1, H - n], SNOW.top); }
  for (let v = y0 + 0.05; v < y1; v += 0.12) { const n = 1 + Math.floor(r() * 3); iso.line([x1, v, H], [x1, v, H - n], SNOW.lo); }
  // szyny z wejścia do przodu (podkłady + dwie szyny)
  for (let v = y1 + 0.06; v < 2; v += 0.14) iso.line([0.68, v, 0], [1.12, v, 0], '#5A3A22');
  iso.line([0.76, y1, 0], [0.76, 2, 0], '#33363C'); iso.line([1.04, y1, 0], [1.04, 2, 0], '#33363C');
  // wejście sztolni w drewnianej obudowie
  iso.onLeft(y1, 0.62, 1.18, 0, 12, '#5A3A22');
  iso.onLeft(y1, 0.68, 1.12, 0, 10, '#140D06');
  iso.onLeft(y1, 0.58, 1.22, 10, 13, '#B07A45'); iso.onLeft(y1, 0.58, 1.22, 10, 11, '#8B5A2B');
  // lampa nad wejściem
  iso.onLeft(y1, 0.86, 0.94, 13, 15, '#FFD34D');
  // wagonik z węglem na szynach
  iso.box(0.72, 1.08, 1.5, 1.8, 1, 7, '#2B2B2B', '#8B5A2B', '#5A3A22');
  iso.line([0.72, 1.8, 4], [1.08, 1.8, 4], '#5A3A22');
  for (const [x, y] of [[0.8, 1.6], [0.92, 1.58], [0.86, 1.68], [0.98, 1.66]] as const) { const p = iso.p([x, y, 8]); img.set(p[0], p[1], '#5B5F66'); img.set(p[0] + 1, p[1], '#2B2B2B'); }
  // wieża wyciągowa z kołem (rozpoznawalna sylwetka) i czerwoną gwiazdą
  const top: V3 = [1.42, 0.45, 42];
  for (const [a, hex] of [[[1.2, 0.45, H] as V3, '#7A1F19'], [[1.66, 0.45, H] as V3, '#5E1712'], [[1.42, 0.2, H] as V3, '#5E1712']] as const) {
    iso.line(a, top, hex); iso.line([a[0] + 0.03, a[1], a[2]], [top[0] + 0.03, top[1], top[2]], hex);
  }
  iso.line([1.28, 0.45, 26], [1.58, 0.45, 26], '#7A1F19');
  const [wx, wy] = iso.p(top);
  for (let a = 0; a < 48; a++) { const t = (a / 48) * Math.PI * 2; for (const rr of [4, 5]) img.set(wx + Math.round(Math.cos(t) * rr), wy + Math.round(Math.sin(t) * rr), rr === 5 ? '#2B2B2B' : '#6B6F78'); }
  line(img, [wx - 3, wy - 3], [wx + 3, wy + 3], '#4A4A4A'); line(img, [wx - 3, wy + 3], [wx + 3, wy - 3], '#4A4A4A'); img.set(wx, wy, '#FFB000');
  img.set(wx, wy - 7, '#C8372D'); img.rect(wx - 1, wy - 6, 3, 1, '#C8372D'); img.set(wx - 1, wy - 5, '#C8372D'); img.set(wx + 1, wy - 5, '#C8372D');
  if (upgraded) { // ulepszenie: tablica z kilofami nad wejściem
    iso.onLeft(y1, 0.66, 1.14, 13, 15, '#FFB000');
    iso.line([0.74, y1, 14], [1.06, y1, 14], '#140D06');
  }
  img.outline('#1F2126');
  iso.shadow(x0, x1, y0, y1);
  return img;
}
sprites['objects/kopalnia.png'] = kopalnia(false);
sprites['objects/kopalnia_kilof.png'] = kopalnia(true);

function pakowalnia(mode: 'base' | 'tasma' | 'awaria'): Img {
  const img = new Img(64, 72), iso = new Iso(img, 32, 40);
  const broken = mode === 'awaria';
  const [x0, x1, y0, y1, H] = [0.2, 1.8, 0.25, 1.65, 14];
  const wallL = broken ? '#5B5F66' : '#2E8B57', wallR = broken ? '#4A4E56' : '#1F5E3B', plankL = broken ? '#4A4E56' : '#1F5E3B', plankR = broken ? '#33363C' : '#14301F';
  iso.box(x0, x1, y0, y1, 0, H, wallL, wallL, wallR);
  for (let u = x0 + 0.1; u < x1; u += 0.1) iso.line([u, y1, 0], [u, y1, H - 1], plankL);
  for (let v = y0 + 0.1; v < y1; v += 0.1) iso.line([x1, v, 0], [x1, v, H - 1], plankR);
  iso.line([x0, y1, H - 1], [x1, y1, H - 1], '#C8372D'); iso.line([x1, y0, H - 1], [x1, y1, H - 1], '#7A1F19'); // czerwony pas pod dachem
  // dach szedowy (ząbki): połać ze śniegiem + przeszklona ściana od frontu, z ciepłym światłem w środku
  const teeth = 3, d = (x1 - x0) / teeth, T = 7;
  for (let i = 0; i < teeth; i++) {
    const a = x0 + i * d, b = a + d;
    iso.face([[a, y1, H], [b, y1, H], [b, y1, H + T]], wallL);
    iso.face([[a, y0, H], [a, y1, H], [b, y1, H + T], [b, y0, H + T]], SNOW.top);
    iso.line([a, y1, H], [b, y1, H + T], SNOW.hi);
    iso.onRight(b, y0, y1, H, H + T, broken ? '#2B2B2B' : '#FFD34D');
    if (!broken) for (let v = y0 + 0.18; v < y1; v += 0.18) iso.line([b, v, H], [b, v, H + T - 1], '#B07A45');
    iso.line([b, y0, H + T], [b, y1, H + T], SNOW.lo);
  }
  // brama (czerwona, z krzyżem jak w stodole) na lewej ścianie
  const g0 = 0.72, g1 = 1.22, gh = 11;
  iso.onLeft(y1, g0, g1, 0, gh, broken ? '#4A4A4A' : '#C8372D');
  iso.line([g0, y1, 0], [g1, y1, gh - 1], broken ? '#2B2B2B' : '#7A1F19'); iso.line([g0, y1, gh - 1], [g1, y1, 0], broken ? '#2B2B2B' : '#7A1F19');
  iso.onLeft(y1, g0, g1, gh - 1, gh, '#5A3A22');
  // taśma z bramy do przodu i prezenty na niej
  const beltEnd = mode === 'tasma' ? 2.15 : 1.98;
  iso.box(0.8, 1.14, y1, beltEnd, 0, 3, '#2B2B2B', '#4A4A4A', '#33363C');
  for (let v = y1 + 0.08; v < beltEnd; v += 0.12) iso.line([0.8, v, 3], [1.14, v, 3], '#4A4A4A');
  if (!broken) {
    gift(iso, 0.86, 1.72, 3, 0.22, 5, giftColors[0]!);
    if (mode === 'tasma') { gift(iso, 0.86, 1.98, 3, 0.2, 5, giftColors[1]!); gift(iso, 1.34, 1.66, 0, 0.24, 6, giftColors[2]!); }
    gift(iso, 1.4, 1.7, 0, 0.2, 5, giftColors[3]!);
  } else { // awaria: tabliczka ostrzegawcza
    iso.onLeft(y1, 0.36, 0.6, 4, 10, '#FFB000'); iso.onLeft(y1, 0.46, 0.5, 5, 9, '#140D06');
  }
  img.outline('#0E2416');
  iso.shadow(x0, x1, y0, y1);
  return img;
}
sprites['objects/pakowalnia.png'] = pakowalnia('base');
sprites['objects/pakowalnia_tasma.png'] = pakowalnia('tasma');
sprites['objects/pakowalnia_awaria.png'] = pakowalnia('awaria');

// ---------------------------------------------------------------- STOS MIKOŁAJA w 4 etapach (pusta scena → góra prezentów), 2x2
{
  const layers: [number, number, number][] = [];
  for (const x of [0.38, 0.84, 1.3]) for (const y of [0.38, 0.84, 1.3]) layers.push([x, y, 0]);
  for (const x of [0.6, 1.06]) for (const y of [0.6, 1.06]) layers.push([x, y, 1]);
  layers.push([0.84, 0.84, 2]);
  const order = [8, 5, 7, 2, 4, 6, 1, 3, 0, 9, 10, 11, 12, 13]; // najpierw z przodu, potem do tyłu i w górę
  const counts = [0, 4, 9, 14];
  counts.forEach((n, stage) => {
    const img = new Img(64, 72), iso = new Iso(img, 32, 40);
    const [x0, x1, y0, y1, P] = [0.22, 1.78, 0.22, 1.78, 4];
    iso.box(x0, x1, y0, y1, 0, P, '#B07A45', '#8B5A2B', '#5A3A22');
    for (let v = y0 + 0.2; v < y1; v += 0.2) iso.line([x0, v, P], [x1, v, P], '#8B5A2B');
    iso.line([x0, y1, 1], [x1, y1, 1], '#5A3A22');
    // maszt z flagą (gwiazda) w tylnym rogu
    iso.line([1.68, 0.3, P], [1.68, 0.3, 44], '#3A2A18');
    const [fx, fy] = iso.p([1.68, 0.3, 44]);
    for (let j = 0; j < 7; j++) for (let i = 0; i < 12; i++) img.set(fx + 1 + i, fy + j + Math.round(Math.sin(i * 0.6)), j === 0 || i === 11 ? '#7A1F19' : '#C8372D');
    img.set(fx + 5, fy + 2, '#FFD34D'); img.rect(fx + 4, fy + 3, 3, 1, '#FFD34D'); img.set(fx + 4, fy + 4, '#FFD34D'); img.set(fx + 6, fy + 4, '#FFD34D');
    const chosen = order.slice(0, n).map((i) => layers[i]!).sort((a, b) => a[2] - b[2] || a[0] + a[1] - (b[0] + b[1]));
    chosen.forEach(([x, y, l], i) => gift(iso, x, y, P + l * 7, 0.36, 7, giftColors[(i * 3 + l) % giftColors.length]!));
    img.outline('#2A1A0C');
    iso.shadow(x0, x1, y0, y1);
    sprites[`objects/stos_${stage}.png`] = img;
  });
}

{ // przedmioty nad głową 8x8
  const coal = new Img(8, 8); coal.poly([[1, 6], [3, 1], [6, 2], [7, 6], [4, 7]], '#2B2B2B'); coal.set(3, 3, '#5B5F66'); coal.outline('#000000');
  sprites['items/coal.png'] = coal;
  const gift = new Img(8, 8); gift.rect(1, 2, 6, 5, '#D7263D'); gift.rect(3, 2, 2, 5, '#FFD34D'); gift.rect(1, 4, 6, 1, '#FFD34D');
  gift.set(2, 1, '#FFD34D'); gift.set(5, 1, '#FFD34D'); gift.outline('#3A0A10');
  sprites['items/gift.png'] = gift;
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

// ================================================================ grafiki z planu gry (docs/PROJEKT.md)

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
  B: '#8F8170', G: '#6B6F78', g: '#2E8B57', d: '#1F5E3B', D: '#5A3A22', w: '#8B5A2B', F: '#FF7A1A', Y: '#FFD34D', C: '#2B2B2B', H: '#FFFFFF',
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
  radio: [ // 📻 (radio Partii)
    '',
    '...........G....', '..........G.....', '.........G......', '.wwwwwwwwwwwwww.', '.wDDDDDDDwPPPPw.', '.wDBDBDBDwPRPPw.', '.wDDDDDDDwPPPPw.',
    '.wDBDBDBDwwwwww.', '.wDDDDDDDwYwwYw.', '.wDBDBDBDwYwwYw.', '.wDDDDDDDwwwwww.', '.wwwwwwwwwwwwww.', '.DD..........DD.',
  ],
  wycisz: [ // 🔇
    '', '', '',
    '......P.........', '.....PP.........', '....PPP.RR...RR.', '.PPPPPP..RR.RR..', '.PPPPPP...RRR...', '.PPPPPP...RRR...',
    '.PPPPPP..RR.RR..', '....PPP.RR...RR.', '.....PP.........', '......P.........',
  ],
  gwiazda: [ // ⭐
    '',
    '.......YY.......', '.......YY.......', '......YYYA......', '......YYYA......', '.YYYYYYYYAAAAAA.', '..YYYYYYYYAAAA..', '...YYYYYYYAAA...',
    '....YYYYYYAA....', '....YYYYYAAA....', '...YYYYYAAAAA...', '...YYYY..AAAA...', '..YYYY....AAAA..', '..YYY......AAA..', '..YY........AA..',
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
  kilof: [ // ⛏ (ulepszenie kopalni, plakietka wydobycia)
    '', '',
    '.......ssss.....', '........GGGs....', '.........wGGs...', '........ww.GGs..', '.......ww...GG..', '......ww.....G..',
    '.....ww.......G.', '....ww..........', '...ww...........', '..ww............', '.ww.............', '.D..............',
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
};
for (const [id, rows] of Object.entries(UI_ICONS)) sprites[`icons/${id}.png`] = asciiIcon(rows);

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
  if (ONLY && !ONLY.some((p) => rel.startsWith(p))) continue;
  if (fs.existsSync(file) && !FORCE && !ONLY) { console.log(`pomijam (istnieje): ${rel}`); continue; }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, encodePng(img));
  console.log(`zapisano: ${rel} (${img.w}x${img.h})`);
  written++;
}
console.log(`gotowe, nowych plików: ${written}`);
