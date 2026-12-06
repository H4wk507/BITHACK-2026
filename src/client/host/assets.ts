// Grafiki z public/assets/manifest.json. Brakujący plik nie wywraca gry: renderer rysuje zastępnik i zgłasza to raz do logów.
import { z } from 'zod';
import { DEFAULT_FPS, stripLayout } from './frames.ts';

const SpriteDefSchema = z.object({
  file: z.string(),
  /** Piksel obrazka trafiający w środek pola (dla obiektów wielopolowych: środek podstawy). */
  anchor: z.tuple([z.number(), z.number()]),
  /** Magenta #FF00FF / #B400B4 zamieniana na kolor gracza (właściciela). */
  tint: z.boolean().optional(),
  /** Podpis pod obiektem na mapie (np. „KOPALNIA”). */
  label: z.string().optional(),
  /** Animacja: PNG to poziomy pasek tylu klatek (szerokość klatki = szerokość PNG / frames). Domyślnie 1 = bez animacji. */
  frames: z.number().int().min(1).optional(),
  /** Klatki na sekundę (domyślnie DEFAULT_FPS z frames.ts). */
  fps: z.number().positive().max(60).optional(),
});
export const ManifestSchema = z.object({ tile: z.tuple([z.number(), z.number()]), sprites: z.record(z.string(), SpriteDefSchema) });
export type SpriteDef = z.infer<typeof SpriteDefSchema>;
export type Manifest = z.infer<typeof ManifestSchema>;

/** Wczytany sprite: w × h = rozmiar JEDNEJ klatki; klatka i leży w img na x = i * w. */
export interface Sprite extends SpriteDef { img: CanvasImageSource; w: number; h: number; frames: number; fps: number }

export interface Assets {
  tile: [number, number];
  get(name: string): Sprite | null;
  def(name: string): SpriteDef | null;
  tinted(name: string, hex: string): Sprite | null;
}

const TINT = [255, 0, 255] as const;
const TINT_SHADE = [180, 0, 180] as const;

/** opts.bust: dopisywane do adresów plików (?v=…), żeby po zmianie PNG przeglądarka nie wzięła starego obrazka (/podglad). */
export async function loadAssets(log: (level: 'warn' | 'error', msg: string) => void, opts: { bust?: string } = {}): Promise<Assets> {
  const q = opts.bust ? `?v=${encodeURIComponent(opts.bust)}` : '';
  const res = await fetch(`assets/manifest.json${q}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`manifest.json: HTTP ${res.status}`);
  const parsed = ManifestSchema.safeParse(await res.json());
  if (!parsed.success) throw new Error(`manifest.json niezgodny ze schematem: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  const manifest = parsed.data;
  const sprites = new Map<string, Sprite>();
  await Promise.all(Object.entries(manifest.sprites).map(async ([name, def]) => {
    try {
      const img = await loadImage(`assets/${def.file}${q}`);
      // Pasek klatek: szerokość niepodzielna przez frames = źle wyeksportowany arkusz → błąd w logach i cały PNG jako jedna klatka.
      const strip = stripLayout(img.naturalWidth, def.frames ?? 1);
      if (!strip.ok) log('error', `grafika ${name} (${def.file}): ${strip.error}`);
      const frames = strip.ok ? strip.frames : 1;
      sprites.set(name, { ...def, img, w: strip.ok ? strip.fw : img.naturalWidth, h: img.naturalHeight, frames, fps: def.fps ?? DEFAULT_FPS });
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
      // Cały pasek naraz: każda klatka dostaje kolor gracza, a wynik jest w pamięci (bez pracy w pętli rysowania).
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

export function recolor(img: HTMLImageElement, hex: string): HTMLCanvasElement {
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
