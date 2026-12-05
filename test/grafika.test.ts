// Grafiki planszy (public/assets): wymiary zgodne z manifestem i docs/assets.md, kafle bez siatki i bez szpar,
// dacza z wyraźnym kolorem właściciela. Pliki generuje tools/make-placeholders.ts (albo grafik ręcznie – testy dalej obowiązują).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const ASSETS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/assets');

interface Png { w: number; h: number; px: Uint8Array }

/** Minimalny dekoder PNG (RGBA 8 bit, bez przeplotu) – tylko na potrzeby testu. */
function readPng(file: string): Png {
  const d = fs.readFileSync(path.join(ASSETS, file));
  let pos = 8, w = 0, h = 0;
  const idat: Buffer[] = [];
  while (pos < d.length) {
    const n = d.readUInt32BE(pos), type = d.toString('ascii', pos + 4, pos + 8), c = d.subarray(pos + 8, pos + 8 + n);
    pos += 12 + n;
    if (type === 'IHDR') {
      w = c.readUInt32BE(0); h = c.readUInt32BE(4);
      assert.equal(c[8], 8, `${file}: głębia 8 bit`); assert.equal(c[9], 6, `${file}: RGBA`); assert.equal(c[12], 0, `${file}: bez przeplotu`);
    } else if (type === 'IDAT') idat.push(c);
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * 4, px = new Uint8Array(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)] ?? 0;
    for (let i = 0; i < stride; i++) {
      const cur = raw[y * (stride + 1) + 1 + i] ?? 0;
      const a = i >= 4 ? px[y * stride + i - 4]! : 0, b = y ? px[(y - 1) * stride + i]! : 0, c = i >= 4 && y ? px[(y - 1) * stride + i - 4]! : 0;
      const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
      const pred = f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? b : c) : 0;
      px[y * stride + i] = (cur + pred) & 255;
    }
  }
  return { w, h, px };
}
const alpha = (p: Png, x: number, y: number): number => (x < 0 || y < 0 || x >= p.w || y >= p.h ? 0 : p.px[(y * p.w + x) * 4 + 3]!);
const rgb = (p: Png, x: number, y: number): [number, number, number] => { const i = (y * p.w + x) * 4; return [p.px[i]!, p.px[i + 1]!, p.px[i + 2]!]; };

const Manifest = z.object({ sprites: z.record(z.string(), z.object({ file: z.string(), anchor: z.tuple([z.number(), z.number()]) })) });
const manifest = Manifest.parse(JSON.parse(fs.readFileSync(path.join(ASSETS, 'manifest.json'), 'utf8')));

test('grafiki planszy mają wymiary z docs/assets.md, a kotwica leży na obrazku', () => {
  const sizes: Record<string, [number, number]> = {
    'tiles/': [32, 16], 'objects/kopalnia': [64, 72], 'objects/kotlownia': [64, 72], 'objects/pakowalnia': [64, 72], 'objects/stos_': [64, 72],
    'objects/dacza': [32, 40], 'objects/tree': [32, 48], 'objects/zaspa': [32, 24],
  };
  let checked = 0;
  for (const [name, def] of Object.entries(manifest.sprites)) {
    const size = Object.entries(sizes).find(([prefix]) => def.file.startsWith(prefix))?.[1];
    if (!size) continue;
    const png = readPng(def.file);
    assert.deepEqual([png.w, png.h], size, `${name} (${def.file}): rozmiar`);
    assert.ok(def.anchor[0] >= 0 && def.anchor[0] < png.w && def.anchor[1] >= 0 && def.anchor[1] < png.h, `${name}: kotwica na obrazku`);
    checked++;
  }
  assert.ok(checked >= 15, `sprawdzono ${checked} grafik planszy`);
});

test('kafle podłoża składają się w teren bez szpar i bez nakładania (siatka 32x16, krok 16/8)', () => {
  for (const file of ['tiles/snow_a.png', 'tiles/snow_b.png', 'tiles/road.png', 'tiles/ice.png', 'tiles/rock.png']) {
    const t = readPng(file);
    // Fragment planszy wokół jednego kafla: każdy piksel pokryty przez dokładnie jeden kafel z sąsiedztwa.
    for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) {
      let n = 0;
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        const ox = (i - j) * 16, oy = (i + j) * 8;
        if (alpha(t, x - ox, y - oy) > 0) n++;
      }
      assert.equal(n, 1, `${file}: piksel (${x},${y}) pokryty ${n}×`);
    }
  }
});

test('śnieg bez siatki: brzeg kafla ma ten sam odcień co środek (pola zlewają się w jeden teren)', () => {
  for (const file of ['tiles/snow_a.png', 'tiles/snow_b.png']) {
    const t = readPng(file);
    const lum = (x: number, y: number): number => rgb(t, x, y).reduce((a, b) => a + b, 0);
    let edge = 0, ne = 0, mid = 0, nm = 0;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) {
      if (!alpha(t, x, y)) continue;
      const isEdge = !alpha(t, x - 1, y) || !alpha(t, x + 1, y) || !alpha(t, x, y - 1) || !alpha(t, x, y + 1);
      if (isEdge) { edge += lum(x, y); ne++; } else { mid += lum(x, y); nm++; }
    }
    assert.ok(Math.abs(edge / ne - mid / nm) < 15, `${file}: brzeg ${Math.round(edge / ne)} vs środek ${Math.round(mid / nm)} – widać obrys kafla`);
  }
});

test('dacza: dużo koloru właściciela (magenta podmieniana na kolor gracza) – z daleka widać, czyja', () => {
  const d = readPng('objects/dacza.png');
  let owner = 0;
  for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) {
    const [r, g, b] = rgb(d, x, y);
    if (alpha(d, x, y) && g === 0 && ((r === 255 && b === 255) || (r === 180 && b === 180))) owner++;
  }
  assert.ok(owner >= 60, `pikseli koloru właściciela: ${owner}`);
});
