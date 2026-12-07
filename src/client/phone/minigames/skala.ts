// Zapasowa „Rozbij skałę”: tapnij skałę N razy (6/7/8), rysy rosną z każdym uderzeniem, na końcu skała pęka na pół.
// Decyzje: docs/decisions/design/2026-12-05-minigierki-z-decyzja.md, docs/decisions/design/2026-12-06-skala-male-ekrany.md
import { t } from '../../../shared/teksty.ts';
import type { MinigameDef } from './types.ts';

const HITS = [6, 7, 8] as const;
/** Skała to bitmapa W×H „pikseli” rysowana prostokątami SVG (crispEdges = pixel art w każdej skali). */
const W = 24;
const H = 20;
/** Ile rys rozchodzi się ze środka. */
const CRACKS = 5;
/** Okruchy przy jednym uderzeniu. */
const CHIPS = 6;
/** Serwer odrzuca wynik szybszy niż balance.minigameMinMs (1,5 s). Szybkie tapanie mieści się w ~1 s, więc wynik czeka. */
const MIN_DONE_MS = 1600;

const SHADOW = 'var(--px-shadow, 4px 4px 0 #000)';
const HEAD_FONT = 'var(--px-font-head, var(--px-font, ui-monospace, Menlo, Consolas, monospace))';
// Style tylko tej minigierki (prefiks skl-), wstrzykiwane przy montowaniu i usuwane w sprzątaniu.
// Animacje przez `transform` (pojedyncze `translate`/`scale` wymagają iOS 14.5+).
const CSS = `
.skl { font-family:var(--px-font, ui-monospace, Menlo, Consolas, monospace); font-synthesis:none; position:absolute; inset:0;
  display:flex; flex-direction:column; gap:10px; padding:10px; box-sizing:border-box; }
.skl-head { flex:none; display:flex; align-items:center; gap:12px; }
.skl-count { flex:none; display:flex; flex-direction:column; align-items:center; justify-content:center; min-width:112px; height:92px; padding:0 8px;
  box-sizing:border-box; background:var(--me, #FFB000); color:var(--bg, #140D06); border:4px solid #000; box-shadow:${SHADOW}; font-weight:bold; }
.skl-count small { font-size:14px; letter-spacing:1px; margin-bottom:6px; }
.skl-count b { font-family:${HEAD_FONT}; font-size:64px; line-height:.75; white-space:nowrap; }
.skl-count b span { font-size:.55em; }
.skl-count.ok { background:var(--green, #2E8B57); color:var(--ink, #F3E6C8); }
.skl-count.pop { animation:skl-pop .15s steps(2); }
.skl-side { flex:1; min-width:0; display:flex; flex-direction:column; gap:8px; }
.skl-tip { font-size:20px; font-weight:bold; color:var(--ink, #F3E6C8); line-height:1.2; }
.skl-pips { display:flex; gap:4px; }
.skl-pips i { flex:1; height:16px; max-width:30px; background:var(--bg-3, #2A1C0E); border:2px solid #000; }
.skl-pips i.on { background:var(--me, #FFB000); }
.skl-stage { position:relative; flex:1; min-height:0; display:flex; align-items:center; justify-content:center; touch-action:none;
  -webkit-tap-highlight-color:transparent; cursor:pointer; }
.skl-rock { width:92%; height:100%; image-rendering:pixelated; shape-rendering:crispEdges; overflow:visible; }
.skl-rock.hit { animation:skl-hit .2s steps(3); }
.skl-rock g { transition:transform .35s steps(5); transform-box:fill-box; transform-origin:50% 100%; }
.skl-rock.broken .skl-l { transform:translate(-1px, 0) rotate(-5deg); }
.skl-rock.broken .skl-r { transform:translate(1px, 0) rotate(5deg); }
.skl-chip { position:absolute; width:12px; height:12px; margin:-6px 0 0 -6px; background:var(--dim, #A67C4E); box-shadow:3px 3px 0 #000;
  pointer-events:none; animation:skl-fly .45s steps(6) forwards; }
/* Telefon w poziomie: licznik i instrukcja w kolumnie po lewej, skała dostaje całą wysokość. */
@media (orientation:landscape) {
  .skl { flex-direction:row; }
  .skl-head { flex-direction:column; align-items:stretch; justify-content:center; gap:8px; width:clamp(136px, 30%, 200px); }
  .skl-count { min-width:0; height:auto; padding:8px; }
  .skl-count small { margin-bottom:4px; }
  .skl-count b { font-size:48px; }
  .skl-side { flex:none; }
  .skl-tip { font-size:16px; }
}
@keyframes skl-hit { 33% { transform:translate(-6px, 3px) scale(.95); } 66% { transform:translate(5px, -2px) scale(.98); } }
@keyframes skl-pop { 50% { transform:scale(1.12); } }
@keyframes skl-fly { to { transform:translate(var(--dx), var(--dy)); opacity:0; } }
`;

/** Kolory skały (paleta pixel.css: kamień = chłodne szarości jak dotąd + kontur czarny). */
const C = { out: '#000', hi: '#B9BEC6', base: '#8A8F98', mid: '#6E737C', lo: '#4E525A', crack: '#140D06' };

export const skala: MinigameDef = {
  id: 'skala',
  title: t('minigierki.skala.tytul'),
  mount(root, ctx) {
    const lvl = Math.min(3, Math.max(1, Math.round(ctx.level)));
    const need = HITS[lvl - 1] ?? 6;
    let hits = 0;
    const startedAt = performance.now();
    let doneTimer: ReturnType<typeof setTimeout> | null = null;
    root.innerHTML = '';

    const style = document.createElement('style');
    style.textContent = CSS;
    const wrap = document.createElement('div');
    wrap.className = 'skl';
    wrap.innerHTML = `<div class="skl-head">
        <div class="skl-count"><small>${t('minigierki.skala.licznik')}</small><b></b></div>
        <div class="skl-side"><div class="skl-tip">${t('minigierki.skala.podpowiedz')}</div><div class="skl-pips"></div></div>
      </div>
      <div class="skl-stage"></div>`;
    root.append(style, wrap);
    const q = <T extends Element>(sel: string): T => {
      const el = wrap.querySelector<T>(sel);
      if (!el) throw new Error(`skala: brak ${sel}`);
      return el;
    };
    const countBox = q<HTMLDivElement>('.skl-count');
    const countNum = q<HTMLElement>('.skl-count b');
    const tip = q<HTMLDivElement>('.skl-tip');
    const pipsBox = q<HTMLDivElement>('.skl-pips');
    const stage = q<HTMLDivElement>('.skl-stage');
    const pips: HTMLElement[] = [];
    for (let i = 0; i < need; i++) { const p = document.createElement('i'); pips.push(p); pipsBox.append(p); }

    // --- kształt skały: głaz z płaskim spodem i nierównym, przechylonym czubkiem (ctx.rng), schodkowy jak pixel art
    const TOP = 2 + Math.floor(ctx.rng() * 2);
    const lean = (ctx.rng() - 0.5) * 6;
    const raw: number[] = [];
    for (let y = 0; y < H; y++) raw.push(ctx.rng() - 0.5);
    const inside: boolean[][] = [];
    for (let y = 0; y < H; y++) {
      const row: boolean[] = [];
      const t = (y - TOP) / (H - 1 - TOP);
      let half = -1;
      if (t >= 0) {
        const k = t < 0.55 ? Math.sqrt(1 - ((0.55 - t) / 0.55) ** 2) : 1 - ((t - 0.55) / 0.45) ** 4 * 0.3;
        const noise = ((raw[y - 1] ?? 0) + (raw[y] ?? 0) + (raw[y + 1] ?? 0)) / 3;
        half = Math.round(k * (W / 2 - 1.5) + noise * 1.6);
      }
      const mid = W / 2 + Math.round(lean * (1 - Math.max(0, t)));
      for (let x = 0; x < W; x++) row.push(x >= mid - half && x < mid + half);
      inside.push(row);
    }
    const isIn = (x: number, y: number): boolean => inside[y]?.[x] ?? false;

    // --- rysy: losowe błądzenie od środka na zewnątrz, kratka po kratce
    const crackSteps: [number, number][][] = [];
    const cx = Math.floor(W / 2), cy = Math.floor((H + TOP) / 2);
    for (let i = 0; i < CRACKS; i++) {
      let a = (i / CRACKS) * Math.PI * 2 + ctx.rng() * 0.8;
      let fx = cx, fy = cy;
      const path: [number, number][] = [];
      for (let s = 0; s < 20; s++) {
        a += (ctx.rng() - 0.5) * 1.1; // zygzak: kierunek błądzi
        fx += Math.cos(a); fy += Math.sin(a);
        const x = Math.round(fx), y = Math.round(fy);
        // Rysa kończy się przed konturem (kontur zostaje czarny).
        if (!isIn(x, y) || !isIn(x + 1, y) || !isIn(x - 1, y) || !isIn(x, y + 1) || !isIn(x, y - 1)) break;
        const last = path[path.length - 1];
        if (!last || last[0] !== x || last[1] !== y) path.push([x, y]);
      }
      crackSteps.push(path);
    }
    // Kolejność odsłaniania: rysy rosną równo, wszystkie naraz od środka.
    const crackOrder: [number, number][] = [];
    for (let s = 0; s < 20; s++) for (const p of crackSteps) { const c = p[s]; if (c) crackOrder.push(c); }

    // --- rysowanie: dwie połówki (lewa / prawa) w osobnych grupach, żeby na końcu się rozjechały
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `-1 -1 ${W + 2} ${H + 2}`);
    svg.setAttribute('class', 'skl-rock');
    const gl = document.createElementNS(NS, 'g');
    gl.setAttribute('class', 'skl-l');
    const gr = document.createElementNS(NS, 'g');
    gr.setAttribute('class', 'skl-r');
    svg.append(gl, gr);
    // Linia podziału lekko zygzakiem (kolumna zależna od wiersza).
    const splitX = (y: number): number => cx + (y % 4 < 2 ? 0 : 1);
    const rect = (g: SVGGElement, x: number, y: number, w: number, fill: string): SVGRectElement => {
      const r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', String(x)); r.setAttribute('y', String(y));
      r.setAttribute('width', String(w)); r.setAttribute('height', '1');
      r.setAttribute('fill', fill);
      g.append(r);
      return r;
    };
    const shade = (x: number, y: number): string => {
      if (!isIn(x, y)) {
        const edge = isIn(x - 1, y) || isIn(x + 1, y) || isIn(x, y - 1) || isIn(x, y + 1);
        return edge ? C.out : '';
      }
      if (!isIn(x, y - 1) || !isIn(x - 1, y)) return C.hi;
      if (!isIn(x, y + 2) || !isIn(x + 2, y)) return C.lo;
      if (!isIn(x, y + 3) || !isIn(x + 3, y)) return C.mid;
      return ctx.rng() < 0.12 ? C.mid : C.base;
    };
    for (let y = -1; y <= H; y++) {
      // Sąsiednie kratki w tym samym kolorze łączymy w jeden prostokąt (mniej elementów).
      let runX = -1, runC = '', runG: SVGGElement = gl;
      const flush = (endX: number): void => { if (runC) rect(runG, runX, y, endX - runX, runC); runC = ''; };
      for (let x = -1; x <= W; x++) {
        const c = shade(x, y);
        const g = x < splitX(y) ? gl : gr;
        if (c !== runC || g !== runG) { flush(x); runX = x; runC = c; runG = g; }
      }
      flush(W + 1);
    }
    const crackRects = crackOrder.map(([x, y]) => {
      const r = rect(x < splitX(y) ? gl : gr, x, y, 1, C.crack);
      r.style.display = 'none';
      return r;
    });
    stage.append(svg);

    const show = (): void => {
      countNum.innerHTML = `${hits}<span>/${need}</span>`;
      pips.forEach((p, i) => p.classList.toggle('on', i < hits));
      const visible = Math.round((hits / need) * crackRects.length);
      crackRects.forEach((r, i) => { r.style.display = i < visible ? '' : 'none'; });
    };
    const restart = (el: Element, cls: string): void => {
      el.classList.remove(cls);
      void el.getBoundingClientRect(); // restart animacji
      el.classList.add(cls);
    };
    const chips = (px: number, py: number, n: number, spread: number): void => {
      for (let i = 0; i < n; i++) {
        const d = document.createElement('i');
        d.className = 'skl-chip';
        const a = ctx.rng() * Math.PI * 2;
        const r = spread * (0.5 + ctx.rng() * 0.7);
        d.style.left = `${px}px`;
        d.style.top = `${py}px`;
        d.style.setProperty('--dx', `${Math.round(Math.cos(a) * r)}px`);
        d.style.setProperty('--dy', `${Math.round(Math.sin(a) * r - spread * 0.3)}px`);
        if (ctx.rng() < 0.4) d.style.background = C.base;
        stage.append(d);
      }
    };

    const onTap = (e: PointerEvent): void => {
      e.preventDefault();
      if (hits >= need) return;
      hits++;
      const sb = stage.getBoundingClientRect();
      const px = e.clientX - sb.left, py = e.clientY - sb.top;
      restart(svg, 'hit');
      restart(countBox, 'pop');
      show();
      if (hits >= need) {
        ctx.buzz([30, 30, 60]);
        svg.classList.add('broken');
        chips(sb.width / 2, sb.height / 2, CHIPS * 3, Math.min(sb.width, sb.height) * 0.5);
        countBox.classList.add('ok');
        tip.textContent = t('minigierki.skala.sukces');
        doneTimer = setTimeout(() => ctx.done(), Math.max(0, MIN_DONE_MS - (performance.now() - startedAt)));
        return;
      }
      ctx.buzz(15);
      chips(px, py, CHIPS, 70);
    };
    const onAnimEnd = (e: AnimationEvent): void => {
      const t = e.target;
      if (t instanceof HTMLElement && t.classList.contains('skl-chip')) t.remove();
      else if (t === svg) svg.classList.remove('hit');
      else if (t === countBox) countBox.classList.remove('pop');
    };
    stage.addEventListener('pointerdown', onTap);
    wrap.addEventListener('animationend', onAnimEnd);
    show();
    return () => {
      stage.removeEventListener('pointerdown', onTap);
      wrap.removeEventListener('animationend', onAnimEnd);
      if (doneTimer !== null) clearTimeout(doneTimer);
      style.remove();
      wrap.remove();
    };
  },
};
