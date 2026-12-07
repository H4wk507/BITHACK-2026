// „Podłącz lampy”: przeciągnij kabel od lampy do gniazda w tym samym kolorze, po kratce.
// Kable nie mogą się krzyżować: kabel nie wejdzie na pole zajęte przez inny kabel ani na cudzą lampę/gniazdo.
// Puszczony niedokończony kabel wraca. Plansza zawsze ma rozwiązanie (generowana z gotowych ścieżek).
// Każdy kolor ma też numer (1, 2, 3…) na lampie i gnieździe – czytelne także dla daltonistów.
// Decyzje: docs/decisions/design/2026-12-05-minigierki-z-decyzja.md, docs/decisions/design/2026-12-05-lampy-czytelnosc.md
import { t } from '../../../shared/teksty.ts';
import type { MinigameDef } from './types.ts';

/** Poziom 1/2/3: plansza (kolumny × wiersze) i liczba kabli. Playtest na małych telefonach: wąskie plansze 3×N
 *  (duże pola także w poziomie – plansza obraca się do kształtu ekranu) i najwyżej 2/2/3 kable. */
const LEVELS = [{ cols: 3, rows: 3, cables: 2 }, { cols: 3, rows: 4, cables: 2 }, { cols: 3, rows: 5, cables: 3 }] as const;
/** Kolory rozróżnialne przy daltonizmie (bursztyn / błękit / róż / seledyn) + numer na każdym końcu kabla. */
const CABLE_COLORS = ['#FFB000', '#56B4E9', '#F07AC8', '#3FE0B0', '#F3E6C8'] as const;
/** Długość wygenerowanej ścieżki (pola), żeby lampa nie stała tuż przy gnieździe. */
const MIN_PATH = 3;
const MAX_PATH = 5;
const GEN_TRIES = 300;
/** Puszczenie palca do tylu pól (środek–środek) od właściwego gniazda dociąga kabel do gniazda. */
const SNAP_CELLS = 1.15;
/** Dotknięcie do pół pola poza planszą liczy się jako skrajne pole (palec na krawędzi). */
const EDGE_CELLS = 0.5;
/** Serwer odrzuca wynik szybszy niż balance.minigameMinMs (1,5 s); poziom 1 da się ułożyć w ~1,1 s, więc wynik czeka. */
const MIN_DONE_MS = 1600;
/** Rozbłysk lampy po podłączeniu (ms). */
const FLASH_MS = 450;
const BG = '#140D06';
const CELL_BG = '#2a1c0e';
/** Piksel pixel artu: ok. 4 px CSS na piksel płótna. */
const PIXEL = 4;

type Cell = number; // indeks pola: y * cols + x

/** ends: [lampa, gniazdo] dla każdego kabla; solution: ścieżki, z których powstała plansza (dowód rozwiązywalności). */
export interface Puzzle { cols: number; rows: number; ends: [Cell, Cell][]; solution: Cell[][] }

export function generate(cols: number, rows: number, cables: number, rng: () => number): Puzzle {
  const n = cols * rows;
  const neighbors = (c: Cell): Cell[] => {
    const x = c % cols, y = Math.floor(c / cols), out: Cell[] = [];
    if (x > 0) out.push(c - 1);
    if (x < cols - 1) out.push(c + 1);
    if (y > 0) out.push(c - cols);
    if (y < rows - 1) out.push(c + cols);
    return out;
  };
  const dist = (a: Cell, b: Cell): number => Math.abs((a % cols) - (b % cols)) + Math.abs(Math.floor(a / cols) - Math.floor(b / cols));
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
    if (ends.length === cables) return { cols, rows, ends, solution };
  }
  // Zapas (praktycznie nieosiągalny): kable w kolejnych wierszach, od lewej do prawej krawędzi.
  const rowsEnds = Array.from({ length: cables }, (_, k): [Cell, Cell] => [k * cols, k * cols + cols - 1]);
  return { cols, rows, ends: rowsEnds, solution: rowsEnds.map(([a]) => Array.from({ length: cols }, (_, i) => a + i)) };
}

/** Cyfry 3×5 do numerów na lampach i gniazdach (pixel art, bez wygładzania czcionki). */
const DIGITS: Record<string, readonly string[]> = {
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['##.', '..#', '.#.', '#..', '###'],
  '3': ['##.', '..#', '.#.', '..#', '##.'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '##.', '..#', '##.'],
};

/** Style minigierki: tylko pod .lp (wstrzykiwane przy montażu, usuwane przy sprzątaniu). Pixel art: ostre rogi, twarde cienie. */
const CSS = `
.lp { position:absolute; inset:0; display:flex; flex-direction:column; font-family:var(--px-font, ui-monospace, Menlo, Consolas, monospace); }
.lp * { border-radius:0; }
.lp-top { flex:none; display:flex; align-items:center; gap:10px; padding:8px 10px 2px; }
.lp-help { flex:1; min-width:0; font-size:16px; line-height:1.2; color:var(--ink, #F3E6C8); }
.lp.wide { flex-direction:row; }
.lp.wide .lp-top { width:34%; max-width:200px; flex-direction:column; align-items:flex-start; justify-content:center; padding:6px 0 6px 10px; }
.lp.wide .lp-help { flex:none; }
.lp-prog { flex:none; display:flex; align-items:center; gap:5px; padding:2px 8px; background:var(--bg-3, #2A1C0E); border:3px solid #000;
  box-shadow:var(--px-shadow, 4px 4px 0 #000); font-family:var(--px-font-head, var(--px-font, ui-monospace, Menlo, monospace));
  font-size:26px; line-height:1.1; color:var(--me, #FFB000); }
.lp-pip { width:12px; height:12px; background:var(--line, #3A2A18); border:2px solid #000; }
.lp-pip.on { background:var(--me, #FFB000); }
.lp-prog.win { background:var(--me, #FFB000); color:var(--bg, #140D06); }
.lp-prog.win .lp-pip { background:var(--bg, #140D06); }
.lp-board { flex:1; min-height:0; display:flex; align-items:center; justify-content:center; overflow:hidden; }
.lp canvas { display:block; touch-action:none; image-rendering:pixelated; image-rendering:crisp-edges; }
`;

export const lampy: MinigameDef = {
  id: 'lampy',
  title: t('minigierki.lampy.tytul'),
  mount(root, ctx) {
    const lvl = Math.min(3, Math.max(1, Math.round(ctx.level)));
    const cfg = LEVELS[lvl - 1] ?? LEVELS[0];
    const { cols, rows, ends } = generate(cfg.cols, cfg.rows, cfg.cables, ctx.rng);
    root.innerHTML = '';
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);

    const wrap = document.createElement('div');
    wrap.className = 'lp';
    const top = document.createElement('div');
    top.className = 'lp-top';
    const help = document.createElement('div');
    help.className = 'lp-help';
    help.textContent = t('minigierki.lampy.podpowiedz');
    const prog = document.createElement('div');
    prog.className = 'lp-prog';
    const pips = ends.map(() => { const s = document.createElement('span'); s.className = 'lp-pip'; return s; });
    const count = document.createElement('span');
    prog.append(...pips, count);
    top.append(help, prog);
    const boardBox = document.createElement('div');
    boardBox.className = 'lp-board';
    const canvas = document.createElement('canvas');
    boardBox.append(canvas);
    wrap.append(top, boardBox);
    root.append(wrap);
    const c2d = canvas.getContext('2d');

    const endColor = new Map<Cell, number>();
    ends.forEach(([a, b], k) => { endColor.set(a, k); endColor.set(b, k); });
    const paths: Cell[][] = ends.map(() => []);
    const complete: boolean[] = ends.map(() => false);
    /** Chwila podłączenia kabla k (rozbłysk lampy). */
    const litAt: number[] = ends.map(() => 0);
    let active: number | null = null;
    /** Palec, który prowadzi kabel (inne palce są ignorowane). */
    let pid: number | null = null;
    /** Dotknięcie gotowego kabla: zmiana dopiero, gdy palec ruszy się na inne pole (przypadkowe muśnięcie nic nie psuje). */
    let pending: { k: number; cell: Cell } | null = null;
    const startedAt = performance.now();
    let doneTimer: ReturnType<typeof setTimeout> | null = null;
    let frame: number | null = null;
    /** Kabel stoi na przeszkodzie: wibracja raz, nie przy każdym ruchu palca (i nie na przemian dla dwóch osi). */
    let stuck = false;
    let finished = false;
    /** Geometria w pikselach płótna (niska rozdzielczość); px = ile pikseli CSS ma jeden piksel płótna;
     *  tr = plansza obrócona (kolumny pionowo), gdy ekran jest szeroki – większe pola w poziomie. */
    let geo = { x0: 0, y0: 0, cell: 1, px: 4, tr: false };
    /** Pole logiczne (x, y) → pole na ekranie (kolumna, wiersz). */
    const disp = (c: Cell): [number, number] => {
      const x = c % cols, y = Math.floor(c / cols);
      return geo.tr ? [y, x] : [x, y];
    };

    const updateProgress = (): void => {
      const n = complete.filter(Boolean).length;
      pips.forEach((p, k) => p.classList.toggle('on', k < n));
      count.textContent = `${n}/${ends.length}`;
      prog.classList.toggle('win', finished);
      if (finished) help.textContent = t('minigierki.lampy.sukces');
    };

    const owner = (c: Cell): number | null => {
      const e = endColor.get(c);
      if (e !== undefined) return e;
      const k = paths.findIndex((p) => p.includes(c));
      return k < 0 ? null : k;
    };

    const draw = (): void => {
      frame = null;
      if (!c2d) return;
      // Szeroki ekran (telefon w poziomie): instrukcja z boku, żeby plansza dostała całą wysokość.
      wrap.classList.toggle('wide', wrap.clientWidth > wrap.clientHeight * 1.3);
      // Płótno w niskiej rozdzielczości (~4 px CSS na piksel, całkowita liczba pikseli urządzenia), skalowane bez wygładzania.
      const dpr = window.devicePixelRatio || 1;
      const px = Math.max(1, Math.round(PIXEL * dpr)) / dpr;
      const lw = Math.floor(boardBox.clientWidth / px), lh = Math.floor(boardBox.clientHeight / px);
      if (lw <= 0 || lh <= 0) return; // ukryty albo za mały ekran: nic do narysowania
      if (canvas.width !== lw || canvas.height !== lh) {
        canvas.width = lw;
        canvas.height = lh;
        canvas.style.width = `${lw * px}px`;
        canvas.style.height = `${lh * px}px`;
      }
      c2d.setTransform(1, 0, 0, 1, 0, 0);
      c2d.clearRect(0, 0, lw, lh);
      // Plansza obrócona albo nie – co daje większe pola. Nie obracamy w trakcie prowadzenia kabla.
      const fit = (w: number, h: number): number => Math.floor(Math.min((lw - 4) / w, (lh - 4) / h));
      const tr = active === null ? fit(rows, cols) > fit(cols, rows) : geo.tr;
      const dw = tr ? rows : cols, dh = tr ? cols : rows;
      const cell = fit(dw, dh);
      if (cell <= 4) return;
      geo = { x0: Math.floor((lw - cell * dw) / 2), y0: Math.floor((lh - cell * dh) / 2), cell, px, tr };
      const half = Math.floor(cell / 2);
      const cx = (c: Cell): number => geo.x0 + disp(c)[0] * cell + half;
      const cy = (c: Cell): number => geo.y0 + disp(c)[1] * cell + half;
      const rect = (x: number, y: number, w: number, h: number, col: string): void => {
        c2d.fillStyle = col;
        c2d.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
      };
      /** Koło ze schodków (wiersz po wierszu), bez wygładzania. */
      const disc = (x: number, y: number, r: number, col: string): void => {
        c2d.fillStyle = col;
        for (let dy = -r; dy <= r; dy++) {
          const hw = Math.floor(Math.sqrt((r + 0.5) * (r + 0.5) - dy * dy));
          c2d.fillRect(x - hw, y + dy, hw * 2 + 1, 1);
        }
      };
      const glyph = (d: string, x: number, y: number, s: number, col: string): void => {
        const rows = DIGITS[d];
        if (!rows) return;
        c2d.fillStyle = col;
        const ox = x - Math.floor((3 * s) / 2), oy = y - Math.floor((5 * s) / 2);
        rows.forEach((row, ry) => {
          for (let rx = 0; rx < row.length; rx++) if (row[rx] === '#') c2d.fillRect(ox + rx * s, oy + ry * s, s, s);
        });
      };
      const now = performance.now();
      let animating = false;

      // Kratka: płytki z twardym cieniem (1 piksel w prawo i w dół).
      for (let c = 0; c < cols * rows; c++) {
        const x = cx(c) - half + 1, y = cy(c) - half + 1;
        rect(x + 1, y + 1, cell - 2, cell - 2, '#000');
        rect(x, y, cell - 2, cell - 2, CELL_BG);
      }

      // Kable: kanciaste odcinki po kratce, z czarnym obrysem (odcina kolor od tła i sąsiadów).
      const t = Math.max(4, Math.round(cell * 0.4));
      const cable = (p: Cell[], col: string, w: number): void => {
        const o = Math.floor(w / 2);
        p.forEach((c, i) => {
          rect(cx(c) - o, cy(c) - o, w, w, col);
          const prev = p[i - 1];
          if (prev === undefined) return;
          const x1 = Math.min(cx(c), cx(prev)), y1 = Math.min(cy(c), cy(prev));
          rect(x1 - o, y1 - o, Math.abs(cx(c) - cx(prev)) + w, Math.abs(cy(c) - cy(prev)) + w, col);
        });
      };
      paths.forEach((p) => cable(p, '#000', t + 2));
      paths.forEach((p, k) => cable(p, CABLE_COLORS[k] ?? '#fff', t));

      const r = Math.max(5, Math.round(cell * 0.4));
      const s = r >= 8 ? 2 : 1; // skala cyfr
      ends.forEach(([lamp, socket], k) => {
        const col = CABLE_COLORS[k] ?? '#fff';
        const num = String(k + 1);
        const lit = complete[k] === true;

        // Gniazdo: kwadrat w kolorze kabla z dwoma bolcami u góry, numerem i twardym cieniem.
        const sx = cx(socket), sy = cy(socket);
        rect(sx - r, sy - r + 2, r * 2 + 2, r * 2 + 1, '#000');
        rect(sx - r - 1, sy - r + 1, r * 2 + 1, r * 2 + 1, '#000');
        rect(sx - r, sy - r + 2, r * 2 - 1, r * 2 - 1, col);
        rect(sx - Math.ceil(r / 2) - 1, sy - r - 1, 2, 3, '#000');
        rect(sx + Math.floor(r / 2), sy - r - 1, 2, 3, '#000');
        glyph(num, sx, sy + 1, s, BG);

        // Lampa: żarówka. Zgaszona = ciemny środek z kolorowym pierścieniem; podłączona = świeci (schodkowa poświata + rozbłysk).
        const lx = cx(lamp), ly = cy(lamp);
        if (lit) {
          const f = Math.min(1, (now - (litAt[k] ?? 0)) / FLASH_MS);
          if (f < 1) animating = true;
          const extra = Math.round(3 * (1 - f)) + 1;
          c2d.globalAlpha = 0.25;
          disc(lx, ly, r + extra + 1, col);
          c2d.globalAlpha = 0.45;
          disc(lx, ly, r + extra - 1, col);
          c2d.globalAlpha = 1;
        }
        disc(lx + 1, ly + 1, r + 1, '#000');
        disc(lx, ly, r + 1, '#000');
        disc(lx, ly, r, col);
        disc(lx, ly, r - (r >= 7 ? 2 : 1), lit ? '#FFF6D0' : BG);
        glyph(num, lx, ly, s, lit ? BG : col);
      });
      if (animating && frame === null) frame = requestAnimationFrame(draw);
    };

    /** Palec w jednostkach pól ekranu (0..dw, 0..dh). */
    const fingerAt = (e: PointerEvent): { fx: number; fy: number } => {
      const rect = canvas.getBoundingClientRect();
      return {
        fx: ((e.clientX - rect.left) / geo.px - geo.x0) / geo.cell,
        fy: ((e.clientY - rect.top) / geo.px - geo.y0) / geo.cell,
      };
    };
    const cellAt = (e: PointerEvent): Cell | null => {
      const { fx, fy } = fingerAt(e);
      const dw = geo.tr ? rows : cols, dh = geo.tr ? cols : rows;
      // Tolerancja na krawędzi: palec tuż za planszą trafia w skrajne pole.
      if (fx < -EDGE_CELLS || fy < -EDGE_CELLS || fx > dw + EDGE_CELLS || fy > dh + EDGE_CELLS) return null;
      const gx = Math.min(dw - 1, Math.max(0, Math.floor(fx))), gy = Math.min(dh - 1, Math.max(0, Math.floor(fy)));
      const [x, y] = geo.tr ? [gy, gx] : [gx, gy];
      return y * cols + x;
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
      if (endColor.get(n) === k) { complete[k] = true; litAt[k] = performance.now(); ctx.buzz(30); }
      return true;
    };

    const moveTo = (target: Cell): void => {
      if (active === null) return;
      const p = paths[active];
      for (let guard = 0; guard < (cols + rows) * 2 && p; guard++) {
        const last = p[p.length - 1];
        if (last === undefined || last === target) return;
        const dx = (target % cols) - (last % cols), dy = Math.floor(target / cols) - Math.floor(last / cols);
        // Najpierw oś z większą różnicą; zajęta → druga oś (ruch po skosie nie staje na pierwszej przeszkodzie).
        const stepX = dx !== 0 ? last + Math.sign(dx) : null;
        const stepY = dy !== 0 ? last + Math.sign(dy) * cols : null;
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
      updateProgress();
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
      updateProgress();
      draw();
    };
    /** Puszczenie blisko właściwego gniazda (albo koniec kabla tuż obok niego): dociągnij kabel do gniazda. */
    const snap = (k: number, e: PointerEvent): void => {
      const p = paths[k], pair = ends[k];
      const first = p?.[0], last = p?.[p.length - 1];
      if (!p || !pair || first === undefined || last === undefined) return;
      const target = first === pair[0] ? pair[1] : pair[0];
      const { fx, fy } = fingerAt(e);
      const [tx, ty] = disp(target), [lx, ly] = disp(last);
      const near = Math.hypot(fx - (tx + 0.5), fy - (ty + 0.5)) <= SNAP_CELLS;
      const adjacent = Math.abs(tx - lx) + Math.abs(ty - ly) <= 1;
      if (near || adjacent) moveTo(target);
    };
    const onUp = (e: PointerEvent): void => {
      if (e.pointerId !== pid) return;
      pid = null;
      pending = null;
      if (active === null) return;
      if (!complete[active]) snap(active, e);
      if (!complete[active]) paths[active] = []; // niedokończony kabel wraca
      active = null;
      if (complete.every(Boolean)) {
        finished = true;
        ctx.buzz([30, 40, 60]);
        doneTimer = setTimeout(() => ctx.done(), Math.max(0, MIN_DONE_MS - (performance.now() - startedAt)));
      }
      updateProgress();
      draw();
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    const ro = new ResizeObserver(() => draw());
    ro.observe(boardBox);
    ro.observe(wrap);
    updateProgress();
    draw();
    return () => {
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      if (doneTimer !== null) clearTimeout(doneTimer);
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      style.remove();
    };
  },
};
