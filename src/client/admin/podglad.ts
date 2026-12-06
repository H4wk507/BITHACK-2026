// Strona /podglad (tylko z tego komputera, jak /admin): podgląd grafik dla grafików, bez startu gry.
//  - MAPA: prawdziwy renderer TV (src/client/host/render.ts) na sztucznej planszy ze wszystkimi obiektami (podglad-scena.ts),
//    skala 1×/2×/3×, tło, siatka pól.
//  - GALERIA: każdy sprite z manifestu jako karta: nazwa, plik, rozmiar, anchor (czerwona kropka), klatki/fps, ostrzeżenia.
//  - Na żywo: co 1 s pyta serwer o czasy zmian plików w public/assets (/podglad/zmiany) i po zapisie PNG albo manifestu
//    w LibreSprite wczytuje grafiki od nowa.
import { z } from 'zod';
import { COLORS, type ColorId } from '../../shared/constants.ts';
import { loadAssets, ManifestSchema, recolor, type Manifest, type SpriteDef } from '../host/assets.ts';
import { createRenderer, type Renderer } from '../host/render.ts';
import { DEFAULT_FPS, frameAt, stripLayout } from '../host/frames.ts';
import { PREVIEW_MAP, PREVIEW_STATE } from './podglad-scena.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => { const el = document.getElementById(id); if (!el) throw new Error(`#${id}`); return el as T; };
const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
};

// ------------------------------------------------------------------ stan strony
const ui = {
  tab: (location.hash === '#galeria' ? 'galeria' : 'mapa') as 'mapa' | 'galeria',
  mapScale: 2, mapBg: 'tv' as Bg, grid: false,
  galScale: 3, galBg: 'szachownica' as Bg, color: 'red' as ColorId,
  playing: true, step: 0,
};
type Bg = 'tv' | 'jasne' | 'szachownica';
const BG: Record<Bg, string | null> = { tv: '#121C30', jasne: '#F3E6C8', szachownica: null };
const logs: string[] = [];
const log = (level: 'warn' | 'error', msg: string): void => {
  logs.push(`${level}: ${msg}`);
  if (level === 'error') console.warn(`[podgląd] ${msg}`); // console.warn: zły pasek to ostrzeżenie dla grafika, nie awaria strony
};

// Testy e2e: liczba przeładowań grafik i bieżąca klatka każdej karty galerii.
const debug = { reloads: 0, cards: {} as Record<string, number>, logs };
Object.assign(window, { __podglad: debug });

// ------------------------------------------------------------------ MAPA (renderer TV)
const mapCanvas = $<HTMLCanvasElement>('mapa');
let renderer: Renderer | null = null;

function sizeMap(): void {
  // Rozmiar planszy w pikselach natywnych (jak layout() w render.ts) × skala + margines; reszta przewija kontener.
  const m = PREVIEW_MAP;
  const w = ((m.w + m.h) * 32) / 2 + 32, hgt = ((m.w + m.h) * 16) / 2 + 70 + 24;
  mapCanvas.style.width = `${w * ui.mapScale}px`;
  mapCanvas.style.height = `${hgt * ui.mapScale}px`;
  $('mapWrap').dataset.bg = ui.mapBg;
  renderer?.setView({ scale: ui.mapScale, bg: BG[ui.mapBg], grid: ui.grid, topCssPx: 0 });
}

// ------------------------------------------------------------------ GALERIA
interface Card {
  name: string; def: SpriteDef; el: HTMLElement; canvas: HTMLCanvasElement;
  img: HTMLImageElement | null; tinted: HTMLCanvasElement | null; frames: number; fw: number; drawn: number;
}
let cards: Card[] = [];

/** Oczekiwane płótno (jednej klatki) wg rodzaju grafiki – public/assets/README.md, „Rozmiary”. */
function expectedSize(name: string, def: SpriteDef): [number, number] | null {
  const f = def.file;
  if (f.startsWith('tiles/')) return [32, 16];
  if (f.startsWith('icons/')) return [16, 16];
  if (f.startsWith('items/')) return [8, 8];
  if (f.startsWith('chars/')) return [16, 24];
  if (/^(kopalnia|kotlownia|pakowalnia|stos|magazyn)/.test(name)) return [64, 72];
  if (name === 'tree') return [32, 48];
  if (name === 'dacza') return [32, 40];
  if (name === 'zaspa') return [32, 24];
  return null;
}

function hasMagenta(img: HTMLImageElement): boolean {
  const c = h('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return true;
  ctx.drawImage(img, 0, 0);
  const px = ctx.getImageData(0, 0, c.width, c.height).data;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] === 0 || px[i + 1] !== 0) continue;
    if ((px[i] === 255 && px[i + 2] === 255) || (px[i] === 180 && px[i + 2] === 180)) return true;
  }
  return false;
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function buildGallery(manifest: Manifest, bust: string): Promise<void> {
  const grid = $('cards');
  const next: Card[] = await Promise.all(Object.entries(manifest.sprites).map(async ([name, def]) => {
    const img = await loadImg(`assets/${def.file}?v=${encodeURIComponent(bust)}`);
    const el = h('article', 'card px-panel');
    el.dataset.sprite = name;
    const canvas = h('canvas', 'card__img');
    const warns: [string, 'err' | 'warn'][] = [];
    let frames = def.frames ?? 1, fw = img?.naturalWidth ?? 0;
    if (!img) warns.push([`brak pliku ${def.file}`, 'err']);
    else {
      const strip = stripLayout(img.naturalWidth, frames);
      if (strip.ok) fw = strip.fw;
      else { warns.push([`pasek: ${strip.error}`, 'err']); frames = 1; }
      if (def.tint && !hasMagenta(img)) warns.push(['tint, ale brak magenty #FF00FF / #B400B4', 'warn']);
      const exp = expectedSize(name, def);
      const hgt = img.naturalHeight;
      // Wyższe płótno przy animacji jest OK (miejsce na dym/iskry nad budynkiem), węższe/szersze – nie.
      if (exp && (fw !== exp[0] || hgt < exp[1] || (hgt !== exp[1] && frames <= 1))) warns.push([`nietypowe płótno ${fw}×${hgt} (zwykle ${exp[0]}×${exp[1]})`, 'warn']);
      if (def.anchor[0] < 0 || def.anchor[1] < 0 || def.anchor[0] > fw || def.anchor[1] > hgt) warns.push([`anchor ${def.anchor.join(',')} poza płótnem`, 'err']);
    }
    const head = h('div', 'px-panel__head card__head');
    head.append(h('span', '', name));
    if (frames > 1) head.append(h('span', 'px-badge px-badge--good', `${frames} kl.`));
    if (def.tint) head.append(h('span', 'px-badge px-badge--me', 'tint'));
    const stage = h('div', 'card__stage');
    stage.append(canvas);
    const meta = h('dl', 'card__meta');
    const row = (k: string, v: string): void => { meta.append(h('dt', '', k), h('dd', '', v)); };
    row('plik', def.file);
    row('rozmiar', img ? (frames > 1 ? `${fw}×${img.naturalHeight} (pasek ${img.naturalWidth})` : `${img.naturalWidth}×${img.naturalHeight}`) : '–');
    row('anchor', def.anchor.join(', '));
    row('klatki', frames > 1 ? `${frames} · ${def.fps ?? DEFAULT_FPS} fps · `: '1');
    if (frames > 1) meta.lastElementChild?.append(h('b', 'card__frame', '1'));
    if (def.label) row('podpis', def.label);
    const ws = h('ul', 'card__warn');
    for (const [msg, lvl] of warns) ws.append(h('li', lvl === 'err' ? 'px-badge px-badge--red' : 'px-badge', msg));
    el.append(head, stage, meta, ws);
    if (warns.length) el.classList.add(warns.some(([, l]) => l === 'err') ? 'is-err' : 'is-warn');
    return { name, def, el, canvas, img, tinted: null, frames, fw, drawn: -1 };
  }));
  cards = next;
  grid.replaceChildren(...cards.map((c) => c.el));
  const nWarn = cards.filter((c) => c.el.classList.contains('is-warn') || c.el.classList.contains('is-err')).length;
  $('galSummary').textContent = `${cards.length} grafik · ${cards.filter((c) => c.frames > 1).length} animowanych · ${nWarn} z ostrzeżeniami`;
  applyTint();
  layoutCards();
}

function applyTint(): void {
  const hex = COLORS[ui.color].hex;
  for (const c of cards) c.tinted = c.img && c.def.tint ? recolor(c.img, hex) : null;
  for (const c of cards) c.drawn = -1;
  document.documentElement.style.setProperty('--me', hex);
}

function layoutCards(): void {
  const k = ui.galScale;
  for (const c of cards) {
    const w = Math.max(c.fw, 8), hgt = Math.max(c.img?.naturalHeight ?? 8, 8);
    c.canvas.width = w * k; c.canvas.height = hgt * k;
    c.canvas.style.width = `${w * k}px`; c.canvas.style.height = `${hgt * k}px`;
    c.drawn = -1;
  }
  $('cards').dataset.bg = ui.galBg;
}

function drawCard(c: Card, f: number): void {
  const ctx = c.canvas.getContext('2d');
  if (!ctx) return;
  const k = ui.galScale;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, c.canvas.width, c.canvas.height);
  const bg = BG[ui.galBg];
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, c.canvas.width, c.canvas.height); }
  const src = c.tinted ?? c.img;
  if (!src) {
    ctx.fillStyle = '#C8372D'; ctx.fillRect(0, 0, c.canvas.width, c.canvas.height);
    return;
  }
  ctx.drawImage(src, f * c.fw, 0, c.fw, c.img?.naturalHeight ?? 0, 0, 0, c.fw * k, (c.img?.naturalHeight ?? 0) * k);
  // anchor: czerwony piksel z czarnym obrysem (widać na każdym tle)
  const [ax, ay] = c.def.anchor;
  ctx.fillStyle = '#000'; ctx.fillRect(ax * k - 1, ay * k - 1, k + 2, k + 2);
  ctx.fillStyle = '#FF0000'; ctx.fillRect(ax * k, ay * k, k, k);
  const fr = c.el.querySelector('.card__frame');
  if (fr) fr.textContent = `klatka ${f + 1}/${c.frames}`;
  c.drawn = f;
  debug.cards[c.name] = f;
}

// ------------------------------------------------------------------ wczytanie i odświeżanie na żywo
async function reload(bust: string): Promise<void> {
  logs.length = 0;
  let manifest: Manifest;
  try {
    const res = await fetch(`assets/manifest.json?v=${encodeURIComponent(bust)}`, { cache: 'no-store' });
    const parsed = ManifestSchema.safeParse(await res.json());
    if (!parsed.success) throw new Error(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
    manifest = parsed.data;
  } catch (e) {
    showError(`manifest.json: ${e instanceof Error ? e.message : String(e)}`);
    return;
  }
  showError('');
  const [a] = await Promise.all([loadAssets(log, { bust }), buildGallery(manifest, bust)]);
  if (renderer) renderer.setAssets(a);
  else {
    renderer = createRenderer(mapCanvas, a, log);
    renderer.setWorld(PREVIEW_MAP);
    sizeMap();
  }
  debug.reloads++;
}

function showError(msg: string): void {
  const el = $('err');
  el.textContent = msg;
  el.hidden = !msg;
}

const ChangesSchema = z.object({ files: z.record(z.string(), z.number()) });
let sig = '';
async function poll(): Promise<void> {
  try {
    const r = await fetch('/podglad/zmiany', { cache: 'no-store' });
    const parsed = ChangesSchema.safeParse(await r.json());
    if (!parsed.success) return;
    const files = parsed.data.files;
    const next = Object.entries(files).map(([f, t]) => `${f}:${t}`).sort().join('|');
    if (sig && next !== sig) {
      const prev = new Map(sig.split('|').map((s) => { const i = s.lastIndexOf(':'); return [s.slice(0, i), s.slice(i + 1)] as const; }));
      const changed = Object.entries(files).filter(([f, t]) => prev.get(f) !== String(t)).map(([f]) => f);
      await reload(String(Math.max(0, ...Object.values(files))));
      $('live').textContent = `odświeżono ${new Date().toLocaleTimeString('pl-PL')}: ${changed.slice(0, 3).join(', ') || 'usunięty plik'}`;
      $('live').classList.add('is-hot');
      window.setTimeout(() => $('live').classList.remove('is-hot'), 1200);
    }
    sig = next;
  } catch { /* serwer chwilowo niedostępny – następna próba za sekundę */ }
}

// ------------------------------------------------------------------ sterowanie
function seg(id: string, value: string, on: (v: string) => void): void {
  const box = $(id);
  const mark = (v: string): void => { for (const b of box.querySelectorAll<HTMLButtonElement>('button')) b.classList.toggle('is-sel', b.dataset.v === v); };
  mark(value);
  box.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-v]');
    if (!b?.dataset.v) return;
    mark(b.dataset.v);
    on(b.dataset.v);
  });
}

function setTab(t: 'mapa' | 'galeria'): void {
  ui.tab = t;
  $('tabMapa').hidden = t !== 'mapa';
  $('tabGaleria').hidden = t !== 'galeria';
  history.replaceState(null, '', `#${t}`);
}

seg('tabs', ui.tab, (v) => setTab(v === 'galeria' ? 'galeria' : 'mapa'));
seg('mapScale', String(ui.mapScale), (v) => { ui.mapScale = Number(v); sizeMap(); });
seg('mapBg', ui.mapBg, (v) => { ui.mapBg = v as Bg; sizeMap(); });
$('grid').addEventListener('click', () => { ui.grid = !ui.grid; $('grid').classList.toggle('is-sel', ui.grid); sizeMap(); });
seg('galScale', String(ui.galScale), (v) => { ui.galScale = Number(v); layoutCards(); });
seg('galBg', ui.galBg, (v) => { ui.galBg = v as Bg; layoutCards(); });
$('play').addEventListener('click', () => {
  ui.playing = !ui.playing;
  $('play').classList.toggle('is-sel', ui.playing);
  $('play').lastChild!.textContent = ui.playing ? ' pauza' : ' graj';
  $('play').querySelector('.px-ico')!.className = `px-ico px-ico--${ui.playing ? 'pauza' : 'start'}`;
  if (!ui.playing) ui.step = Math.floor((performance.now() / 1000) * DEFAULT_FPS);
});
$('step').addEventListener('click', () => {
  if (ui.playing) $('play').click();
  ui.step++;
});
const sw = $('colors');
for (const [id, c] of Object.entries(COLORS)) {
  const b = h('button', 'px-swatch');
  b.type = 'button';
  b.dataset.v = id;
  b.title = c.name;
  b.style.background = c.hex;
  sw.append(b);
}
seg('colors', ui.color, (v) => { ui.color = v as ColorId; applyTint(); });

// ------------------------------------------------------------------ pętla
function frame(now: number): void {
  if (ui.tab === 'mapa') renderer?.draw(now, PREVIEW_STATE);
  else for (const c of cards) {
    const f = c.frames <= 1 ? 0 : ui.playing ? frameAt(now, c.frames, c.def.fps ?? DEFAULT_FPS) : ui.step % c.frames;
    if (f !== c.drawn) drawCard(c, f);
  }
  requestAnimationFrame(frame);
}

setTab(ui.tab);
void reload(String(Date.now())).then(() => {
  requestAnimationFrame(frame);
  void poll();
  window.setInterval(() => void poll(), 1000);
});
