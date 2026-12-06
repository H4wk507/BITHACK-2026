// Ruch: wirtualny joystick jak w grach mobilnych + duży przycisk AKCJA (oba naraz: kciuk + kciuk).
// Joystick: gałka idzie za palcem (w granicach podstawy; w pionie podstawa stoi w miejscu), martwa strefa 20%, wychylenie → jeden z 8 sektorów (stick.ts).
// Skosy telefonu = kierunki serwera (plansza izometryczna: 'up' to na TV skos w górę-w prawo itd.), osie telefonu
// (prosto w górę/prawo/dół/lewo) = dwa sąsiednie kierunki serwera na zmianę – elf idzie na TV prosto w tę stronę.
// Decyzja: docs/decisions/tech/2026-12-06-joystick-8-kierunkow.md.
// Trzymanie: `move` od razu po wejściu w sektor, potem co REPEAT_MS; puszczenie = stop. Grafika: piksele na <canvas>.
import type { DpadScreen } from '../../../shared/screens.ts';
import { DIR_NAMES, type Dir } from '../../../shared/constants.ts';
import { setIconText } from '../../common/icons.ts';
import { $, type NetClient } from '../../common/net.ts';
import { DEAD, DIR_SECTOR, SECTOR_DIRS, firstStep, sectorAngle, stickSector } from './stick.ts';

/** Pierwsze powtórzenie trochę później: krótkie pchnięcie = dokładnie jeden krok (ustawianie się przy stacji). */
const FIRST_REPEAT_MS = 200;
/**
 * Potem równy krok – także przy krokach na zmianę (oś ekranu): każdy krok to osobny `move`, więc odstęp musi być
 * większy od odnowienia serwera: moveCooldownMs 70 (×1,4 w zamieci = 98) – 150 ms nie trafia w „too_fast”
 * nawet z drganiem sieci, a odrzucony krok zepsułby naprzemienność (elf zjechałby ze skosu).
 */
const REPEAT_MS = 150;
/** Zmiana kierunku tuż po kroku: czekamy do tylu ms od poprzedniego, żeby serwer nie odrzucił ruchu. */
const MIN_GAP_MS = 110;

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

function drawBase(cv: HTMLCanvasElement, n: number, lit: number | null, me: string): void {
  cv.width = n; cv.height = n;
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, n, n);
  pixelCircle(ctx, n, C_BASE, C_EDGE, { r: n * 0.5 * DEAD * 1.6 + 2, c: C_DOT });
  // Drugi pierścień przy brzegu (głębia); sektor aktywnego kierunku świeci kolorem gracza (widać go spod gałki).
  const c = (n - 1) / 2, r = n / 2;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.hypot(x - c, y - c);
    if (d > r - 1.15 || d <= r - 3.15) continue;
    const a = (Math.atan2(y - c, x - c) * 180 / Math.PI + 360) % 360;
    const off = lit === null ? 999 : Math.min(Math.abs(a - sectorAngle(lit)), 360 - Math.abs(a - sectorAngle(lit)));
    dot(ctx, x, y, off <= 22 ? me : C_RING);
  }
  // Duże strzałki-narożniki na skosach (kierunki serwera = skosy planszy izometrycznej).
  const s = Math.max(3, Math.round(n * 0.13));
  const at = Math.round(n * 0.4);
  for (const d of ['up', 'right', 'down', 'left'] as const) {
    const i = DIR_SECTOR[d];
    const ang = sectorAngle(i) * Math.PI / 180;
    const cx = Math.round(c + Math.cos(ang) * at * 0.82), cy = Math.round(c + Math.sin(ang) * at * 0.82);
    const sx = Math.cos(ang) > 0 ? 1 : -1, sy = Math.sin(ang) > 0 ? 1 : -1;
    const col = i === lit ? me : C_ARROW;
    // Trójkąt prostokątny z kątem prostym w stronę ruchu: piksele (i, j) z i ≥ j licząc od czubka.
    for (let a = 0; a < s; a++) for (let b = 0; b < s; b++) {
      if (a + b >= s) continue;
      dot(ctx, cx + sx * (Math.floor(s / 2) - a), cy + sy * (Math.floor(s / 2) - b), col);
    }
  }
  // Mniejsze strzałki na osiach (prosto w górę/prawo/dół/lewo: dwa kierunki serwera na zmianę).
  const h = Math.max(2, Math.round(s * 0.6));
  for (let i = 0; i < 8; i += 2) {
    const ang = sectorAngle(i) * Math.PI / 180;
    const ux = Math.round(Math.cos(ang)), uy = Math.round(Math.sin(ang));
    const tx = Math.round(c + ux * at * 0.95), ty = Math.round(c + uy * at * 0.95);
    const col = i === lit ? me : C_ARROW;
    for (let t = 0; t < h; t++) for (let w = -t; w <= t; w++) dot(ctx, tx - ux * t + uy * w, ty - uy * t + ux * w, col);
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
  let lit: number | null = null;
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
      const d = DIR_NAMES.find((x) => x === el.dataset.dir);
      if (!d) continue;
      const ang = sectorAngle(DIR_SECTOR[d]) * Math.PI / 180;
      const r = n * px * 0.4 * 0.82, w = Math.round(n * px * 0.2);
      el.style.width = el.style.height = `${w}px`;
      el.style.left = `${n * px / 2 + Math.cos(ang) * r - w / 2}px`;
      el.style.top = `${n * px / 2 + Math.sin(ang) * r - w / 2}px`;
    }
    redraw();
  };
  new ResizeObserver(layout).observe(zone);

  // ---------------------------------------------------------------- ruch
  /** Sektor gałki (0…7, stick.ts) i jego kierunki serwera; przy dwóch – kolejny krok to `dirs[step % 2]`. */
  let sector: number | null = null;
  let dirs: readonly Dir[] = [];
  let step = 0;
  let lastDir: Dir | null = null;
  let timer = 0;
  let lastSent = -Infinity;
  // Krok zablokowany (serwer odpowie `bump`) nie zatrzymuje naprzemienności: następny idzie w drugą stronę.
  const fire = (): void => {
    const d = dirs[step % dirs.length];
    if (!d) return;
    step++;
    client.send({ t: 'move', dir: d });
    lastDir = d;
    lastSent = performance.now();
  };
  const repeat = (ms: number): void => { timer = window.setTimeout(() => { fire(); repeat(REPEAT_MS); }, ms); };
  const setSector = (s: number | null): void => {
    if (s === sector) return;
    sector = s;
    dirs = s === null ? [] : SECTOR_DIRS[s] ?? [];
    step = firstStep(dirs, lastDir);
    clearTimeout(timer);
    lit = s;
    drawBase(baseCv, view.n, lit, me);
    base.classList.toggle('on', s !== null);
    base.dataset.sector = s === null ? '' : String(s);
    if (s === null) return;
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
    setSector(stickSector(dx / reach, dy / reach, sector));
  };
  const release = (): void => {
    if (active === null) return;
    try { zone.releasePointerCapture(active); } catch { /* już zwolniony */ }
    active = null;
    setSector(null);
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
    // Dotyk poza podstawą – tylko w poziomie: podstawa przeskakuje pod palec (jak w grach mobilnych), w granicach pola.
    // W pionie podstawa stoi w miejscu, a dotyk gdziekolwiek w polu to od razu wychylenie gałki w stronę palca
    // (decyzja: docs/decisions/tech/2026-12-06-joystick-staly-w-pionie.md).
    if (innerWidth > innerHeight && Math.hypot(e.clientX - cx, e.clientY - cy) > view.size / 2) {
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
