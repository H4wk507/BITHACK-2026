// Ruch: wirtualny joystick jak w grach mobilnych + duży przycisk AKCJA (oba naraz: kciuk + kciuk).
// Joystick: gałka idzie za palcem (w granicach podstawy), martwa strefa 20%, kierunek → jeden z 4 kierunków serwera.
// Mapowanie (plansza izometryczna, render.ts: ekran = ((x−y)·tw/2, (x+y)·th/2)): serwerowe 'up' (y−1) to na ekranie gry
// skos w górę-w prawo, 'right' – w dół-w prawo, 'down' – w dół-w lewo, 'left' – w górę-w lewo. Ćwiartka wychylenia
// gałki = kierunek, w którym elf idzie na ekranie gry (decyzja: docs/decisions/tech/2026-12-05-joystick-telefonu.md).
// Trzymanie: `move` od razu po wejściu w kierunek, potem co REPEAT_MS; puszczenie = stop. Grafika: piksele na <canvas>.
import type { DpadScreen } from '../../../shared/screens.ts';
import type { Dir } from '../../../shared/constants.ts';
import { setIconText } from '../../common/icons.ts';
import { $, type NetClient } from '../../common/net.ts';

/** Pierwsze powtórzenie trochę później: krótkie pchnięcie = dokładnie jeden krok (ustawianie się przy stacji). */
const FIRST_REPEAT_MS = 200;
/** Potem równy krok. Serwer: moveCooldownMs 70 (×1,4 w zamieci = 98) – 150 ms nie trafia w „too_fast”. */
const REPEAT_MS = 150;
/** Zmiana kierunku tuż po kroku: czekamy do tylu ms od poprzedniego, żeby serwer nie odrzucił ruchu. */
const MIN_GAP_MS = 110;
/** Martwa strefa (część zasięgu gałki). */
const DEAD = 0.2;
/** Histereza na granicy ćwiartek (stopnie): kciuk drgający na skosie nie przełącza kierunku w kółko. */
const HYST_DEG = 12;
/** Środek ćwiartki każdego kierunku: kąt na ekranie telefonu (0° = w prawo, 90° = w dół). */
const CENTER: Record<Dir, number> = { right: 45, down: 135, left: 225, up: 315 };

/** Kierunek z wychylenia (dx, dy) w jednostkach zasięgu gałki (1 = brzeg); null = martwa strefa. */
export function stickDir(dx: number, dy: number, prev: Dir | null): Dir | null {
  if (Math.hypot(dx, dy) < DEAD) return null;
  const a = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
  const off = (d: Dir): number => { const x = Math.abs(a - CENTER[d]) % 360; return Math.min(x, 360 - x); };
  if (prev && off(prev) <= 45 + HYST_DEG) return prev;
  return a < 90 ? 'right' : a < 180 ? 'down' : a < 270 ? 'left' : 'up';
}

// ------------------------------------------------------------------ piksele
const C_BASE = '#1f150b', C_RING = '#3a2a18', C_EDGE = '#000000', C_ARROW = '#5a4126', C_DOT = '#2a1c0e';

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, c: string): void { ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1); }
/** Koło z pikseli (n×n): wypełnienie, obwódka grubości 1 i opcjonalny pierścień w środku. */
function pixelCircle(ctx: CanvasRenderingContext2D, n: number, fill: string, edge: string, ring?: { r: number; c: string }): void {
  const c = (n - 1) / 2, r = n / 2;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.hypot(x - c, y - c);
    if (d > r - 0.15) continue;
    let col = d > r - 1.15 ? edge : fill;
    if (ring && Math.abs(d - ring.r) < 0.5) col = ring.c;
    dot(ctx, x, y, col);
  }
}

function drawBase(cv: HTMLCanvasElement, n: number, lit: Dir | null, me: string): void {
  cv.width = n; cv.height = n;
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, n, n);
  pixelCircle(ctx, n, C_BASE, C_EDGE, { r: n * 0.5 * DEAD * 1.6 + 2, c: C_DOT });
  // Drugi pierścień przy brzegu (głębia); ćwiartka aktywnego kierunku świeci kolorem gracza (widać ją spod gałki).
  const c = (n - 1) / 2, r = n / 2;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.hypot(x - c, y - c);
    if (d > r - 1.15 || d <= r - 3.15) continue;
    const a = (Math.atan2(y - c, x - c) * 180 / Math.PI + 360) % 360;
    const off = lit ? Math.min(Math.abs(a - CENTER[lit]), 360 - Math.abs(a - CENTER[lit])) : 999;
    dot(ctx, x, y, off <= 40 ? me : C_RING);
  }
  // Strzałki-narożniki na skosach (kierunki elfa na planszy izometrycznej).
  const s = Math.max(3, Math.round(n * 0.13));
  const at = Math.round(n * 0.4);
  for (const d of ['up', 'right', 'down', 'left'] as const) {
    const ang = CENTER[d] * Math.PI / 180;
    const cx = Math.round(c + Math.cos(ang) * at * 0.82), cy = Math.round(c + Math.sin(ang) * at * 0.82);
    const sx = Math.cos(ang) > 0 ? 1 : -1, sy = Math.sin(ang) > 0 ? 1 : -1;
    const col = d === lit ? me : C_ARROW;
    // Trójkąt prostokątny z kątem prostym w stronę ruchu: piksele (i, j) z i ≥ j licząc od czubka.
    for (let i = 0; i < s; i++) for (let j = 0; j < s; j++) {
      if (i + j >= s) continue;
      dot(ctx, cx + sx * (Math.floor(s / 2) - i), cy + sy * (Math.floor(s / 2) - j), col);
    }
  }
}

function drawKnob(cv: HTMLCanvasElement, n: number, me: string): void {
  cv.width = n; cv.height = n;
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, n, n);
  pixelCircle(ctx, n, me, C_EDGE);
  // Blask (lewa-górna ćwiartka) i cień (dół) – dwa odcienie pikseli.
  const c = (n - 1) / 2, r = n / 2 - 1.15;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.hypot(x - c, y - c);
    if (d > r) continue;
    if (d > r - 1.5 && y > c + 1) dot(ctx, x, y, 'rgba(0,0,0,.35)');
    else if (Math.abs(x - c * 0.6) <= n * 0.08 && Math.abs(y - c * 0.6) <= n * 0.08) dot(ctx, x, y, 'rgba(255,255,255,.45)');
  }
}

export function setupDpad(client: NetClient, buzz: (ms: number) => void): { render(s: DpadScreen): void; releaseAll(): void } {
  const zone = $('stickZone');
  const base = $('dpad');
  const baseCv = $<HTMLCanvasElement>('stickBase');
  const knob = $<HTMLCanvasElement>('knob');
  const marks = [...base.querySelectorAll<HTMLElement>('[data-dir]')];

  const view = { px: 4, n: 48, kn: 22, size: 0 };
  let me = '';
  let lit: Dir | null = null;
  const redraw = (): void => {
    const m = getComputedStyle(document.documentElement).getPropertyValue('--me').trim() || '#FFB000';
    me = m;
    drawBase(baseCv, view.n, lit, me);
    drawKnob(knob, view.kn, me);
  };

  /** Rozmiar w pikselach CSS = całkowita wielokrotność „piksela gry” (ostre piksele bez rozmycia). */
  const layout = (): void => {
    const zr = zone.getBoundingClientRect();
    if (zr.width === 0 || zr.height === 0) return;
    const landscape = innerWidth > innerHeight;
    const want = Math.min(zr.width - 8, zr.height - 8, landscape ? 300 : 280);
    const px = Math.max(3, Math.round(want / 46));
    const n = Math.max(30, Math.floor(want / px));
    const kn = Math.round(n * 0.44) | 1;
    if (px === view.px && n === view.n && view.size) return;
    Object.assign(view, { px, n, kn, size: n * px });
    base.style.width = base.style.height = `${n * px}px`;
    knob.style.width = knob.style.height = `${kn * px}px`;
    // Pola dotyku strzałek (do tapnięcia „jeden krok”): na skosach, tam gdzie narysowane strzałki.
    for (const el of marks) {
      const ang = CENTER[el.dataset.dir as Dir] * Math.PI / 180;
      const r = n * px * 0.4 * 0.82, w = Math.round(n * px * 0.2);
      el.style.width = el.style.height = `${w}px`;
      el.style.left = `${n * px / 2 + Math.cos(ang) * r - w / 2}px`;
      el.style.top = `${n * px / 2 + Math.sin(ang) * r - w / 2}px`;
    }
    redraw();
  };
  new ResizeObserver(layout).observe(zone);

  // ---------------------------------------------------------------- ruch
  let dir: Dir | null = null;
  let timer = 0;
  let lastSent = -Infinity;
  const fire = (): void => { if (dir) { client.send({ t: 'move', dir }); lastSent = performance.now(); } };
  const repeat = (ms: number): void => { timer = window.setTimeout(() => { fire(); repeat(REPEAT_MS); }, ms); };
  const setDir = (d: Dir | null): void => {
    if (d === dir) return;
    dir = d;
    clearTimeout(timer);
    lit = d;
    drawBase(baseCv, view.n, lit, me);
    base.classList.toggle('on', d !== null);
    if (!d) return;
    buzz(8);
    const wait = Math.max(0, lastSent + MIN_GAP_MS - performance.now());
    if (wait === 0) { fire(); repeat(FIRST_REPEAT_MS); } else timer = window.setTimeout(() => { fire(); repeat(FIRST_REPEAT_MS); }, wait);
  };

  // ---------------------------------------------------------------- gałka
  let active: number | null = null;
  let cx = 0, cy = 0;
  const shift = { x: 0, y: 0 };
  const knobAt = (x: number, y: number): void => { knob.style.transform = `translate(${x}px, ${y}px)`; };
  const track = (e: PointerEvent): void => {
    const reach = view.size * 0.32;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > reach) { dx *= reach / d; dy *= reach / d; }
    // Gałka skacze po pikselach gry, jak cała reszta.
    knobAt(Math.round(dx / view.px) * view.px, Math.round(dy / view.px) * view.px);
    setDir(stickDir(dx / reach, dy / reach, dir));
  };
  const release = (): void => {
    if (active === null) return;
    try { zone.releasePointerCapture(active); } catch { /* już zwolniony */ }
    active = null;
    setDir(null);
    zone.classList.remove('drag');
    knobAt(0, 0);
    base.style.translate = '0px 0px';
    shift.x = shift.y = 0;
  };

  zone.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (active !== null) return; // drugi palec na joysticku – ignorujemy (AKCJA ma własny przycisk)
    if (!view.size) layout();
    active = e.pointerId;
    try { zone.setPointerCapture(e.pointerId); } catch { /* starsze przeglądarki */ }
    zone.classList.add('drag');
    const br = base.getBoundingClientRect();
    cx = br.left + br.width / 2 - shift.x; cy = br.top + br.height / 2 - shift.y;
    // Dotyk poza podstawą: podstawa przeskakuje pod palec (jak w grach mobilnych), w granicach pola joysticka.
    if (Math.hypot(e.clientX - cx, e.clientY - cy) > view.size / 2) {
      const zr = zone.getBoundingClientRect(), h = view.size / 2;
      const nx = Math.min(Math.max(e.clientX, zr.left + h), zr.right - h);
      const ny = Math.min(Math.max(e.clientY, zr.top + h), zr.bottom - h);
      shift.x = Math.round(nx - cx); shift.y = Math.round(ny - cy);
      base.style.translate = `${shift.x}px ${shift.y}px`;
    }
    cx += shift.x; cy += shift.y;
    track(e);
  });
  zone.addEventListener('pointermove', (e) => { if (e.pointerId === active) track(e); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) zone.addEventListener(ev, (e) => { if (e.pointerId === active) release(); });

  // ---------------------------------------------------------------- AKCJA
  const act = $('act');
  const up = (): void => act.classList.remove('down-pressed');
  act.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { act.setPointerCapture(e.pointerId); } catch { /* starsze przeglądarki */ }
    act.classList.add('down-pressed');
    client.send({ t: 'action' });
    buzz(12);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) act.addEventListener(ev, up);

  const releaseAll = (): void => { release(); up(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
  window.addEventListener('blur', releaseAll);

  return {
    render(s) {
      setIconText(act, s.label ?? 'AKCJA');
      act.classList.toggle('off', !s.actionEnabled);
      act.classList.toggle('is-off', !s.actionEnabled); // wygląd z pixel.css
      setIconText($('hint'), s.hint);
      layout();
      if (getComputedStyle(document.documentElement).getPropertyValue('--me').trim() !== me) redraw();
    },
    releaseAll,
  };
}
