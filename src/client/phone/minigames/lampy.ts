// „Podłącz lampy”: przeciągnij kabel od lampy do gniazda w tym samym kolorze, po kratce.
// Kable nie mogą się krzyżować: kabel nie wejdzie na pole zajęte przez inny kabel ani na cudzą lampę/gniazdo.
// Puszczony niedokończony kabel wraca. Plansza zawsze ma rozwiązanie (generowana z gotowych ścieżek).
// Decyzja: docs/decisions/design/2026-12-05-minigierki-z-decyzja.md
import type { MinigameDef } from './types.ts';

/** Poziom 1/2/3: rozmiar planszy i liczba kabli. */
const LEVELS = [{ size: 4, cables: 3 }, { size: 5, cables: 4 }, { size: 5, cables: 5 }] as const;
const CABLE_COLORS = ['#FFB000', '#E5484D', '#46A758', '#4AA3DF', '#B56CE0'] as const;
/** Długość wygenerowanej ścieżki (pola), żeby lampa nie stała tuż przy gnieździe. */
const MIN_PATH = 4;
const MAX_PATH = 6;
const GEN_TRIES = 300;
const TOP = 44; // miejsce na napis u góry
/** Serwer odrzuca wynik szybszy niż balance.minigameMinMs (1,5 s); poziom 1 da się ułożyć w ~1,1 s, więc wynik czeka. */
const MIN_DONE_MS = 1600;

type Cell = number; // indeks pola: y * size + x

/** ends: [lampa, gniazdo] dla każdego kabla; solution: ścieżki, z których powstała plansza (dowód rozwiązywalności). */
export interface Puzzle { size: number; ends: [Cell, Cell][]; solution: Cell[][] }

export function generate(size: number, cables: number, rng: () => number): Puzzle {
  const n = size * size;
  const neighbors = (c: Cell): Cell[] => {
    const x = c % size, y = Math.floor(c / size), out: Cell[] = [];
    if (x > 0) out.push(c - 1);
    if (x < size - 1) out.push(c + 1);
    if (y > 0) out.push(c - size);
    if (y < size - 1) out.push(c + size);
    return out;
  };
  const dist = (a: Cell, b: Cell): number => Math.abs((a % size) - (b % size)) + Math.abs(Math.floor(a / size) - Math.floor(b / size));
  for (let attempt = 0; attempt < GEN_TRIES; attempt++) {
    const used = new Array<boolean>(n).fill(false);
    const ends: [Cell, Cell][] = [];
    const solution: Cell[][] = [];
    for (let k = 0; k < cables; k++) {
      let placed = false;
      for (let t = 0; t < 30 && !placed; t++) {
        const free: Cell[] = [];
        for (let c = 0; c < n; c++) if (!used[c]) free.push(c);
        const start = free[Math.floor(rng() * free.length)];
        if (start === undefined) break;
        const want = MIN_PATH + Math.floor(rng() * (MAX_PATH - MIN_PATH + 1));
        const path: Cell[] = [start];
        while (path.length < want) {
          const last = path[path.length - 1] ?? start;
          const opts = neighbors(last).filter((c) => !used[c] && !path.includes(c));
          const pick = opts[Math.floor(rng() * opts.length)];
          if (pick === undefined) break;
          path.push(pick);
        }
        const end = path[path.length - 1] ?? start;
        if (path.length < MIN_PATH || dist(start, end) < 2) continue;
        for (const c of path) used[c] = true;
        ends.push([start, end]);
        solution.push(path);
        placed = true;
      }
      if (!placed) break;
    }
    if (ends.length === cables) return { size, ends, solution };
  }
  // Zapas (praktycznie nieosiągalny): kable w kolejnych wierszach, od lewej do prawej krawędzi.
  const rowsEnds = Array.from({ length: cables }, (_, k): [Cell, Cell] => [k * size, k * size + size - 1]);
  return { size, ends: rowsEnds, solution: rowsEnds.map(([a]) => Array.from({ length: size }, (_, i) => a + i)) };
}

export const lampy: MinigameDef = {
  id: 'lampy',
  title: 'PODŁĄCZ LAMPY',
  mount(root, ctx) {
    const lvl = Math.min(3, Math.max(1, Math.round(ctx.level)));
    const cfg = LEVELS[lvl - 1] ?? LEVELS[0];
    const { size, ends } = generate(cfg.size, cfg.cables, ctx.rng);
    root.innerHTML = '';
    const info = document.createElement('div');
    info.className = 'mg-info';
    info.textContent = 'Kable nie mogą się krzyżować';
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute; inset:0; width:100%; height:100%; touch-action:none;';
    root.append(canvas, info);
    const c2d = canvas.getContext('2d');

    const endColor = new Map<Cell, number>();
    ends.forEach(([a, b], k) => { endColor.set(a, k); endColor.set(b, k); });
    const paths: Cell[][] = ends.map(() => []);
    const complete: boolean[] = ends.map(() => false);
    let active: number | null = null;
    /** Palec, który prowadzi kabel (inne palce są ignorowane). */
    let pid: number | null = null;
    /** Dotknięcie gotowego kabla: zmiana dopiero, gdy palec ruszy się na inne pole (przypadkowe muśnięcie nic nie psuje). */
    let pending: { k: number; cell: Cell } | null = null;
    const startedAt = performance.now();
    let doneTimer: ReturnType<typeof setTimeout> | null = null;
    /** Kabel stoi na przeszkodzie: wibracja raz, nie przy każdym ruchu palca (i nie na przemian dla dwóch osi). */
    let stuck = false;
    let finished = false;
    let geo = { x0: 0, y0: 0, cell: 1 };

    const owner = (c: Cell): number | null => {
      const e = endColor.get(c);
      if (e !== undefined) return e;
      const k = paths.findIndex((p) => p.includes(c));
      return k < 0 ? null : k;
    };

    const draw = (): void => {
      if (!c2d) return;
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      c2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      c2d.clearRect(0, 0, w, h);
      const board = Math.min(w - 20, h - TOP - 10);
      if (board <= 0) return; // ukryty albo za mały ekran: nic do narysowania
      const cell = board / size;
      geo = { x0: (w - board) / 2, y0: TOP + (h - TOP - board) / 2, cell };
      const cx = (c: Cell): number => geo.x0 + ((c % size) + 0.5) * cell;
      const cy = (c: Cell): number => geo.y0 + (Math.floor(c / size) + 0.5) * cell;
      c2d.fillStyle = '#2a1c0e';
      for (let c = 0; c < size * size; c++) {
        // fillRect zamiast roundRect: roundRect nie istnieje na iOS < 16.
        c2d.fillRect(geo.x0 + (c % size) * cell + 3, geo.y0 + Math.floor(c / size) * cell + 3, cell - 6, cell - 6);
      }
      paths.forEach((p, k) => {
        const first = p[0];
        if (first === undefined) return;
        c2d.strokeStyle = CABLE_COLORS[k] ?? '#fff';
        c2d.lineWidth = cell * 0.28;
        c2d.lineCap = 'round';
        c2d.lineJoin = 'round';
        c2d.beginPath();
        c2d.moveTo(cx(first), cy(first));
        for (const c of p) c2d.lineTo(cx(c), cy(c));
        c2d.stroke();
      });
      ends.forEach(([lamp, socket], k) => {
        const col = CABLE_COLORS[k] ?? '#fff';
        const r = cell * 0.34;
        // Gniazdo: kwadrat. Lampa: koło, po podłączeniu świeci.
        c2d.fillStyle = col;
        c2d.fillRect(cx(socket) - r, cy(socket) - r, r * 2, r * 2);
        c2d.fillStyle = '#140D06';
        c2d.fillRect(cx(socket) - r * 0.45, cy(socket) - r * 0.2, r * 0.25, r * 0.4);
        c2d.fillRect(cx(socket) + r * 0.2, cy(socket) - r * 0.2, r * 0.25, r * 0.4);
        if (complete[k]) {
          c2d.fillStyle = col;
          c2d.globalAlpha = 0.3;
          c2d.beginPath();
          c2d.arc(cx(lamp), cy(lamp), r * 1.5, 0, Math.PI * 2);
          c2d.fill();
          c2d.globalAlpha = 1;
        }
        c2d.fillStyle = col;
        c2d.beginPath();
        c2d.arc(cx(lamp), cy(lamp), r, 0, Math.PI * 2);
        c2d.fill();
        c2d.fillStyle = complete[k] ? '#FFF6D0' : '#140D06';
        c2d.beginPath();
        c2d.arc(cx(lamp), cy(lamp), r * 0.45, 0, Math.PI * 2);
        c2d.fill();
      });
    };

    const cellAt = (e: PointerEvent): Cell | null => {
      const rect = canvas.getBoundingClientRect();
      const gx = Math.floor((e.clientX - rect.left - geo.x0) / geo.cell);
      const gy = Math.floor((e.clientY - rect.top - geo.y0) / geo.cell);
      if (gx < 0 || gy < 0 || gx >= size || gy >= size) return null;
      return gy * size + gx;
    };

    /** Jeden krok kabla k na sąsiednie pole n. false = zablokowane. */
    const extend = (k: number, n: Cell): boolean => {
      const p = paths[k];
      if (!p) return false;
      const idx = p.indexOf(n);
      if (idx >= 0) { p.length = idx + 1; complete[k] = false; return true; } // cofnięcie
      if (complete[k]) return false;
      const own = owner(n);
      if (own !== null && own !== k) { // cudzy kabel albo lampa: nie krzyżujemy
        if (!stuck) ctx.buzz(10);
        stuck = true;
        return false;
      }
      stuck = false;
      p.push(n);
      if (endColor.get(n) === k) { complete[k] = true; ctx.buzz(25); }
      return true;
    };

    const moveTo = (target: Cell): void => {
      if (active === null) return;
      const p = paths[active];
      for (let guard = 0; guard < size * 2 && p; guard++) {
        const last = p[p.length - 1];
        if (last === undefined || last === target) return;
        const dx = (target % size) - (last % size), dy = Math.floor(target / size) - Math.floor(last / size);
        // Najpierw oś z większą różnicą; zajęta → druga oś (ruch po skosie nie staje na pierwszej przeszkodzie).
        const stepX = dx !== 0 ? last + Math.sign(dx) : null;
        const stepY = dy !== 0 ? last + Math.sign(dy) * size : null;
        const [first, second] = Math.abs(dx) >= Math.abs(dy) ? [stepX, stepY] : [stepY, stepX];
        if (first !== null && extend(active, first)) continue;
        if (second !== null && extend(active, second)) continue;
        return;
      }
    };

    /** Zacznij kabel k od pola c: od lampy/gniazda = od nowa, od pola kabla = skrócenie do tego pola. */
    const startAt = (k: number, c: Cell): void => {
      const p = paths[k];
      if (endColor.get(c) === k || !p) paths[k] = [c];
      else p.length = p.indexOf(c) + 1;
      complete[k] = false;
    };

    const onDown = (e: PointerEvent): void => {
      if (finished || pid !== null) return;
      const c = cellAt(e);
      if (c === null) return;
      const k = endColor.get(c) ?? paths.findIndex((p) => p.includes(c));
      if (k < 0) return;
      e.preventDefault();
      pid = e.pointerId;
      active = k;
      stuck = false;
      if (complete[k]) pending = { k, cell: c };
      else startAt(k, c);
      try { canvas.setPointerCapture(e.pointerId); } catch { /* bez przechwycenia też działa */ }
      draw();
    };
    const onMove = (e: PointerEvent): void => {
      if (active === null || e.pointerId !== pid) return;
      const c = cellAt(e);
      if (c === null) return;
      if (pending) {
        if (c === pending.cell) return;
        startAt(pending.k, pending.cell);
        pending = null;
      }
      moveTo(c);
      draw();
    };
    const onUp = (e: PointerEvent): void => {
      if (e.pointerId !== pid) return;
      pid = null;
      pending = null;
      if (active === null) return;
      if (!complete[active]) paths[active] = []; // niedokończony kabel wraca
      active = null;
      draw();
      if (complete.every(Boolean)) {
        finished = true;
        info.textContent = 'ŚWIATŁO!';
        doneTimer = setTimeout(() => ctx.done(), Math.max(0, MIN_DONE_MS - (performance.now() - startedAt)));
      }
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    draw();
    return () => {
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      if (doneTimer !== null) clearTimeout(doneTimer);
    };
  },
};
