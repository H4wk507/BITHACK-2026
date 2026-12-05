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
{ // kopalnia: szara skała, czarne wejście, wózek
  const { img, edge } = building({ wallL: '#5B5F66', wallR: '#767B84', roof: '#8E939C', edge: '#24262A', H: 20 });
  img.poly([[22, 70], [42, 70], [38, 54], [26, 54]], '#111'); img.rect(44, 58, 10, 5, '#8B5A2B'); img.rect(46, 63, 2, 2, '#222'); img.rect(51, 63, 2, 2, '#222');
  for (const [x, y] of [[20, 26], [30, 22], [40, 27]] as const) img.rect(x, y, 4, 3, '#2B2B2B');
  img.outline(edge); sprites['objects/kopalnia.png'] = img;
}
{ // kotłownia: ceglana, wysoki komin, ogień w oknie
  const { img, edge } = building({ wallL: '#6B2E2A', wallR: '#8C3B33', roof: '#4A4A4A', edge: '#2A0F0C', H: 26 });
  img.rect(44, 0, 8, 30, '#5A3A2E'); img.rect(44, 0, 8, 3, '#2A1712');
  img.rect(10, 46, 6, 6, '#FF7A1A'); img.rect(11, 47, 4, 3, '#FFD34D'); img.rect(48, 46, 6, 6, '#FF7A1A');
  img.outline(edge); sprites['objects/kotlownia.png'] = img;
}
{ // pakowalnia: drewniana, czerwona wstążka na dachu, prezenty przy wejściu
  const { img, edge } = building({ wallL: '#7A5230', wallR: '#94663D', roof: '#2E8B57', edge: '#2A1A0C', H: 24 });
  img.poly([[32, 18], [34, 18], [34, 46], [32, 46]], '#D7263D'); img.rect(8, 32, 48, 2, '#D7263D');
  img.rect(42, 62, 6, 6, '#D7263D'); img.rect(44, 62, 2, 6, '#FFD34D'); img.rect(14, 63, 6, 5, '#3E8ED0');
  img.outline(edge); sprites['objects/pakowalnia.png'] = img;
}
{ // magazyn Partii: szary beton, czerwona gwiazda
  const { img, edge } = building({ wallL: '#7D7F86', wallR: '#9A9DA5', roof: '#C8372D', edge: '#2A2A2E', H: 26 });
  img.poly([[32, 14], [36, 20], [32, 26], [28, 20]], '#FFD34D');
  img.rect(22, 58, 20, 13, '#4A4C52'); img.rect(22, 63, 20, 1, '#2A2A2E');
  img.outline(edge); sprites['objects/magazyn.png'] = img;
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

{ // PRZYKŁAD: skrzynka 1x1: 24x24, stopa w (12, 20)
  const img = new Img(24, 24);
  img.poly([[2, 12], [12, 17], [12, 23], [2, 18]], '#7A5230');
  img.poly([[22, 12], [12, 17], [12, 23], [22, 18]], '#94663D');
  img.poly([[12, 7], [22, 12], [12, 17], [2, 12]], '#B07A45');
  img.rect(11, 14, 2, 6, '#FFD34D');
  img.outline('#2A1A0C');
  sprites['objects/skrzynka.png'] = img;
}
{ // zaspa (pole zablokowane w trakcie gry) 32x24, stopa w (16, 16)
  const img = new Img(32, 24);
  img.poly([[2, 16], [8, 8], [16, 5], [24, 8], [30, 16], [16, 22]], '#F7FBFF');
  img.poly([[6, 16], [16, 12], [26, 16], [16, 20]], '#DCE7F1');
  img.outline('#9FB3C8');
  sprites['objects/zaspa.png'] = img;
}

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
console.log(`gotowe, nowych plików: ${written}`);
