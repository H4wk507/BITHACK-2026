// Grafiki z public/assets/manifest.json. Brakujący plik nie wywraca gry: renderer rysuje zastępnik i zgłasza to raz do logów.
import { z } from 'zod';

const SpriteDefSchema = z.object({
  file: z.string(),
  /** Piksel obrazka trafiający w środek pola (dla obiektów wielopolowych: środek podstawy). */
  anchor: z.tuple([z.number(), z.number()]),
  /** Magenta #FF00FF / #B400B4 zamieniana na kolor gracza (właściciela). */
  tint: z.boolean().optional(),
  /** Podpis pod obiektem na mapie (np. „KOPALNIA”). */
  label: z.string().optional(),
});
const ManifestSchema = z.object({ tile: z.tuple([z.number(), z.number()]), sprites: z.record(z.string(), SpriteDefSchema) });
export type SpriteDef = z.infer<typeof SpriteDefSchema>;

export interface Sprite extends SpriteDef { img: CanvasImageSource; w: number; h: number }

export interface Assets {
  tile: [number, number];
  get(name: string): Sprite | null;
  def(name: string): SpriteDef | null;
  tinted(name: string, hex: string): Sprite | null;
}

const TINT = [255, 0, 255] as const;
const TINT_SHADE = [180, 0, 180] as const;

export async function loadAssets(log: (level: 'warn' | 'error', msg: string) => void): Promise<Assets> {
  const res = await fetch('assets/manifest.json', { cache: 'no-store' });
  if (!res.ok) throw new Error(`manifest.json: HTTP ${res.status}`);
  const parsed = ManifestSchema.safeParse(await res.json());
  if (!parsed.success) throw new Error(`manifest.json niezgodny ze schematem: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  const manifest = parsed.data;
  const sprites = new Map<string, Sprite>();
  await Promise.all(Object.entries(manifest.sprites).map(async ([name, def]) => {
    try {
      const img = await loadImage(`assets/${def.file}`);
      sprites.set(name, { ...def, img, w: img.naturalWidth, h: img.naturalHeight });
    } catch { log('error', `brak grafiki ${name} (${def.file})`); }
  }));
  const tinted = new Map<string, Sprite>();
  return {
    tile: manifest.tile,
    get: (n) => sprites.get(n) ?? null,
    def: (n) => manifest.sprites[n] ?? null,
    tinted(name, hex) {
      const key = `${name}|${hex}`;
      const hit = tinted.get(key);
      if (hit) return hit;
      const s = sprites.get(name);
      if (!s) return null;
      const out: Sprite = { ...s, img: recolor(s.img as HTMLImageElement, hex) };
      tinted.set(key, out);
      return out;
    },
  };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('nie wczytano'));
    img.src = src;
  });
}

function recolor(img: HTMLImageElement, hex: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, c.width, c.height);
  const n = parseInt(hex.slice(1), 16);
  const base = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const shade = base.map((v) => Math.round(v * 0.7));
  const px = data.data;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] === 0) continue;
    const r = px[i], g = px[i + 1], b = px[i + 2];
    const target = r === TINT[0] && g === TINT[1] && b === TINT[2] ? base : r === TINT_SHADE[0] && g === TINT_SHADE[1] && b === TINT_SHADE[2] ? shade : null;
    if (target) { px[i] = target[0]!; px[i + 1] = target[1]!; px[i + 2] = target[2]!; }
  }
  ctx.putImageData(data, 0, 0);
  return c;
}
