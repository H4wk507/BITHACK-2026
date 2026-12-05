// „Wypchnij wagonik”: tor ma 1/2/3 zwrotnice (rozwidlenie na dwa tory, na jednym kamień).
// Tapnięcie toru przestawia zwrotnicę na ten tor; przeciągnij wagonik do prawej krawędzi.
// Na torze z kamieniem wagonik staje przed kamieniem. Zwrotnicy, na której stoi wagonik, nie da się przestawić.
// Decyzja: docs/decisions/design/2026-12-05-minigierki-z-decyzja.md
import type { MinigameDef } from './types.ts';

// Pozycje na torze: 0 = lewa krawędź, 1 = prawa.
const START_ZONE = 0.18;
const END_ZONE = 0.1;
const WAGON_START = 0.06;
const FINISH_AT = 0.95;
/** Część odcinka zajęta przez rozjazd na początku i zjazd na końcu. */
const FORK = 0.22;
/** Gdzie na odcinku leży kamień (ułamek odcinka). */
const ROCK_AT = 0.7;
const WAGON_W = 48;
const WAGON_H = 34;
const TOP = 44;
/** Serwer odrzuca wynik szybszy niż balance.minigameMinMs (1,5 s); poziom 1 da się przejść w ~1 s, więc wynik czeka. */
const MIN_DONE_MS = 1600;

export const wagonik: MinigameDef = {
  id: 'wagonik',
  title: 'WYPCHNIJ WAGONIK',
  mount(root, ctx) {
    const lvl = Math.min(3, Math.max(1, Math.round(ctx.level)));
    const segs = lvl;
    // rock[i]: tor z kamieniem (0 = górny, 1 = dolny); sw[i]: tor ustawiony na zwrotnicy.
    const rock: number[] = [];
    const sw: number[] = [];
    for (let i = 0; i < segs; i++) { rock.push(ctx.rng() < 0.5 ? 0 : 1); sw.push(ctx.rng() < 0.5 ? 0 : 1); }
    // Co najmniej jedna zwrotnica na start prowadzi na kamień (trzeba coś przestawić).
    const forced = Math.floor(ctx.rng() * segs);
    sw[forced] = rock[forced] ?? 0;

    root.innerHTML = '';
    const info = document.createElement('div');
    info.className = 'mg-info';
    info.textContent = 'Tapnij tor bez kamienia, pchnij wagonik →';
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute; inset:0; width:100%; height:100%; touch-action:none;';
    root.append(canvas, info);
    const c2d = canvas.getContext('2d');

    const segW = (1 - START_ZONE - END_ZONE) / segs;
    const segStart = (i: number): number => START_ZONE + i * segW;
    let wx = WAGON_START;
    let dragging = false;
    /** Palec, który pcha wagonik (inne palce nie przerywają przeciągania). */
    let pid: number | null = null;
    const startedAt = performance.now();
    let doneTimer: ReturnType<typeof setTimeout> | null = null;
    let grabOffset = 0;
    let finished = false;
    let blockedAt: number | null = null; // odcinek, na którego kamieniu wagonik ostatnio stanął
    let geo = { pad: 20, width: 1, cy: 0, lane: 60 };

    const toPx = (x: number): number => geo.pad + x * geo.width;
    const fromPx = (px: number): number => (px - geo.pad) / geo.width;
    const laneY = (l: number): number => geo.cy + (l === 0 ? -geo.lane : geo.lane);
    const segOf = (x: number): number | null => {
      const i = Math.floor((x - START_ZONE) / segW);
      return i >= 0 && i < segs ? i : null;
    };
    /** Wysokość toru w punkcie x przy obecnych zwrotnicach. */
    const trackY = (x: number): number => {
      const i = segOf(x);
      if (i === null) return geo.cy;
      const f = (x - segStart(i)) / segW;
      const ly = laneY(sw[i] ?? 0);
      if (f < FORK) return geo.cy + (ly - geo.cy) * (f / FORK);
      if (f > 1 - FORK) return ly + (geo.cy - ly) * ((f - (1 - FORK)) / FORK);
      return ly;
    };
    const halfW = (): number => WAGON_W / 2 / geo.width;
    /** Najdalej, dokąd wagonik dojedzie z pozycji x (pierwszy kamień przed nim na ustawionym torze). */
    const maxX = (from: number): { x: number; seg: number | null } => {
      for (let i = 0; i < segs; i++) {
        if (sw[i] !== rock[i]) continue;
        // Odcinek, na który wagonik już wjechał, nie blokuje: jego zwrotnica była zablokowana od wjazdu (locked).
        if (from >= segStart(i)) continue;
        // Tor z kamieniem: wagonik czeka przed rozjazdem, cały na głównym torze, więc zwrotnica nie jest zablokowana.
        return { x: segStart(i) - halfW() - 2 / geo.width, seg: i };
      }
      return { x: 1, seg: null };
    };
    /** Zwrotnica jest zablokowana, gdy jakakolwiek część wagonika jest na jej odcinku
     *  (inaczej dałoby się przestawić tor pod wagonikiem i przejechać przez kamień). */
    const locked = (i: number): boolean => wx + halfW() > segStart(i) && wx - halfW() < segStart(i) + segW;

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
      geo = { pad: 16, width: w - 32, cy: TOP + (h - TOP) / 2, lane: Math.min(90, (h - TOP) * 0.2) };

      // Koniec trasy: wyjście z kopalni.
      c2d.fillStyle = '#46A758';
      c2d.globalAlpha = 0.25;
      c2d.fillRect(toPx(FINISH_AT), geo.cy - geo.lane - 40, toPx(1) - toPx(FINISH_AT) + 16, geo.lane * 2 + 80);
      c2d.globalAlpha = 1;

      const rail = (pts: [number, number][], on: boolean): void => {
        const first = pts[0];
        if (!first) return;
        c2d.strokeStyle = on ? '#C9A26B' : '#4a3720';
        c2d.lineWidth = on ? 10 : 6;
        c2d.lineCap = 'round';
        c2d.lineJoin = 'round';
        c2d.beginPath();
        c2d.moveTo(first[0], first[1]);
        for (const [x, y] of pts) c2d.lineTo(x, y);
        c2d.stroke();
      };
      rail([[toPx(0), geo.cy], [toPx(START_ZONE), geo.cy]], true);
      rail([[toPx(1 - END_ZONE), geo.cy], [toPx(1), geo.cy]], true);
      for (let i = 0; i < segs; i++) {
        const a = segStart(i), b = a + segW;
        // Pole tapnięcia: podświetlenie aktywnego toru.
        for (const l of [0, 1]) {
          const on = sw[i] === l;
          rail([[toPx(a), geo.cy], [toPx(a + segW * FORK), laneY(l)], [toPx(b - segW * FORK), laneY(l)], [toPx(b), geo.cy]], on);
        }
        // Kamień.
        const rx = toPx(a + ROCK_AT * segW), ry = laneY(rock[i] ?? 0);
        c2d.fillStyle = '#8A8F98';
        c2d.beginPath();
        c2d.moveTo(rx - 22, ry + 14); c2d.lineTo(rx - 16, ry - 12); c2d.lineTo(rx + 2, ry - 20);
        c2d.lineTo(rx + 20, ry - 8); c2d.lineTo(rx + 22, ry + 14); c2d.closePath();
        c2d.fill();
        if (blockedAt === i) { c2d.strokeStyle = '#E5484D'; c2d.lineWidth = 3; c2d.stroke(); }
        // Zwrotnica: strzałka na rozjeździe (kłódka, gdy stoi na niej wagonik).
        const fx = toPx(a + segW * FORK * 0.5);
        const fy = geo.cy + ((laneY(sw[i] ?? 0) - geo.cy) * 0.5);
        c2d.fillStyle = locked(i) ? '#A67C4E' : '#FFB000';
        c2d.beginPath();
        c2d.arc(fx, fy, 9, 0, Math.PI * 2);
        c2d.fill();
      }
      // Wagonik.
      const x = toPx(wx), y = trackY(wx);
      c2d.fillStyle = finished ? '#46A758' : '#FFB000';
      c2d.fillRect(x - WAGON_W / 2, y - WAGON_H - 4, WAGON_W, WAGON_H); // nie roundRect: brak na iOS < 16
      c2d.fillStyle = '#140D06';
      c2d.fillRect(x - WAGON_W / 2 + 6, y - WAGON_H + 2, WAGON_W - 12, 10); // węgiel w środku
      c2d.beginPath();
      c2d.arc(x - 13, y - 2, 7, 0, Math.PI * 2);
      c2d.arc(x + 13, y - 2, 7, 0, Math.PI * 2);
      c2d.fill();
    };

    const local = (e: PointerEvent): { x: number; y: number } => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    const onDown = (e: PointerEvent): void => {
      if (finished || dragging) return;
      const pt = local(e);
      e.preventDefault();
      // Złap wagonik (duży margines na palec).
      if (Math.abs(pt.x - toPx(wx)) < WAGON_W && Math.abs(pt.y - (trackY(wx) - WAGON_H / 2)) < WAGON_H + 24) {
        dragging = true;
        pid = e.pointerId;
        grabOffset = fromPx(pt.x) - wx;
        try { canvas.setPointerCapture(e.pointerId); } catch { /* bez przechwycenia też działa */ }
        return;
      }
      // Tapnięcie toru: przestaw zwrotnicę odcinka na tor po tej stronie.
      const i = segOf(fromPx(pt.x));
      if (i === null) return;
      if (locked(i)) { ctx.buzz(10); return; }
      const lane = pt.y < geo.cy ? 0 : 1;
      if (sw[i] !== lane) { sw[i] = lane; ctx.buzz(15); if (blockedAt === i) blockedAt = null; }
      draw();
    };
    const onMove = (e: PointerEvent): void => {
      if (!dragging || e.pointerId !== pid) return;
      const want = Math.max(WAGON_START, Math.min(1, fromPx(local(e).x) - grabOffset));
      const lim = maxX(wx);
      if (want > lim.x) {
        wx = Math.max(wx, lim.x);
        if (blockedAt !== lim.seg) { blockedAt = lim.seg; ctx.buzz([60, 30, 60]); }
      } else {
        wx = want;
      }
      if (wx >= FINISH_AT) {
        finished = true;
        dragging = false;
        info.textContent = 'WYJECHAŁ!';
        doneTimer = setTimeout(() => ctx.done(), Math.max(0, MIN_DONE_MS - (performance.now() - startedAt)));
      }
      draw();
    };
    const onUp = (e: PointerEvent): void => {
      if (e.pointerId !== pid) return;
      dragging = false;
      pid = null;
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
