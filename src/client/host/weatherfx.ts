// Efekty pogody na TV (E5) – tylko wygląd, żadnych zasad: rysuje to, co przysłał serwer w HostState.weatherFx.
//  - none / snow: lekki śnieg (klimat),
//  - frost (mróz): szron narasta na brzegach ekranu, chłodny odcień, lekki śnieg,
//  - blizzard (zamieć): gęsty śnieg z wiatrem i biała mgiełka,
//  - thaw (odwilż): ciepły odcień, krople z pluskiem, pęknięcia na polach lodu (pod obiektami).
// Ciężkie rzeczy (szron, pęknięcia) rysujemy raz do własnego canvasa przy zmianie rozmiaru / podłoża;
// w klatce tylko drawImage i stała liczba prostokątów (tablice o stałej długości, nic nie rośnie).
// prefers-reduced-motion: bez spadających cząstek i bez narastania – zostają nieruchome warstwy.
import type { HostState } from '../../shared/protocol.ts';
import { boardMotion } from './motion.ts';

type Fx = HostState['weatherFx'];

const FLAKES = 260;
const LIGHT_SNOW = 110;
const DROPS = 90;
const SPLASHES = 48;
const SPLASH_MS = 320;
const RAMP_MS = 1500;      // szron / pęknięcia narastają przez tyle po zmianie pogody
const FROST_DEPTH = 0.17;  // grubość szronu: ułamek krótszego boku ekranu

interface Flake { x: number; y: number; s: number; v: number }
interface Drop { x: number; y: number; v: number; len: number; land: number }
interface Splash { x: number; y: number; t0: number }

/** Deterministyczny generator liczb (mulberry32) – szron i pęknięcia wyglądają tak samo po każdym przerysowaniu. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface WeatherFx {
  /** Nowy rozmiar canvasa (piksele urządzenia): przelicza cząstki i warstwę szronu. */
  resize(w: number, h: number, dpr: number): void;
  /** Pęknięcia lodu na nowo: środki pól lodu (piksele urządzenia), rozmiar kafla i skala pikseli planszy. */
  setIce(centers: readonly (readonly [number, number])[], tw: number, th: number, k: number): void;
  /** Warstwa pod obiektami i elfami (pęknięcia lodu) – zaraz po podłożu. */
  drawUnder(ctx: CanvasRenderingContext2D, fx: Fx, now: number): void;
  /** Warstwa nad wszystkim (cząstki, szron, odcień). */
  drawOver(ctx: CanvasRenderingContext2D, fx: Fx, dt: number, now: number): void;
}

export function createWeatherFx(): WeatherFx {
  const frost = document.createElement('canvas');
  const fctx = frost.getContext('2d')!;
  const cracks = document.createElement('canvas');
  const cctx = cracks.getContext('2d')!;
  const reduced = boardMotion; // system „ogranicz ruch” albo USTAWIENIA → animacje planszy wyłączone
  let W = 1, H = 1, dpr = 1;
  let flakes: Flake[] = [];
  let drops: Drop[] = [];
  const splashes: Splash[] = Array.from({ length: SPLASHES }, () => ({ x: 0, y: 0, t0: -1e9 }));
  let nextSplash = 0;
  let hasCracks = false;
  let shown: Fx = 'none';
  let since = -1e9;

  const newDrop = (d: Drop, top: boolean): void => {
    d.x = Math.random() * W;
    d.y = top ? -Math.random() * H * 0.3 : Math.random() * H;
    d.v = (520 + Math.random() * 380) * (H / 720);
    d.len = (6 + Math.random() * 6) * dpr;
    d.land = H * (0.2 + Math.random() * 0.8);
  };

  /** Szron: chłodna poświata od brzegów + pikselowe „paprocie” lodu rosnące do środka. */
  function buildFrost(): void {
    frost.width = W; frost.height = H;
    fctx.clearRect(0, 0, W, H);
    const D = Math.round(Math.min(W, H) * FROST_DEPTH);
    const edge = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number): void => {
      const g = fctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, 'rgba(232,244,255,.62)');
      g.addColorStop(0.45, 'rgba(200,228,250,.22)');
      g.addColorStop(1, 'rgba(200,228,250,0)');
      fctx.fillStyle = g;
      fctx.fillRect(rx, ry, rw, rh);
    };
    edge(0, 0, D, 0, 0, 0, D, H);
    edge(W, 0, W - D, 0, W - D, 0, D, H);
    edge(0, 0, 0, D, 0, 0, W, D);
    edge(0, H, 0, H - D, 0, H - D, W, D);

    const b = Math.max(3, Math.round(Math.min(W, H) / 240)); // „piksel” szronu
    const rnd = seeded(0x5e2b);
    const branch = (x: number, y: number, ang: number, len: number, depth: number): void => {
      for (let t = 0; t < len; t += b) {
        x += Math.cos(ang) * b; y += Math.sin(ang) * b;
        ang += (rnd() - 0.5) * 0.35;
        const a = 0.85 * (1 - t / len);
        fctx.fillStyle = (t / b) % 3 === 0 ? `rgba(190,226,247,${a})` : `rgba(245,251,255,${a})`;
        fctx.fillRect(Math.round(x / b) * b, Math.round(y / b) * b, b, b);
        if (depth < 2 && rnd() < 0.09) branch(x, y, ang + (rnd() < 0.5 ? -1 : 1) * (0.7 + rnd() * 0.4), (len - t) * 0.55, depth + 1);
      }
    };
    // Ziarna wzdłuż każdego brzegu: [punkt startu, kierunek do środka].
    const step = b * 7;
    const sides: [number, (s: number) => [number, number], number][] = [
      [W, (s) => [s, 0], Math.PI / 2],
      [W, (s) => [s, H], -Math.PI / 2],
      [H, (s) => [0, s], 0],
      [H, (s) => [W, s], Math.PI],
    ];
    for (const [len, at, inward] of sides) {
      for (let s = rnd() * step; s < len; s += step * (0.6 + rnd() * 0.8)) {
        const [x, y] = at(s);
        branch(x, y, inward + (rnd() - 0.5) * 1.2, D * (0.35 + rnd() * 0.75), 0);
      }
    }
  }

  function intensity(now: number): number {
    return reduced.matches ? 1 : Math.min(1, (now - since) / RAMP_MS);
  }

  function drawSnow(ctx: CanvasRenderingContext2D, count: number, blizzard: boolean, dt: number, now: number): void {
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    const wind = blizzard ? 120 : 0;
    for (let i = 0; i < count; i++) {
      const f = flakes[i];
      if (!f) break;
      f.y += f.v * dt * (H / 600) * (blizzard ? 2 : 1);
      f.x += Math.sin(now / 1000 + f.v) * 0.3 + wind * dt;
      if (f.y > H) { f.y = -4; f.x = Math.random() * W; }
      if (f.x > W) f.x = 0;
      ctx.fillRect(f.x, f.y, f.s, f.s);
    }
  }

  function drawDrops(ctx: CanvasRenderingContext2D, dt: number, now: number, a: number): void {
    const w = Math.max(2, Math.round(dpr * 2));
    ctx.fillStyle = `rgba(185,225,255,${0.8 * a})`;
    for (const d of drops) {
      d.y += d.v * dt;
      if (d.y >= d.land) {
        const s = splashes[nextSplash];
        if (s) { s.x = d.x; s.y = d.land; s.t0 = now; }
        nextSplash = (nextSplash + 1) % SPLASHES;
        newDrop(d, true);
        continue;
      }
      ctx.fillRect(Math.round(d.x), Math.round(d.y - d.len), w, Math.round(d.len));
    }
    const p = Math.max(2, Math.round(dpr * 2));
    for (const s of splashes) {
      const age = (now - s.t0) / SPLASH_MS;
      if (age < 0 || age >= 1) continue;
      ctx.fillStyle = `rgba(215,238,255,${0.8 * (1 - age) * a})`;
      const dx = (2 + 7 * age) * dpr, dy = Math.sin(age * Math.PI) * 4 * dpr;
      ctx.fillRect(Math.round(s.x - dx), Math.round(s.y - dy), p, p);
      ctx.fillRect(Math.round(s.x + dx), Math.round(s.y - dy), p, p);
      ctx.fillRect(Math.round(s.x - p), Math.round(s.y), p * 2, Math.max(1, Math.round(dpr))); // kałuża
    }
  }

  return {
    resize(w, h, ratio) {
      W = Math.max(1, w); H = Math.max(1, h); dpr = ratio;
      flakes = Array.from({ length: FLAKES }, () => ({ x: Math.random() * W, y: Math.random() * H, s: 1 + Math.random() * 2.5, v: 20 + Math.random() * 40 }));
      drops = Array.from({ length: DROPS }, () => { const d = { x: 0, y: 0, v: 0, len: 0, land: 0 }; newDrop(d, false); return d; });
      for (const s of splashes) s.t0 = -1e9;
      buildFrost();
    },

    setIce(centers, tw, th, k) {
      cracks.width = W; cracks.height = H;
      cctx.clearRect(0, 0, W, H);
      hasCracks = centers.length > 0;
      const lw = Math.max(1, Math.round(k * 0.75));
      cctx.lineCap = 'square';
      for (const [cx, cy] of centers) {
        const rnd = seeded(Math.round(cx) * 73856093 ^ Math.round(cy) * 19349663);
        if (rnd() < 0.25) continue; // nie każde pole pęka – lód wygląda naturalniej
        const inside = (x: number, y: number): boolean => Math.abs(x - cx) / (tw / 2) + Math.abs(y - cy) / (th / 2) <= 0.85;
        const sx = cx + (rnd() - 0.5) * tw * 0.25, sy = cy + (rnd() - 0.5) * th * 0.25;
        const path: [number, number][][] = [];
        const arms = 2 + Math.floor(rnd() * 2);
        for (let i = 0; i < arms; i++) {
          let ang = (i / arms) * Math.PI * 2 + rnd() * 1.2;
          let x = sx, y = sy;
          const pts: [number, number][] = [[x, y]];
          for (let seg = 0; seg < 3; seg++) {
            ang += (rnd() - 0.5) * 1.1;
            const len = tw * (0.08 + rnd() * 0.07);
            const nx = x + Math.cos(ang) * len, ny = y + Math.sin(ang) * len * 0.5; // spłaszczone jak izometria
            if (!inside(nx, ny)) break;
            x = nx; y = ny; pts.push([x, y]);
          }
          path.push(pts);
        }
        for (const [color, off] of [['rgba(240,250,255,.7)', lw], ['rgba(24,58,102,.85)', 0]] as const) {
          cctx.strokeStyle = color;
          cctx.lineWidth = lw;
          cctx.beginPath();
          for (const pts of path) pts.forEach(([x, y], j) => (j ? cctx.lineTo(x, y + off) : cctx.moveTo(x, y + off)));
          cctx.stroke();
        }
      }
    },

    drawUnder(ctx, fx, now) {
      if (fx !== shown) { shown = fx; since = now; }
      if (fx !== 'thaw' || !hasCracks) return;
      ctx.globalAlpha = intensity(now);
      ctx.drawImage(cracks, 0, 0);
      ctx.globalAlpha = 1;
    },

    drawOver(ctx, fx, dt, now) {
      if (fx !== shown) { shown = fx; since = now; }
      const a = intensity(now);
      const still = reduced.matches;
      if (fx === 'thaw') {
        ctx.fillStyle = `rgba(255,186,110,${0.1 * a})`;
        ctx.fillRect(0, 0, W, H);
        if (!still) drawDrops(ctx, dt, now, a);
        return;
      }
      if (!still) drawSnow(ctx, fx === 'blizzard' ? FLAKES : LIGHT_SNOW, fx === 'blizzard', dt, now);
      if (fx === 'blizzard') { ctx.fillStyle = 'rgba(230,240,250,.18)'; ctx.fillRect(0, 0, W, H); }
      if (fx === 'frost') {
        ctx.fillStyle = `rgba(150,200,255,${0.09 * a})`;
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = a * (still ? 1 : 0.88 + 0.12 * Math.sin(now / 1400));
        ctx.drawImage(frost, 0, 0);
        ctx.globalAlpha = 1;
      }
    },
  };
}
