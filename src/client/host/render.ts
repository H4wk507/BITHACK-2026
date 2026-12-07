// Renderer planszy na TV: izometria, pixel art w całkowitej skali.
// Wszystko z danych serwera: mapa (world), gracze, nakładki obiektów, zablokowane pola, efekt pogody.
import { COLORS, DIRS, type ColorId } from '../../shared/constants.ts';
import { BLOCKING_GROUND, type MapData, type MapObject } from '../../shared/map.ts';
import type { HostState, PlayerView } from '../../shared/protocol.ts';
import type { ObjectOverlay } from '../../shared/screens.ts';
import { splitIcons, type IconPart } from '../../shared/icons.ts';
import type { Assets, Sprite } from './assets.ts';
import { createWeatherFx } from './weatherfx.ts';
import { frameAt, phaseOf } from './frames.ts';
import { boardMotion } from './motion.ts';

const TILE_W = 32;
const HEADROOM = 70;     // miejsce nad planszą (piksele natywne) na wysokie budynki i nicki
const HUD_CSS_PX = 96;   // wysokość paska HUD (piksele CSS)
// Kilof nad kopiącym elfem: dwie stałe pozy (uniesiony / uderzenie) przełączane co BADGE_STEP_MS, obrót wokół chwytu.
// Bez podskoków, poświaty i przesuwania – sprite stoi w miejscu nad głową, zmienia się tylko poza.
const BADGE_STEP_MS = 400;
const BADGE_UP_RAD = -0.3;   // ≈ -17°: kilof uniesiony
const BADGE_HIT_RAD = 0.12;  // ≈ +7°: grot w dół, uderzenie
// Odłamki skały przy każdym uderzeniu kilofa: 3–6 pikseli lecących łukiem, znikają przed kolejną pozą „uniesiony”.
// Bez stanu: położenie = funkcja czasu od początku uderzenia i ziarna (docs/decisions/tech/2026-12-06-odlamki-kopania.md).
const CHIP_GRAVITY = 300;    // pikseli sprite'a / s²
const CHIP_COLORS = ['#9BADB7', '#808E96', '#9BADB7', '#5FCDE4', '#CBDBFC'] as const; // jasna skała i kryształ z kopalni (ciemny kontur – widać na śniegu i na nocnym tle)
// Prawy szpic grotu w pozie „uderzenie”, względem chwytu trzonka (piksel (14; 7) ikony obrócony o BADGE_HIT_RAD).
const TIP_X = 9 * Math.cos(BADGE_HIT_RAD) + 6 * Math.sin(BADGE_HIT_RAD);
const TIP_Y = 9 * Math.sin(BADGE_HIT_RAD) - 6 * Math.cos(BADGE_HIT_RAD);
/** Mieszanie liczb całkowitych (deterministyczne „losowanie” odłamków). */
function mix(a: number, b: number): number {
  let h = Math.imul(a ^ Math.imul(b, 0x9e3779b1), 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
// Płynny ruch elfa (#184): serwer przesuwa o całe pola, TV rysuje przejście między nimi ze stałą prędkością.
// Krok = powtórzenie joysticka na telefonie (150 ms, dpad.ts): przytrzymany joystick daje ciągły chód bez przystanków.
const STEP_MS = 150;
const SLIDE_TILE_MS = 85;   // poślizg (ślizgawica): szybciej niż chód, bez kołysania
const MAX_SLIDE = 3;        // krok + 2 pola poślizgu (balance.slideTiles) – dłuższy skok = teleport, bez animacji
const WALK_GRACE_MS = 70;   // kolejny krok w tym czasie po dojściu = chód trwa dalej (bez zerowania kołysania)
// Ruch ciągły (docs/decisions/tech/2026-12-06-swobodny-ruch.md): serwer przysyła pozycję fx/fy 20×/s. TV trzyma kilka
// ostatnich stanów z wygładzonym czasem (równe odstępy ≈ odstęp stanów, bez drgań sieci) i rysuje pozycję sprzed
// PLAYOUT_IVL odstępów, liniowo między stanami: stała prędkość, bez dociągania skokiem i bez wyjeżdżania poza stan z serwera
// (przy ścianie elf staje dokładnie tam, gdzie serwer). Przeskok czasu (pauza karty) = płynna korekta, a nie skok.
const PLAYOUT_IVL = 1.5;
const Q = 6;                 // stany w buforze na elfa
const TELEPORT_TILES = 2;    // dalszy skok między stanami = od razu na miejscu
const CORR_TAU_MS = 80;      // stała czasowa wygaszania korekty rysowanej pozycji
const GROUND_SPRITE: Record<string, string> = { '=': 'ground.road', '_': 'ground.ice', '~': 'ground.przerebel', '#': 'ground.rock' };
const GROUND_FALLBACK: Record<string, string> = { '.': '#E8F0F7', '=': '#B7A894', '_': '#A9D3F0', '~': '#3E7DB8', '#': '#6B6F78' };

interface Layout { k: number; tw: number; th: number; at(x: number, y: number): [number, number]; key: string }
/**
 * Rysowana pozycja elfa: odcinek od (fx, fy) do pola z serwera (tx, ty) w czasie dur od t0 (stała prędkość).
 * slide = poślizg (sunie bez kroków).
 */
interface Anim {
  rx: number; ry: number; fx: number; fy: number; tx: number; ty: number; t0: number; dur: number;
  slide: boolean;
  /** Bufor stanów z serwera (fx/fy) z wygładzonym czasem; qn = ile; ex, ey = korekta wygaszana do zera. */
  qx: Float64Array; qy: Float64Array; qt: Float64Array; qn: number; ex: number; ey: number;
  /** stride = przebyte pola (faza kołysania: pół okresu na pole), movingUntil = do kiedy chód (po ostatnim ruchu + łaska). */
  stride: number; movingUntil: number;
  actSrc: number; bumpSrc: number; actAt: number; bumpAt: number;
}
/** ex, ey = wejście do kopalni obok elfa (piksele urządzenia), NaN = elf nie stoi przy kopalni. */
interface Badge { badge: string; cx: number; bottom: number; alpha: number; ex: number; ey: number }
/** Prostokąt napisu / paska / plakietki na canvasie (piksele urządzenia). Ostatnia klatka: window.__normaLabels (testy e2e). */
export interface LabelRect { kind: 'pasek' | 'budynek' | 'wlasciciel' | 'nick' | 'plakietka'; text: string; x: number; y: number; w: number; h: number }
/** Napis odłożony na koniec klatki: rysowany nad wszystkimi sprite'ami, przesuwany, gdy nachodzi na inny. */
interface Label {
  kind: LabelRect['kind']; str: string; x: number; y: number; size: number; color?: string;
  dirs: readonly (readonly [number, number])[];     // kolejne przesunięcia [x w szerokościach, y w wysokościach napisu]
  under?: string;                                   // kolor kreski pod nickiem gracza
  badge?: { badge: string; alpha: number; ex: number; ey: number }; // plakietka nad tym nickiem (np. [[kilof]] = gra w minigierkę)
  alpha: number;
}
/** Przesunięcia do wypróbowania, od najbliższego: w pionie (dy) i na boki (dx), na boki „drożej” niż w pionie. */
function offsets(dys: number[], dxs: number[]): [number, number][] {
  const out: [number, number][] = [];
  for (const dx of dxs) for (const dy of dys) out.push([dx, dy]);
  return out.sort((a, b) => Math.abs(a[0]) * 2.5 + Math.abs(a[1]) - (Math.abs(b[0]) * 2.5 + Math.abs(b[1])));
}
const BUILDING_DIRS = offsets([0, 1, -1, 2, -2, 3, -3], [0, -0.6, 0.6]);
/** Font napisów na planszy: pikselowy z /assets/ui/pixel.css (zmienna --px-font), gdy jest – jak reszta ekranu. */
function labelFont(): string {
  const px = getComputedStyle(document.documentElement).getPropertyValue('--px-font').trim();
  return px || 'ui-monospace, Menlo, monospace';
}
const NICK_DIRS = offsets([0, -1, -2, -3, -4, -5, -6, -7, -8, -9, -10, -11, -12], [0, -0.6, 0.6, -1.2, 1.2]);

/**
 * Kupka przy pakowalni: miejsca paczek w kolejności dokładania = kolejności rysowania (z tyłu do przodu, potem 2. warstwa),
 * więc bliższa paczka zawsze zachodzi na dalszą. [x w połówkach szerokości paczki, y w połówkach wysokości rombu, warstwa].
 * Dół: romb 2×2 (tył, lewo, prawo, przód), góra: dwie paczki na stykach dolnych.
 */
const PILE_SLOTS: readonly (readonly [number, number, number])[] = [[0, -1, 0], [-1, 0, 0], [1, 0, 0], [0, 1, 0], [-0.5, -0.5, 1], [0.5, 0.5, 1]];

/**
 * Widok planszy poza grą (strona /podglad): stała skala zamiast dopasowania do ekranu, własne tło (null = przezroczyste),
 * siatka pól, odstęp od góry (TV: pasek HUD).
 */
export interface RenderView { scale: number | null; bg: string | null; grid: boolean; topCssPx: number }

export interface Renderer {
  setWorld(map: MapData): void;
  setDebug(on: boolean): void;
  /** Podmiana grafik (np. po zapisaniu PNG w LibreSprite – /podglad). */
  setAssets(a: Assets): void;
  setView(v: Partial<RenderView>): void;
  /** Elfy wyróżnione ramką (np. świeżo dołączone w poczekalni). */
  setHighlight(ids: ReadonlySet<string>): void;
  draw(now: number, state: HostState | null): void;
}

/** Pasek nad budynkiem (piksele urządzenia). u = piksel planszy, fillW = szerokość wypełnienia, pulse = krycie poświaty. */
interface ObjBar { x: number; y: number; w: number; h: number; u: number; frac: number; fillW: number; fill: string; flame: boolean; pulse: number }
interface BarTone { hi: string; lo: string }
const BAR_LINE = '#140D06'; // obrys – jak --ink w pixel.css
const BAR_TRACK = '#2a1c0e';
// Płomyk 5×7 pikseli planszy: O = płomień (kolor paska), C = rdzeń (jaśniejszy); obrys = pola wokół (8-sąsiedztwo).
const FLAME = ['..O..', '.OO..', '.OOO.', 'OOCOO', 'OCCCO', 'OCCCO', '.OOO.'];
const flameCells = (want: (ch: string) => boolean): [number, number][] => {
  const out: [number, number][] = [];
  for (let y = -1; y <= FLAME.length; y++) for (let x = -1; x <= 5; x++) if (want(FLAME[y]?.[x] ?? '.')) out.push([x, y]);
  return out;
};
const isFlame = (x: number, y: number): boolean => (FLAME[y]?.[x] ?? '.') !== '.';
const FLAME_OUTER = flameCells((c) => c === 'O');
const FLAME_CORE = flameCells((c) => c === 'C');
const FLAME_LINE: [number, number][] = [];
for (let y = -1; y <= FLAME.length; y++) for (let x = -1; x <= 5; x++) {
  if (!isFlame(x, y) && [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => isFlame(x + dx, y + dy)))) FLAME_LINE.push([x, y]);
}

/** Mieszanka dwóch kolorów #rrggbb (a → b o t). Kolor spoza formatu = bez zmian. */
function mixHex(a: string, b: string, t: number): string {
  const pa = /^#([0-9a-f]{6})$/i.exec(a), pb = /^#([0-9a-f]{6})$/i.exec(b);
  if (!pa?.[1] || !pb?.[1]) return a;
  const na = parseInt(pa[1], 16), nb = parseInt(pb[1], 16);
  const ch = (sh: number): number => Math.round(((na >> sh) & 255) * (1 - t) + ((nb >> sh) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}

/** Kolor dachu daczy, której nikt nie zajął (stonowany szary z palety). */
const UNOWNED_TINT = '#6B6F78';

export function createRenderer(canvas: HTMLCanvasElement, initialAssets: Assets, log: (level: 'warn' | 'error', msg: string) => void): Renderer {
  const ctx = canvas.getContext('2d')!;
  let assets = initialAssets;
  const view: RenderView = { scale: null, bg: '#121C30', grid: false, topCssPx: HUD_CSS_PX };
  let frameNow = 0; // czas bieżącej klatki rysowania (animacje sprite'ów)
  const frames: Record<string, number> = {}; // ostatnio narysowana klatka każdego animowanego sprite'a (testy e2e, /podglad)
  // prefers-reduced-motion: animacje sprite'ów (ozdoba) stoją na pierwszej klatce – jak cząstki pogody w weatherfx.ts.
  // Plakietka kopiącego elfa animuje się dalej: to sygnał w grze, nie ozdoba.
  const reduced = boardMotion; // system „ogranicz ruch” albo USTAWIENIA → animacje planszy wyłączone
  const ground = document.createElement('canvas');
  const gctx = ground.getContext('2d')!;
  const anim = new Map<string, Anim>();
  const missing = new Set<string>();
  const chips = { n: 0, t: 0, x0: 0, y0: 0, x1: 0, y1: 0 }; // odłamki z ostatniej klatki i jej czas (testy e2e)
  const badges: Badge[] = []; // plakietki nad głowami z bieżącej klatki – rysowane na końcu, nad obiektami
  const labels: Label[] = []; // napisy z bieżącej klatki – rozkładane bez nakładania i rysowane po sprite'ach
  const placed: LabelRect[] = [];
  // Paski nad budynkami z bieżącej klatki: pula obiektów (bez alokacji na klatkę), nBars = ile użytych.
  const objBars: ObjBar[] = [];
  let nBars = 0;
  const roofs = new Map<CanvasImageSource, number>(); // obraz sprite'a → wiersz dachu (bez dymu, flag, kominów), liczone raz
  const barTones = new Map<string, BarTone>(); // kolor z serwera → odcienie paska (jasny wierzch, ciemny spód), liczone raz
  const weather = createWeatherFx();
  // Testy e2e: rysowana pozycja elfów (pola mapy, ułamkowe w trakcie kroku) – liczona tylko na żądanie testu.
  Object.assign(window, {
    __normaLabels: placed,
    __normaFrames: frames,
    __normaChips: chips,
    __normaBars: () => objBars.slice(0, nBars).map((b) => ({ ...b })),
    __normaElves: () => [...anim].map(([id, a]) => ({ id, x: a.rx, y: a.ry, tx: a.tx, ty: a.ty, walking: !a.slide && performance.now() < a.movingUntil })),
  });
  let map: MapData | null = null;
  let blocked = new Set<string>();
  let groundKey = '';
  let worldKey = '';
  let L: Layout | null = null;
  let highlight: ReadonlySet<string> = new Set();
  let dpr = 1;
  let debug = false;
  let last = performance.now();
  // Wygładzony zegar stanów: snapIvl = średni odstęp, snapTs = czas bieżącego stanu (równe kroki, lekko ściągane do przyjścia).
  let lastState: HostState | null = null;
  let snapAt = -1e9, snapTs = -1e9, snapIvl = 50;
  const font = labelFont();

  function resize(): void {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = ground.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = ground.height = Math.max(1, Math.round(r.height * dpr));
    weather.resize(canvas.width, canvas.height, dpr);
    groundKey = '';
  }

  function layout(m: MapData): Layout {
    const cw = canvas.width, top = view.topCssPx * dpr, ch = canvas.height - top;
    const k = view.scale !== null ? Math.max(1, Math.round(view.scale * dpr)) : Math.max(1, Math.floor(Math.min((cw * 0.96) / (((m.w + m.h) * TILE_W) / 2), (ch * 0.96) / (((m.w + m.h) * TILE_W) / 4 + HEADROOM))));
    const tw = TILE_W * k, th = tw / 2;
    const ox = Math.round(cw / 2 - ((m.w - m.h) * tw) / 4);
    const oy = Math.round(top + (ch - ((m.w + m.h) * th) / 2 - HEADROOM * k) / 2 + HEADROOM * k + th / 2);
    return { k, tw, th, at: (x, y) => [ox + ((x - y) * tw) / 2, oy + ((x + y) * th) / 2], key: `${cw}|${canvas.height}|${k}|${top}` };
  }

  const sprite = (name: string, tint?: string): Sprite | null => {
    const s = tint && assets.def(name)?.tint ? assets.tinted(name, tint) : assets.get(name);
    if (!s && !missing.has(name)) { missing.add(name); log('warn', `renderer: brak sprite'a ${name} (dopisz w public/assets/manifest.json)`); }
    return s;
  };

  function diamond(c: CanvasRenderingContext2D, cx: number, cy: number, fill: string): void {
    if (!L) return;
    c.fillStyle = fill;
    c.beginPath(); c.moveTo(cx, cy - L.th / 2); c.lineTo(cx + L.tw / 2, cy); c.lineTo(cx, cy + L.th / 2); c.lineTo(cx - L.tw / 2, cy); c.closePath(); c.fill();
  }

  /** Klatka animacji sprite'a teraz; phase 0..1 (np. phaseOf(id obiektu)) przesuwa ją, żeby takie same budynki nie mrugały razem. */
  function frameOf(s: Sprite, phase: number): number {
    if (s.frames <= 1 || reduced.matches) return 0;
    const f = frameAt(frameNow, s.frames, s.fps, phase * s.frames);
    frames[s.file] = f;
    return f;
  }

  function blit(c: CanvasRenderingContext2D, s: Sprite | null, x: number, y: number, fallback = '#ff00ff', phase = 0): void {
    if (!L) return;
    if (!s) { c.fillStyle = fallback; c.fillRect(x - 8 * L.k, y - 16 * L.k, 16 * L.k, 16 * L.k); return; }
    c.drawImage(s.img, frameOf(s, phase) * s.w, 0, s.w, s.h, Math.round(x - s.anchor[0] * L.k), Math.round(y - s.anchor[1] * L.k), s.w * L.k, s.h * L.k);
  }

  /** Napis z tokenami `[[id]]` → kawałki tekstu i ikon; zwykły napis (bez „[[”) bez regexa – pętla rysowania jest gorąca. */
  const parts = (str: string): IconPart[] => (str.includes('[[') ? splitIcons(str) : [str]);
  /** Bok ikony w napisie o foncie fs: całkowita wielokrotność 16 px (pixel art bez rozmycia), co najmniej 16. */
  const iconPx = (fs: number): number => Math.max(16, Math.floor((fs * 1.15) / 16) * 16);
  const GAP = 4;
  /** Szerokość napisu z ikonami (ctx.font już ustawiony). */
  function measure(ps: IconPart[], fs: number): number {
    let w = 0;
    ps.forEach((p, i) => { w += typeof p === 'string' ? ctx.measureText(p).width : iconPx(fs) + (i > 0 ? GAP : 0) + (i < ps.length - 1 ? GAP : 0); });
    return w;
  }
  /** Ikona `icon.<id>` z manifestu wpisana w kwadrat `px` (zastępnik: pusty kwadrat w kolorze tekstu). */
  function drawIcon(id: string, x: number, y: number, px: number): void {
    const s = sprite(`icon.${id}`);
    if (s) ctx.drawImage(s.img, frameOf(s, 0) * s.w, 0, s.w, s.h, Math.round(x), Math.round(y), px, px);
    else ctx.fillRect(Math.round(x), Math.round(y), px, px);
  }

  function text(str: string, x: number, y: number, o: { size?: number; color?: string; bg?: string | null } = {}): void {
    if (!L) return;
    const fs = Math.max(11, Math.round((o.size ?? 7) * Math.max(L.k, 1.6)));
    ctx.font = `bold ${fs}px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const ps = parts(str);
    const w = measure(ps, fs);
    // Pikselowa tabliczka: czarny obrys 2 px w środku prostokąta z labelBox (rozkład bez nakładania liczy ten sam prostokąt).
    if (o.bg !== null) {
      const bx = Math.round(x - w / 2 - 5), by = Math.round(y - fs), bw = Math.round(w + 10), bh = fs + 6;
      ctx.fillStyle = '#000'; ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = o.bg ?? '#140D06'; ctx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
    }
    ctx.fillStyle = o.color ?? '#F3E6C8';
    if (ps.length === 1 && typeof ps[0] === 'string') { ctx.fillText(ps[0], x, y); return; }
    // Z ikonami: od lewej, kawałek po kawałku; ikona wyśrodkowana w pionie względem wysokości fontu.
    ctx.textAlign = 'left';
    const ip = iconPx(fs);
    let cx = x - w / 2;
    ps.forEach((p, i) => {
      if (typeof p === 'string') { ctx.fillText(p, cx, y); cx += ctx.measureText(p).width; return; }
      if (i > 0) cx += GAP;
      drawIcon(p.icon, cx, y - fs * 0.4 - ip / 2, ip);
      cx += ip + (i < ps.length - 1 ? GAP : 0);
    });
    ctx.textAlign = 'center';
  }

  /** Rozmiar fontu i prostokąt tła napisu `text()` z linią bazową w (x, y). */
  function labelBox(str: string, x: number, y: number, size: number): { fs: number; x: number; y: number; w: number; h: number } {
    const fs = Math.max(11, Math.round(size * Math.max(L?.k ?? 1, 1.6)));
    ctx.font = `bold ${fs}px ${font}`;
    const w = measure(parts(str), fs);
    return { fs, x: x - w / 2 - 5, y: y - fs, w: w + 10, h: fs + 6 };
  }
  const hits = (a: { x: number; y: number; w: number; h: number }): boolean =>
    placed.some((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h);

  /** Skala ikony na plakietce: 16×16 w całkowitej skali, min. ×2 (≥ 32 px – widać z 3 m). */
  function badgeUnit(k: number): number { return Math.max(2, Math.floor(k)); }

  /** Id ikony z plakietki ([[kilof]] → 'kilof'), zapamiętane – bez dzielenia napisu w każdej klatce. */
  const badgeIcons = new Map<string, string | null>();
  function badgeIcon(badge: string): string | null {
    let id = badgeIcons.get(badge);
    if (id === undefined) {
      const ico = parts(badge).find((p) => typeof p !== 'string');
      id = ico && typeof ico !== 'string' ? ico.icon : null;
      badgeIcons.set(badge, id);
    }
    return id;
  }

  /** Plakietka nad głową: prostokąt, w którym mieści się kilof w obu pozach (20×17 pikseli ikony). */
  function badgeBox(cx: number, bottom: number): { fs: number; x: number; y: number; w: number; h: number } {
    const u = badgeUnit(L?.k ?? 1);
    return { fs: 16 * u, x: cx - 10 * u, y: bottom - 17 * u, w: 20 * u, h: 17 * u };
  }

  /**
   * Rozkład napisów bez nakładania: najpierw paski nad budynkami (stoją w miejscu), potem podpisy budynków i właścicieli,
   * na końcu nicki elfów z plakietkami. Każdy napis próbuje kolejnych przesunięć w pionie, aż trafi na wolne miejsce
   * (gdy żadne nie jest wolne – zostaje na swoim). Kilkadziesiąt prostokątów na klatkę – tanie.
   */
  function drawLabels(): void {
    placed.length = 0;
    for (let i = 0; i < nBars; i++) {
      const b = objBars[i]!;
      drawObjBar(b);
      const o = b.u; // obrys + cień (u w prawo i w dół)
      placed.push({ kind: 'pasek', text: '', x: b.x - o - (b.flame ? 8 * b.u : 0), y: b.y - o - (b.flame ? 3 * b.u : 0), w: b.w + 2 * o + b.u + (b.flame ? 8 * b.u : 0), h: b.h + 2 * o + b.u + (b.flame ? 3 * b.u : 0) });
    }
    const order: LabelRect['kind'][] = ['budynek', 'wlasciciel', 'nick'];
    for (const kind of order) for (const l of labels) {
      if (l.kind !== kind) continue;
      const base = labelBox(l.str, l.x, l.y, l.size);
      const step = base.h + 2;
      // Z plakietką: szerokość grupy = szersze z dwóch (nick albo kółko), żeby przesunięcie na bok ominęło sąsiada.
      const wide = Math.max(base.w, l.badge ? badgeBox(0, 0).w : 0);
      let dx = 0, dy = 0;
      for (const [ox, oy] of l.dirs) {
        const r = { x: base.x + ox * wide, y: base.y + oy * step, w: base.w, h: base.h };
        const bb = l.badge ? badgeBox(l.x + ox * wide, r.y - 4) : null;
        if (!hits(r) && !(bb && hits(bb))) { dx = ox * wide; dy = oy * step; break; }
      }
      const x = l.x + dx, y = l.y + dy;
      placed.push({ kind: l.kind, text: l.str, x: base.x + dx, y: base.y + dy, w: base.w, h: base.h });
      ctx.globalAlpha = l.alpha;
      text(l.str, x, y, { size: l.size, ...(l.color ? { color: l.color } : {}) });
      if (l.under && L) { ctx.fillStyle = l.under; ctx.fillRect(x - 12 * L.k, y + 3, 24 * L.k, 2); }
      ctx.globalAlpha = 1;
      if (l.badge) {
        const bottom = base.y + dy - 4;
        const bb = badgeBox(x, bottom);
        placed.push({ kind: 'plakietka', text: l.badge.badge, x: bb.x, y: bb.y, w: bb.w, h: bb.h });
        badges.push({ badge: l.badge.badge, cx: x, bottom, alpha: l.badge.alpha, ex: l.badge.ex, ey: l.badge.ey });
      }
    }
  }

  function bar(x: number, y: number, w: number, h: number, frac: number, fill: string): void {
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(x, y, w + 4, h + 4); // twardy cień jak na paskach nad budynkami
    ctx.fillStyle = '#140D06'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = '#2a1c0e'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fill; ctx.fillRect(x, y, Math.round(w * Math.max(0, Math.min(1, frac))), h);
  }

  /**
   * Górna krawędź bryły budynku w pikselach sprite'a (klatka 0): pierwszy wiersz, w którym nieprzezroczyste piksele
   * zajmują ≥ 40% szerokości klatki. Wąskie ozdoby nad dachem (dym, komin, flaga) się nie liczą – pasek stoi nad dachem.
   */
  function roofRow(s: Sprite): number {
    const hit = roofs.get(s.img);
    if (hit !== undefined) return hit;
    let row = 0;
    try {
      const c = document.createElement('canvas');
      c.width = s.w; c.height = s.h;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(s.img, 0, 0, s.w, s.h, 0, 0, s.w, s.h);
      const d = g.getImageData(0, 0, s.w, s.h).data;
      outer: for (let y = 0; y < s.h; y++) {
        let n = 0;
        for (let x = 0; x < s.w; x++) if (d[(y * s.w + x) * 4 + 3]! > 128 && ++n >= s.w * 0.4) { row = y; break outer; }
      }
    } catch { row = 0; } // obraz bez dostępu do pikseli: góra sprite'a
    roofs.set(s.img, row);
    return row;
  }

  function tone(fill: string): BarTone {
    let t = barTones.get(fill);
    if (!t) { t = { hi: mixHex(fill, '#ffffff', 0.45), lo: mixHex(fill, '#000000', 0.35) }; barTones.set(fill, t); }
    return t;
  }

  /**
   * Pasek nad budynkiem w stylu pikselowym (jak ramki HUD-u): twardy cień w prawo-dół, ciemny obrys, wklęsły tor,
   * wypełnienie z pasami (jasny wierzch, ciemny spód), kreski co 25% i – dla ciepła – płomyk z lewej.
   * Wszystko w pikselach planszy (u), wyrównane do całych pikseli urządzenia. Niskie ciepło (≤ 25%) pulsuje
   * poświatą wokół obrysu; przy prefers-reduced-motion poświata stoi (stała, bez pulsu).
   */
  function drawObjBar(b: ObjBar): void {
    const { x, y, w, h, u } = b;
    const t = tone(b.fill);
    if (b.pulse > 0) {
      ctx.globalAlpha = b.pulse;
      ctx.fillStyle = b.fill; ctx.fillRect(x - 2 * u, y - 2 * u, w + 4 * u, h + 4 * u);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(x, y, w + 2 * u, h + 2 * u); // cień: obrys przesunięty o u w prawo i w dół
    ctx.fillStyle = BAR_LINE; ctx.fillRect(x - u, y - u, w + 2 * u, h + 2 * u);
    ctx.fillStyle = BAR_TRACK; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = BAR_LINE; ctx.fillRect(x, y, w, u); // wklęsły tor: ciemny wierzch
    if (b.fillW > 0) {
      ctx.fillStyle = b.fill; ctx.fillRect(x, y, b.fillW, h);
      ctx.fillStyle = t.hi; ctx.fillRect(x, y, b.fillW, u);
      ctx.fillStyle = t.lo; ctx.fillRect(x, y + h - u, b.fillW, u);
      if (b.fillW > u) { ctx.fillStyle = t.hi; ctx.fillRect(x + b.fillW - u, y + u, u, h - 2 * u); } // jasna krawędź czoła
    }
    ctx.fillStyle = 'rgba(20,13,6,0.6)';
    for (let q = 1; q < 4; q++) ctx.fillRect(x + Math.round((w * q) / 4 / u) * u, y + u, u, h - 2 * u);
    if (b.flame) drawFlame(x - 8 * u, y + h - 7 * u, u, b.fill, t.hi);
  }

  /** Płomyk 5×7 pikseli planszy z obrysem: zewnętrzny w kolorze paska, rdzeń jaśniejszy. */
  function drawFlame(x: number, y: number, u: number, outer: string, core: string): void {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    for (const [rx, ry] of FLAME_LINE) ctx.fillRect(x + (rx + 1) * u, y + (ry + 1) * u, u, u);
    ctx.fillStyle = BAR_LINE;
    for (const [rx, ry] of FLAME_LINE) ctx.fillRect(x + rx * u, y + ry * u, u, u);
    ctx.fillStyle = outer;
    for (const [rx, ry] of FLAME_OUTER) ctx.fillRect(x + rx * u, y + ry * u, u, u);
    ctx.fillStyle = core;
    for (const [rx, ry] of FLAME_CORE) ctx.fillRect(x + rx * u, y + ry * u, u, u);
  }

  function drawGround(m: MapData): void {
    if (!L) return;
    gctx.setTransform(1, 0, 0, 1, 0, 0);
    gctx.imageSmoothingEnabled = false;
    gctx.clearRect(0, 0, ground.width, ground.height);
    const ice: [number, number][] = [];
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const ch = m.ground[y]?.[x] ?? '.';
      const [cx, cy] = L.at(x, y);
      if (ch === '_') ice.push([cx, cy]);
      const name = GROUND_SPRITE[ch] ?? ((x + y) % 2 ? 'ground.snow_a' : 'ground.snow_b');
      const s = assets.get(name);
      // Podłoże jest rysowane raz do bufora: animowany kafel stoi na pierwszej klatce.
      if (s) gctx.drawImage(s.img, 0, 0, s.w, s.h, Math.round(cx - s.anchor[0] * L.k), Math.round(cy - s.anchor[1] * L.k), s.w * L.k, s.h * L.k);
      else diamond(gctx, cx, cy, GROUND_FALLBACK[ch] ?? '#ccc');
    }
    weather.setIce(ice, L.tw, L.th, L.k);
  }

  const centerOf = (o: MapObject): [number, number] => L!.at(o.x + (o.w - 1) / 2, o.y + (o.h - 1) / 2);

  function drawObject(o: MapObject, ov: ObjectOverlay | undefined, owner: PlayerView | undefined): void {
    if (!L || ov?.hidden) return;
    const name = ov?.sprite ?? o.type;
    // Dacza bez właściciela (mniej graczy niż dacz): szary dach zamiast surowej magenty.
    const s = sprite(name, owner ? COLORS[owner.color].hex : o.slot !== undefined ? UNOWNED_TINT : undefined);
    const [cx, cy] = centerOf(o);
    blit(ctx, s, cx, cy, '#ff00ff', phaseOf(o.id));
    const k = L.k;
    const top = cy - (s ? s.anchor[1] : 32) * k;
    const [bx, by] = L.at(o.x + o.w - 1, o.y + o.h - 1);
    const label = assets.def(name)?.label ?? assets.def(o.type)?.label;
    let below = by + L.th * 0.9;
    if (label) { labels.push({ kind: 'budynek', str: label, x: (cx + bx) / 2, y: below, size: 5.5, color: '#FFD89B', dirs: BUILDING_DIRS, alpha: 1 }); below += 9 * k; }
    if (owner) labels.push({ kind: 'wlasciciel', str: owner.nick, x: (cx + bx) / 2, y: below, size: 5, color: COLORS[owner.color].hex, dirs: BUILDING_DIRS, alpha: 1 });
    if (ov?.bar) {
      const u = badgeUnit(k), w = 40 * u, h = 5 * u;
      const frac = Math.max(0, Math.min(1, ov.bar.value / ov.bar.max));
      const heat = o.type === 'kotlownia';
      // Puls niskiego ciepła: poświata 0,15–0,45 (okres 1,2 s); reduced motion = stała 0,3.
      const pulse = heat && frac <= 0.25 ? (reduced.matches ? 0.3 : 0.3 + 0.15 * Math.sin((frameNow / 1200) * Math.PI * 2)) : 0;
      let b = objBars[nBars];
      if (!b) { b = { x: 0, y: 0, w: 0, h: 0, u: 1, frac: 0, fillW: 0, fill: '', flame: false, pulse: 0 }; objBars.push(b); }
      nBars++;
      b.x = Math.round(cx - w / 2 + (heat ? 4 * u : 0)); b.w = w; b.h = h; b.u = u;
      b.y = Math.round(top + (s ? roofRow(s) : 0) * k - 2 * u - h); // nad dachem: obrys u + odstęp u
      b.frac = frac; b.fillW = Math.round((w * frac) / u) * u; b.fill = ov.bar.color; b.flame = heat; b.pulse = pulse;
    }
    if (ov?.badge) labels.push({ kind: 'budynek', str: ov.badge, x: cx, y: top - 12 * k, size: 5, color: '#9fd3ff', dirs: NICK_DIRS, alpha: 1 });
    if (ov?.pile && ov.pile.count > 0) {
      const ps = sprite(ov.pile.sprite);
      // Izometryczny stos paczek na ziemi obok budynku (prawy przedni róg). Krok = połowa szerokości paczki (+1 px odstępu),
      // pion 2:1; druga warstwa podniesiona o wysokość ściany paczki. Działa z każdym rozmiarem sprite'a.
      const hw = ((ps ? ps.w : 8) / 2) * k, hh = hw / 2, lift = (ps ? ps.h * 0.36 : 4) * k;
      const gx = bx + L.tw * 0.6, gy = by + L.th * 0.35;
      const n = Math.min(ov.pile.count, PILE_SLOTS.length);
      for (let i = 0; i < n; i++) {
        const sl = PILE_SLOTS[i]!;
        blit(ctx, ps, gx + sl[0] * hw, gy + sl[1] * hh - sl[2] * lift, '#d7263d');
      }
    }
  }

  function drawPlayer(p: PlayerView, a: Anim, now: number): void {
    if (!L) return;
    const [cx, cy0] = L.at(a.rx, a.ry);
    const k = L.k;
    const hex = COLORS[p.color as ColorId].hex;
    const hopAge = now - a.actAt;
    const bumpAge = now - a.bumpAt;
    // Chód: jeden podskok i przechył na krok (przechył na zmianę w lewo/prawo – „kaczy” krok), faza liczona od początku chodu,
    // więc przy przytrzymanym joysticku rytm się nie zeruje. Poślizg i stanie: bez kołysania.
    // Faza z przebytej drogi: kroki szybsze/wolniejsze razem z ruchem (zamieć, poślizg na końcu), pół okresu na pole.
    const walking = !a.slide && now < a.movingUntil;
    const wp = walking ? Math.sin(a.stride * Math.PI) : 0;
    const hop = (hopAge < 260 ? Math.sin((hopAge / 260) * Math.PI) * 3 * k : 0) + Math.abs(wp) * 1.5 * k;
    const shake = bumpAge < 200 ? Math.sin(bumpAge / 18) * 2 * k : 0;
    ctx.globalAlpha = p.connected ? 1 : 0.4;
    ctx.fillStyle = 'rgba(20,30,50,.28)';
    ctx.beginPath(); ctx.ellipse(cx, cy0, 6 * k, 2.5 * k, 0, 0, Math.PI * 2); ctx.fill();
    const s = sprite('elf', hex);
    // Kierunek patrzenia: sprite patrzy w prawo; `up`/`right` idą na TV w prawo, `down`/`left` w lewo – wtedy lustro.
    const left = p.facing === 'down' || p.facing === 'left';
    if (left || wp !== 0) {
      ctx.save();
      ctx.translate(Math.round(cx + shake), Math.round(cy0 - hop));
      if (wp !== 0) ctx.rotate(wp * 0.12);
      if (left) ctx.scale(-1, 1);
      blit(ctx, s, 0, 0, hex);
      ctx.restore();
    } else blit(ctx, s, cx + shake, cy0 - hop, hex);
    if (highlight.has(p.id)) drawHighlight(cx, cy0 - hop, s, k, now);
    let top = cy0 - hop - (s ? s.anchor[1] : 24) * k;
    // Niesiona rzecz stoi na czapce (anchor przedmiotu = jego dolny róg, czapka zaczyna się 1 px pod górą sprite'a elfa),
    // wyśrodkowana nad elfem; nick idzie nad jej górną krawędź.
    if (p.carrySprite) { const it = sprite(p.carrySprite); blit(ctx, it, cx, top + k); top -= ((it ? it.anchor[1] : 8) - 1) * k + 2 * k; }
    if (p.progress !== null) { bar(cx - 10 * k, top - 4 * k, 20 * k, 3 * k, p.progress, '#c9b18f'); top -= 6 * k; }
    const ly = Math.max(20, top - 4);
    let ex = NaN, ey = NaN;
    if (p.badge && map) for (const o of map.objects) {
      // Elf na polu przy podstawie kopalni: odłamki lecą też z wejścia do sztolni (lewa ściana sprite'a, 4 px w lewo i 3 w górę od środka).
      if (o.type !== 'kopalnia' || p.x < o.x - 1 || p.x > o.x + o.w || p.y < o.y - 1 || p.y > o.y + o.h) continue;
      const [ox, oy] = centerOf(o);
      ex = ox - 4 * k; ey = oy - 3 * k;
      break;
    }
    labels.push({ kind: 'nick', str: p.nick, x: cx, y: ly, size: 6.5, dirs: NICK_DIRS, under: hex, alpha: ctx.globalAlpha,
      ...(p.badge ? { badge: { badge: p.badge, alpha: ctx.globalAlpha, ex, ey } } : {}) });
    ctx.globalAlpha = 1;
  }

  /**
   * Ramka wokół świeżo dołączonego elfa (poczekalnia): amber z czarnym obrysem, miga klatkami (amber / złoto).
   * Same fillRect – bez alokacji w pętli rysowania.
   */
  function drawHighlight(cx: number, footY: number, s: Sprite | null, k: number, now: number): void {
    const sw = (s ? s.w : 24) * k, sh = (s ? s.h : 24) * k, ax = (s ? s.anchor[0] : 12) * k, ay = (s ? s.anchor[1] : 22) * k;
    const u = Math.max(1, Math.round(k)), pad = 2 * u, b = Math.max(2, Math.round(1.5 * k));
    const x = Math.round(cx - ax - pad), y = Math.round(footY - ay - pad), w = Math.round(sw + 2 * pad), h = Math.round(sh + 2 * pad);
    ctx.fillStyle = '#000';
    ring(x - u, y - u, w + 2 * u, h + 2 * u, b + 2 * u);
    ctx.fillStyle = Math.floor(now / 350) % 2 ? '#FFB000' : '#FFD34D';
    ring(x, y, w, h, b);
  }
  function ring(x: number, y: number, w: number, h: number, b: number): void {
    ctx.fillRect(x, y, w, b); ctx.fillRect(x, y + h - b, w, b); ctx.fillRect(x, y, b, h); ctx.fillRect(x + w - b, y, b, h);
  }

  // Plakietka nad głową ([[kilof]] = elf gra w minigierkę na telefonie, czyli NIE patrzy na TV): sam pikselowy kilof
  // (sprite icon.kilof, bez tła), który na zmianę jest uniesiony i uderza – dwie stałe pozy co BADGE_STEP_MS, spokojny
  // rytm, bez podskoków i przesuwania. Animuje się też przy prefers-reduced-motion: to sygnał w grze, nie ozdoba
  // (docs/decisions/tech/2026-12-05-efekty-pogody-na-tv.md).
  // Każdy token [[id]] w plakietce = sprite icon.<id>; plakietka bez tokenu = zwykły napis na ciemnym tle.
  // Nad nickiem (nie zasłania rzeczy w rękach), rysowana po wszystkich obiektach (budynek z przodu jej nie zakryje).
  // Tylko arytmetyka i jeden drawImage na elfa, bez alokacji na klatkę.
  // Odłamki przy uderzeniu (ozdoba sygnału kopania): 3–6 pikseli 1–2 jednostki (u = piksel sprite'a w skali planszy)
  // z punktu (ox, oy) łukiem z grawitacją, w większości od grotu w prawo. Znikają po 0,25–0,35 s, przed pozą „uniesiony”.
  // Bez stanu i alokacji: wszystko z numeru uderzenia i ziarna. Przy prefers-reduced-motion nie ma ich wcale
  // (sam kilof dalej zmienia pozy – to on jest sygnałem).
  function drawChips(ox: number, oy: number, u: number, seed: number, now: number): void {
    if (reduced.matches) return;
    const cyc = Math.floor(now / BADGE_STEP_MS);
    const age = (now - cyc * BADGE_STEP_MS) / 1000;
    const h0 = mix(cyc, seed);
    const n = 3 + (h0 % 4);
    for (let i = 0; i < n; i++) {
      const h = mix(h0, i + 1);
      const life = 0.25 + ((h & 255) / 255) * 0.1;
      if (age >= life) continue;
      const dir = ((h >>> 8) & 3) === 0 ? -1 : 1;
      const vx = dir * (14 + ((h >>> 10) & 31) * 0.7);
      const vy = -(30 + ((h >>> 15) & 31) * 0.8);
      const size = (h >>> 20) % 3 !== 0 && age < life * 0.6 ? 2 : 1; // większe kurczą się pod koniec lotu
      const x = Math.round(ox + Math.round(vx * age) * u), y = Math.round(oy + Math.round(vy * age + 0.5 * CHIP_GRAVITY * age * age) * u);
      ctx.fillStyle = '#140D06';
      ctx.fillRect(x - u, y - u, (size + 2) * u, (size + 2) * u);
      ctx.fillStyle = CHIP_COLORS[(h >>> 24) % CHIP_COLORS.length]!;
      ctx.fillRect(x, y, size * u, size * u);
      if (chips.n === 0) { chips.x0 = x; chips.y0 = y; chips.x1 = x + size * u; chips.y1 = y + size * u; }
      else { chips.x0 = Math.min(chips.x0, x); chips.y0 = Math.min(chips.y0, y); chips.x1 = Math.max(chips.x1, x + size * u); chips.y1 = Math.max(chips.y1, y + size * u); }
      chips.n++;
    }
  }

  function drawBusyBadge(b: Badge, now: number): void {
    if (!L) return;
    const u = badgeUnit(L.k), ip = 16 * u;
    ctx.globalAlpha = b.alpha;
    const ico = badgeIcon(b.badge);
    if (ico) {
      // Ikona w prostokącie z badgeBox: lewy brzeg 3 piksele ikony od lewej krawędzi prostokąta, dół = dół prostokąta.
      // Obrót wokół chwytu trzonka (piksel (5; 13) ikony).
      const ix = Math.round(b.cx - 7 * u), iy = Math.round(b.bottom - ip);
      const hit = Math.floor(now / BADGE_STEP_MS) % 2 === 1;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.translate(ix + 5 * u, iy + 13 * u);
      ctx.rotate(hit ? BADGE_HIT_RAD : BADGE_UP_RAD);
      ctx.fillStyle = '#140D06';
      drawIcon(ico, -5 * u, -13 * u, ip);
      ctx.restore();
      if (hit) {
        drawChips(ix + (5 + TIP_X) * u, iy + (13 + TIP_Y + 1) * u, u, Math.round(b.cx), now);
        if (!Number.isNaN(b.ex)) drawChips(b.ex, b.ey, Math.max(1, Math.round(L.k)), Math.round(b.cx) + 7, now);
      }
    } else {
      const fs = Math.round(ip * 0.6);
      ctx.font = `bold ${fs}px ${font}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const w = ctx.measureText(b.badge).width + fs;
      ctx.fillStyle = '#140D06';
      ctx.fillRect(Math.round(b.cx - w / 2), Math.round(b.bottom - ip), Math.round(w), ip);
      ctx.fillStyle = '#F3E6C8';
      ctx.fillText(b.badge, b.cx, b.bottom - ip / 2);
      ctx.textBaseline = 'alphabetic';
    }
    ctx.globalAlpha = 1;
  }

  /** Siatka pól (podgląd dla grafików): obrys każdego rombu 32×16 w skali planszy. */
  function drawGrid(m: MapData): void {
    if (!L) return;
    ctx.strokeStyle = 'rgba(18,165,148,.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const [cx, cy] = L.at(x, y);
      ctx.moveTo(cx, cy - L.th / 2); ctx.lineTo(cx + L.tw / 2, cy); ctx.lineTo(cx, cy + L.th / 2); ctx.lineTo(cx - L.tw / 2, cy); ctx.closePath();
    }
    ctx.stroke();
  }

  function drawDebug(state: HostState): void {
    if (!L || !map) return;
    ctx.font = `${Math.max(9, 5 * L.k)}px ${font}`;
    ctx.textAlign = 'center';
    for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
      const [cx, cy] = L.at(x, y);
      if (blocked.has(`${x},${y}`)) diamond(ctx, cx, cy, 'rgba(229,72,77,.25)');
      ctx.fillStyle = 'rgba(20,13,6,.55)';
      ctx.fillText(`${x},${y}`, cx, cy + 3);
    }
    for (const p of state.players) {
      const a = anim.get(p.id);
      if (!a) continue;
      const [cx, cy] = L.at(a.rx, a.ry);
      text(`${p.facing}${p.badge ? ' ' + p.badge : ''}`, cx, cy + 14 * L.k, { size: 4.5, color: '#9fe870' });
    }
  }

  function draw(now: number, state: HostState | null): void {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    frameNow = now;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    if (view.bg) { ctx.fillStyle = view.bg; ctx.fillRect(0, 0, canvas.width, canvas.height); } else ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!map || !state) return;
    L = layout(map);
    if (L.key !== groundKey) { drawGround(map); groundKey = L.key; }
    ctx.drawImage(ground, 0, 0);
    if (view.grid) drawGrid(map);
    weather.drawUnder(ctx, state.weatherFx, now);

    const fresh = state !== lastState;
    if (fresh) { lastState = state; tickClock(performance.now()); }
    const decay = Math.exp(-(dt * 1000) / CORR_TAU_MS);
    const seen = new Set<string>();
    for (const p of state.players) {
      seen.add(p.id);
      let a = anim.get(p.id);
      // Pozycja do narysowania: ciągła z serwera (fx/fy), a bez niej – pole (podglądy sceny).
      const px = p.fx ?? p.x, py = p.fy ?? p.y;
      if (!a) {
        a = { rx: px, ry: py, fx: px, fy: py, tx: px, ty: py, t0: now, dur: 0, slide: false,
          qx: new Float64Array(Q), qy: new Float64Array(Q), qt: new Float64Array(Q), qn: 0, ex: 0, ey: 0, stride: 0, movingUntil: -1e9,
          actSrc: p.lastActionAt, bumpSrc: p.lastBumpAt, actAt: -1e9, bumpAt: -1e9 };
        anim.set(p.id, a);
      }
      const ox = a.rx, oy = a.ry;
      if (p.fx !== undefined && p.fy !== undefined) {
        if (fresh || a.qn === 0) push(a, px, py);
        a.tx = px; a.ty = py; a.slide = false;
        sample(a, now - snapIvl * PLAYOUT_IVL, decay);
      } else {
        if (px !== a.tx || py !== a.ty) retarget(a, p, now);
        const u = a.dur > 0 ? Math.min(1, (now - a.t0) / a.dur) : 1;
        a.rx = a.fx + (a.tx - a.fx) * u; a.ry = a.fy + (a.ty - a.fy) * u;
      }
      const moved = Math.hypot(a.rx - ox, a.ry - oy);
      if (moved > 1e-4 && moved < TELEPORT_TILES) {
        if (now >= a.movingUntil) a.stride = 0; // początek chodu: faza od zera
        a.stride += moved; a.movingUntil = now + WALK_GRACE_MS;
      }
      if (p.lastActionAt !== a.actSrc) { a.actSrc = p.lastActionAt; a.actAt = now; }
      if (p.lastBumpAt !== a.bumpSrc) { a.bumpSrc = p.lastBumpAt; a.bumpAt = now; }
    }
    for (const id of anim.keys()) if (!seen.has(id)) anim.delete(id);

    const overlays = new Map(state.overlays.map((o) => [o.id, o]));
    const items: { d: number; f: () => void }[] = map.objects.map((o) => {
      const owner = o.slot !== undefined ? state.players.find((p) => p.slot === o.slot) : undefined;
      return { d: o.x + o.w - 1 + o.y + o.h - 1, f: () => drawObject(o, overlays.get(o.id), owner) };
    });
    for (const [x, y, name] of state.dynamicTiles) {
      items.push({ d: x + y - 0.01, f: () => { const [cx, cy] = L!.at(x, y); blit(ctx, sprite(name), cx, cy, '#ffffff'); } });
    }
    for (const p of state.players) { const a = anim.get(p.id)!; items.push({ d: a.rx + a.ry + 0.01, f: () => drawPlayer(p, a, now) }); }
    items.sort((a, b) => a.d - b.d);
    badges.length = 0;
    chips.n = 0; chips.t = now;
    labels.length = 0;
    nBars = 0;
    for (const it of items) it.f();
    drawLabels();
    for (const b of badges) drawBusyBadge(b, now);

    weather.drawOver(ctx, state.weatherFx, dt, now);
    if (debug) drawDebug(state);
  }

  /**
   * Nowe pole elfa z serwera. Krok o 1 pole albo poślizg (prosto, w stronę patrzenia, do MAX_SLIDE pól) = odcinek od
   * obecnej rysowanej pozycji (bez skoku, gdy poprzedni krok jeszcze trwa) do nowego pola. Dalszy skok (teleport z admina,
   * nowa partia) = od razu na miejscu, bez animacji.
   */
  function retarget(a: Anim, p: PlayerView, now: number): void {
    const dx = p.x - a.tx, dy = p.y - a.ty, n = Math.abs(dx) + Math.abs(dy);
    const [fdx, fdy] = DIRS[p.facing];
    const slide = n > 1 && n <= MAX_SLIDE && dx === fdx * n && dy === fdy * n;
    // Krok, gdy poprzedni już doszedł: odcinek liczony od końca poprzedniego (w ciągłym chodzie najwyżej 50 ms wstecz,
    // z postoju – jedna klatka), więc elf rusza już w tej klatce – bez klatki stania na środku pola.
    const end = a.t0 + a.dur;
    const t0 = n === 1 && end <= now ? Math.max(end, now - (!a.slide && a.dur > 0 && now < end + WALK_GRACE_MS ? 50 : 17)) : now;
    if (n === 1 || slide) {
      const dist = Math.hypot(p.x - a.rx, p.y - a.ry);
      a.fx = a.rx; a.fy = a.ry;
      // Chód ze stałą prędkością (1 pole / STEP_MS); gdy rysowanie zostaje w tyle o więcej niż półtora pola – dogania szybciej.
      a.dur = slide ? dist * SLIDE_TILE_MS : STEP_MS * Math.min(dist, 1.5);
      a.slide = slide;
    } else {
      a.fx = a.rx = p.x; a.fy = a.ry = p.y; a.dur = 0; a.slide = false;
    }
    a.tx = p.x; a.ty = p.y; a.t0 = t0;
  }

  /** Nowy stan z serwera: odstęp (średnia krocząca) i wygładzony czas stanu – równe kroki, ściągane lekko do przyjścia. */
  function tickClock(at: number): void {
    const d = at - snapAt;
    snapAt = at;
    if (d > 0 && d < 250) snapIvl += (Math.min(200, Math.max(20, d)) - snapIvl) * 0.1;
    const next = snapTs + snapIvl;
    // Długa przerwa (pierwszy stan, ukryta karta) = zegar od nowa; inaczej równy krok + 10% ściągania do przyjścia.
    snapTs = Math.abs(at - next) > 3 * snapIvl ? at : Math.max(snapTs + snapIvl * 0.5, next + (at - next) * 0.1);
  }

  /**
   * Stan elfa do bufora z czasem snapTs. Skok dalej niż TELEPORT_TILES (teleport, nowa partia) = bufor od nowa, bez
   * animacji; przerwa w czasie (zegar od nowa) = bufor od nowa, a różnicę rysowanej pozycji wygasza korekta (ex, ey).
   */
  function push(a: Anim, x: number, y: number): void {
    const n = a.qn;
    if (n > 0 && Math.hypot(x - a.qx[n - 1]!, y - a.qy[n - 1]!) > TELEPORT_TILES) {
      a.qn = 0; a.ex = a.ey = 0; a.rx = x; a.ry = y; a.stride = 0; a.movingUntil = -1e9;
    } else if (n > 0 && snapTs - a.qt[n - 1]! > 3 * snapIvl) {
      a.qn = 0; a.ex = a.rx - x; a.ey = a.ry - y;
    } else if (n === 0) { a.ex = a.rx - x; a.ey = a.ry - y; }
    if (a.qn === Q) { a.qx.copyWithin(0, 1); a.qy.copyWithin(0, 1); a.qt.copyWithin(0, 1); a.qn--; }
    a.qx[a.qn] = x; a.qy[a.qn] = y; a.qt[a.qn] = snapTs; a.qn++;
  }

  /**
   * Rysowana pozycja w czasie t (sprzed PLAYOUT_IVL odstępów): liniowo między stanami z bufora, za ostatnim – stoi na nim
   * (nigdy dalej niż serwer), plus wygaszana korekta. Starsze stany, już niepotrzebne, wypadają z bufora.
   */
  function sample(a: Anim, t: number, decay: number): void {
    while (a.qn > 2 && a.qt[1]! <= t) { a.qx.copyWithin(0, 1); a.qy.copyWithin(0, 1); a.qt.copyWithin(0, 1); a.qn--; }
    let x = a.qx[a.qn - 1]!, y = a.qy[a.qn - 1]!;
    if (a.qn >= 2 && t < a.qt[1]!) {
      const t0 = a.qt[0]!, t1 = a.qt[1]!;
      const u = t <= t0 ? 0 : (t - t0) / (t1 - t0);
      x = a.qx[0]! + (a.qx[1]! - a.qx[0]!) * u; y = a.qy[0]! + (a.qy[1]! - a.qy[0]!) * u;
    }
    a.ex *= decay; a.ey *= decay;
    if (Math.abs(a.ex) < 1e-4) a.ex = 0;
    if (Math.abs(a.ey) < 1e-4) a.ey = 0;
    a.rx = x + a.ex; a.ry = y + a.ey;
  }

  window.addEventListener('resize', resize);
  resize();
  return {
    setWorld(m) {
      map = m;
      // Nowa mapa (inne podłoże; nie zwykłe dodanie/zdjęcie obiektu, które też przysyła „world”): elfy od razu na swoich polach.
      const wk = `${m.w}x${m.h}|${m.ground.join('/')}`;
      if (wk !== worldKey) { worldKey = wk; anim.clear(); }
      blocked = new Set();
      m.ground.forEach((row, y) => [...row].forEach((ch, x) => { if (BLOCKING_GROUND.has(ch)) blocked.add(`${x},${y}`); }));
      for (const o of m.objects) if (o.blocking) for (let dx = 0; dx < o.w; dx++) for (let dy = 0; dy < o.h; dy++) blocked.add(`${o.x + dx},${o.y + dy}`);
      groundKey = '';
    },
    setDebug(on) { debug = on; },
    setAssets(a) { assets = a; missing.clear(); roofs.clear(); groundKey = ''; },
    setView(v) { Object.assign(view, v); resize(); }, // też po zmianie rozmiaru canvasa przez stronę (nie tylko okna)
    setHighlight(ids) { highlight = ids; },
    draw,
  };
}
