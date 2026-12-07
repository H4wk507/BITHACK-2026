// „Otwórz szyb”: tapnij liczby 1…N po kolei (szukanie wzrokiem).
// Pomyłka = krótka kara (plansza zablokowana, widać odliczanie), postęp zostaje.
// Poziomy 1/2/3: 5/6/7 liczb, następna liczba zawsze lekko świeci; kara: poziom 1 tylko wstrząs, 2–3 blokada 1 s.
// Bez liczby-wabika. Czytelne od 320×568, w pionie i w poziomie.
// Decyzje: docs/decisions/design/2026-12-05-minigierki-z-decyzja.md, docs/decisions/design/2026-12-05-szyb-czytelniej-latwiej.md,
// docs/decisions/design/2026-12-06-szyb-male-ekrany.md
import type { IconId } from '../../../shared/icons.ts';
import { t } from '../../../shared/teksty.ts';
import type { MinigameDef } from './types.ts';

/** Pikselowa ikona (jak iconEl z src/client/common/icons.ts – minigierka nie może importować spoza types.ts i src/shared). */
function iconEl(id: IconId): HTMLElement {
  const el = document.createElement('i');
  el.className = `px-ico px-ico--${id}`;
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', id);
  return el;
}

/**
 * Własne pikselowe cyfry 0–9 z siatki 5×7 (# = piksel). Pikselowa czcionka nagłówkowa w tym rozmiarze
 * dawała 2 i 5 niepodobne do cyfr (issue #185) – tu kształty są klasyczne i pod pełną kontrolą.
 */
const DIGITS: readonly (readonly string[])[] = [
  ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'], // 0
  ['..#..', '.##..', '#.#..', '..#..', '..#..', '..#..', '#####'], // 1
  ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'], // 2
  ['.###.', '#...#', '....#', '..##.', '....#', '#...#', '.###.'], // 3
  ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'], // 4
  ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'], // 5
  ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'], // 6
  ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'], // 7
  ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'], // 8
  ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'], // 9
];
const SVG_NS = 'http://www.w3.org/2000/svg';
/** Ścieżka SVG z kwadratów 1×1 dla cyfry, przesunięta o (dx, dy) kratek. */
function digitPath(rows: readonly string[], dx: number, dy: number): string {
  let d = '';
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === '#') d += `M${x + dx} ${y + dy}h1v1h-1z`;
  });
  return d;
}
/** Liczba jako pikselowe SVG: twardy cień (czarny, pół kratki w prawo-dół) + cyfry w kolorze tekstu (currentColor). */
function numberSvg(v: number): SVGSVGElement {
  const chars = [...String(v)];
  const w = chars.length * 6 - 1;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'szb-d');
  svg.setAttribute('viewBox', `0 0 ${w + 0.5} 7.5`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.setProperty('--dw', String(w + 0.5));
  let ink = '', shade = '';
  chars.forEach((c, i) => {
    const rows = DIGITS[Number(c)];
    if (!rows) return;
    ink += digitPath(rows, i * 6, 0);
    shade += digitPath(rows, i * 6 + 0.5, 0.5);
  });
  const sh = document.createElementNS(SVG_NS, 'path');
  sh.setAttribute('class', 'szb-ds');
  sh.setAttribute('d', shade);
  const fg = document.createElementNS(SVG_NS, 'path');
  fg.setAttribute('d', ink);
  fg.setAttribute('fill', 'currentColor');
  svg.append(sh, fg);
  return svg;
}

/** Liczba kafelków na poziom 1/2/3. */
const COUNT = [5, 6, 7] as const;
/** Pola planszy: 8 (pion: 3 kolumny, poziom: 4×2) – zawsze więcej pól niż liczb, więc są puste dziury. */
const SLOTS = 8;
/** Kara za pomyłkę na poziom 1/2/3 (ms). Na 1 bez blokady (tylko wstrząs), dalej 1 s. */
const PENALTY_MS = [0, 1000, 1000] as const;
/** Serwer odrzuca wynik szybszy niż balance.minigameMinMs (1,5 s); szybki gracz kończy poziom 1 w ~1,2 s, więc wynik czeka. */
const MIN_DONE_MS = 1600;

// Style tylko tej minigierki (prefiks szb-), wstrzykiwane przy montowaniu i usuwane w sprzątaniu.
// Pikselowo jak public/assets/ui/pixel.css: tokeny z zapasowymi wartościami (działa też bez pixel.css).
// Animacje przez `transform` (pojedyncze `translate`/`scale` wymagają iOS 14.5+).
// Układ zależy od kształtu pola minigierki (container query), nie od ekranu: pion = nagłówek nad planszą 3 kolumny,
// poziom (niski telefon) = nagłówek z boku, plansza 4×2. Kafelek zna oba miejsca (--pr/--pc i --lr/--lc).
const HEAD_FONT = "var(--px-font-head, var(--px-font, ui-monospace, Menlo, Consolas, monospace))";
const SHADOW = 'var(--px-shadow, 4px 4px 0 #000)';
const CSS = `
.szb { position:absolute; inset:0; container:szb / size; }
.szb-in { font-family:var(--px-font, ui-monospace, Menlo, Consolas, monospace); font-synthesis:none; height:100%;
  display:flex; flex-direction:column; gap:8px; padding:8px; box-sizing:border-box; }
.szb-head { flex:none; display:flex; align-items:center; gap:10px; }
.szb-next { flex:none; display:flex; flex-direction:column; align-items:center; justify-content:center; width:84px; height:76px; box-sizing:border-box;
  background:var(--me, #FFB000); color:var(--bg, #140D06); border:4px solid #000; box-shadow:${SHADOW}; font-weight:bold; line-height:1; }
.szb-next small { font-size:14px; margin-bottom:4px; }
.szb-next b { display:flex; justify-content:center; font-size:44px; line-height:.75; }
.szb-d { display:block; height:1em; width:calc(1em * var(--dw, 5.5) / 7.5); pointer-events:none; }
.szb-ds { fill:#000; }
.szb-next .szb-ds { fill:none; }
.szb-next.ok { background:var(--ink, #F3E6C8); color:var(--green, #2E8B57); }
.szb-next .px-ico { display:block; width:40px; height:40px; }
.szb-side { flex:1; min-width:0; display:flex; flex-direction:column; gap:8px; }
.szb-tip { font-size:20px; font-weight:bold; color:var(--ink, #F3E6C8); line-height:1.15; }
.szb-pips { display:flex; gap:4px; }
.szb-pips i { flex:1; height:14px; max-width:34px; background:var(--bg-3, #2A1C0E); border:2px solid #000; }
.szb-pips i.on { background:var(--me, #FFB000); }
.szb-area { flex:1; min-height:0; min-width:0; display:flex; align-items:center; container-type:size; }
.szb-board { --cols:3; --rows:3; position:relative; box-sizing:border-box; width:100%; height:min(100%, 120cqw); display:grid; gap:8px; padding:0 4px 4px 0;
  grid-template-columns:repeat(var(--cols), minmax(0, 1fr)); grid-template-rows:repeat(var(--rows), minmax(0, 1fr)); }
.szb-board.shake { animation:szb-shake .28s steps(4); }
.szb-t { grid-row:var(--pr); grid-column:var(--pc); font-family:${HEAD_FONT}; font-size:48px;
  font-size:clamp(32px, min(100cqw / var(--cols), 100cqh / var(--rows)) * .62, 120px); font-weight:bold; line-height:1; min-height:0; min-width:0; padding:0;
  border:4px solid #000; border-radius:0; background:var(--line, #3A2A18); color:var(--ink, #F3E6C8); text-shadow:3px 3px 0 #000;
  box-shadow:inset 3px 3px 0 rgba(255,255,255,.12), inset -3px -3px 0 rgba(0,0,0,.35), ${SHADOW};
  display:flex; align-items:center; justify-content:center;
  touch-action:none; -webkit-tap-highlight-color:transparent; }
.szb-t.hint { border-color:var(--me, #FFB000); animation:szb-pulse 1s steps(2) infinite; }
.szb-t.done { transform:translate(2px, 2px); box-shadow:var(--px-shadow-sm, 2px 2px 0 #000); background:var(--bg, #140D06);
  border-color:var(--bg-3, #2A1C0E); color:var(--line, #3A2A18); text-shadow:none; animation:none; }
.szb-t.done .szb-ds { fill:none; }
.szb-t.bad { animation:szb-bad .4s steps(1); }
.szb-lock { position:absolute; inset:0 4px 4px 0; z-index:2; display:none; flex-direction:column; align-items:center; justify-content:center; gap:6px;
  background:rgba(20,13,6,.85); border:4px solid var(--red, #C8372D); color:var(--ink, #F3E6C8); font-weight:bold; text-align:center; }
.szb-lock.on { display:flex; animation:szb-flash .3s steps(2); }
.szb-lock .szb-left { font-family:${HEAD_FONT}; font-size:56px; font-size:clamp(32px, 30cqh, 104px); line-height:1; color:#FF8A70; text-shadow:4px 4px 0 #000; }
.szb-lock .lbl { font-size:20px; letter-spacing:2px; background:var(--red, #C8372D); padding:2px 10px; box-shadow:${SHADOW}; }
.szb-lock .bar { width:60%; height:14px; background:var(--red-dark, #7A1F19); border:3px solid #000; box-shadow:${SHADOW}; }
.szb-lock .bar i { display:block; height:100%; background:var(--red, #C8372D); transform-origin:left; }
@container szb (orientation: landscape) {
  .szb-in { flex-direction:row; }
  .szb-head { flex-direction:column; align-items:stretch; width:112px; }
  .szb-next { width:auto; height:auto; flex:1; max-height:96px; }
  .szb-side { flex:none; gap:6px; }
  .szb-tip { font-size:16px; }
  .szb-pips i { height:10px; }
  .szb-board { --cols:4; --rows:2; height:100%; }
  .szb-t { grid-row:var(--lr); grid-column:var(--lc); }
}
@container szb (orientation: landscape) and (max-height: 180px) {
  .szb-in { padding:6px; }
  .szb-next b { font-size:36px; }
  .szb-next small { margin-bottom:2px; }
  .szb-tip { display:none; }
}
@keyframes szb-shake { 25% { transform:translateX(-10px); } 50% { transform:translateX(8px); } 75% { transform:translateX(-4px); } }
@keyframes szb-pulse { 50% { background:var(--bg-3, #2A1C0E); border-color:var(--ink, #F3E6C8); } }
@keyframes szb-bad { 0% { background:var(--red, #C8372D); color:var(--bg, #140D06); } }
@keyframes szb-flash { 0% { background:rgba(200,55,45,.8); } }
@keyframes szb-drain { from { transform:scaleX(1); } to { transform:scaleX(0); } }
`;

export const szyb: MinigameDef = {
  id: 'szyb',
  title: t('minigierki.szyb.tytul'),
  mount(root, ctx) {
    const lvl = Math.min(3, Math.max(1, Math.round(ctx.level)));
    const n = COUNT[lvl - 1] ?? 5;
    const penaltyMs = PENALTY_MS[lvl - 1] ?? 1000;
    root.innerHTML = '';

    const style = document.createElement('style');
    style.textContent = CSS;
    const wrap = document.createElement('div');
    wrap.className = 'szb';
    wrap.innerHTML = `<div class="szb-in"><div class="szb-head">
        <div class="szb-next"><small>${t('minigierki.szyb.licznik')}</small><b></b></div>
        <div class="szb-side"><div class="szb-tip">${t('minigierki.szyb.podpowiedz')}</div><div class="szb-pips"></div></div>
      </div>
      <div class="szb-area"><div class="szb-board"><div class="szb-lock"><span class="lbl">${t('minigierki.szyb.pomylka')}</span><span class="szb-left"></span><span class="bar"><i></i></span></div></div></div></div>`;
    root.append(style, wrap);
    const q = <T extends Element>(sel: string): T => {
      const el = wrap.querySelector<T>(sel);
      if (!el) throw new Error(`szyb: brak ${sel}`);
      return el;
    };
    const nextBox = q<HTMLDivElement>('.szb-next');
    const nextNum = q<HTMLElement>('.szb-next b');
    const tip = q<HTMLDivElement>('.szb-tip');
    const pipsBox = q<HTMLDivElement>('.szb-pips');
    const board = q<HTMLDivElement>('.szb-board');
    const lock = q<HTMLDivElement>('.szb-lock');
    const lockNum = q<HTMLElement>('.szb-lock .szb-left');
    const lockBar = q<HTMLElement>('.szb-lock .bar i');

    const pips: HTMLElement[] = [];
    for (let i = 0; i < n; i++) { const p = document.createElement('i'); pips.push(p); pipsBox.append(p); }

    // Liczby 1..n rozrzucone po losowych polach siatki.
    const slots: number[] = [];
    for (let i = 0; i < SLOTS; i++) slots.push(i);
    for (let i = slots.length - 1; i > 0; i--) {
      const j = Math.floor(ctx.rng() * (i + 1));
      const a = slots[i], b = slots[j];
      if (a === undefined || b === undefined) continue;
      slots[i] = b; slots[j] = a;
    }
    const tiles = new Map<number, HTMLButtonElement>();
    for (let v = 1; v <= n; v++) {
      const slot = slots[v - 1];
      if (slot === undefined) continue;
      const b = document.createElement('button');
      b.className = 'szb-t';
      b.append(numberSvg(v));
      b.setAttribute('aria-label', String(v));
      b.dataset['v'] = String(v);
      // Pion: 3 kolumny, poziom: 4 kolumny – ten sam porządek pól (po obrocie liczby nie tasują się od nowa).
      b.style.setProperty('--pr', String(Math.floor(slot / 3) + 1));
      b.style.setProperty('--pc', String((slot % 3) + 1));
      b.style.setProperty('--lr', String(Math.floor(slot / 4) + 1));
      b.style.setProperty('--lc', String((slot % 4) + 1));
      tiles.set(v, b);
      board.append(b);
    }

    let next = 1;
    const startedAt = performance.now();
    let doneTimer: ReturnType<typeof setTimeout> | null = null;
    let lockedUntil = 0;
    let timer: ReturnType<typeof setInterval> | null = null;
    const show = (): void => {
      const v = Math.min(next, n);
      nextNum.replaceChildren(numberSvg(v));
      nextNum.setAttribute('aria-label', String(v));
      pips.forEach((p, i) => p.classList.toggle('on', i < next - 1));
      tiles.forEach((t, v) => t.classList.toggle('hint', v === next));
    };

    const stopTimer = (): void => { if (timer !== null) { clearInterval(timer); timer = null; } };
    const restart = (el: HTMLElement, cls: string): void => {
      el.classList.remove(cls);
      void el.offsetWidth; // restart animacji
      el.classList.add(cls);
    };
    const penalty = (tapped: HTMLElement): void => {
      ctx.buzz([80, 40, 80]);
      restart(board, 'shake');
      restart(tapped, 'bad');
      if (penaltyMs <= 0) return; // poziom 1: tylko wstrząs, bez blokady
      lockedUntil = performance.now() + penaltyMs;
      lockBar.style.animation = 'none';
      void lockBar.offsetWidth;
      lockBar.style.animation = `szb-drain ${penaltyMs}ms linear forwards`;
      restart(lock, 'on');
      const tickLock = (): void => {
        const left = lockedUntil - performance.now();
        if (left <= 0) { lock.classList.remove('on'); stopTimer(); return; }
        lockNum.textContent = t('minigierki.szyb.karaSekundy', { s: (left / 1000).toFixed(1) });
      };
      stopTimer();
      tickLock();
      timer = setInterval(tickLock, 100);
    };

    const onTap = (e: PointerEvent): void => {
      const tile = e.target;
      if (!(tile instanceof HTMLButtonElement) || tile.parentElement !== board) return;
      e.preventDefault();
      if (performance.now() < lockedUntil || tile.disabled) return;
      if (Number(tile.dataset['v']) !== next) { penalty(tile); return; }
      tile.disabled = true;
      tile.classList.remove('hint');
      tile.classList.add('done');
      ctx.buzz(15);
      next++;
      show();
      if (next > n) {
        nextNum.replaceChildren(iconEl('ok'));
        nextNum.removeAttribute('aria-label');
        nextBox.classList.add('ok');
        tip.textContent = t('minigierki.szyb.sukces');
        doneTimer = setTimeout(() => ctx.done(), Math.max(0, MIN_DONE_MS - (performance.now() - startedAt)));
      }
    };

    const onAnimEnd = (e: AnimationEvent): void => {
      if (e.target === board) board.classList.remove('shake');
      else if (e.target instanceof HTMLElement && e.target.classList.contains('bad')) e.target.classList.remove('bad');
    };
    wrap.addEventListener('animationend', onAnimEnd);
    board.addEventListener('pointerdown', onTap);
    show();
    return () => {
      board.removeEventListener('pointerdown', onTap);
      wrap.removeEventListener('animationend', onAnimEnd);
      stopTimer();
      if (doneTimer !== null) clearTimeout(doneTimer);
      style.remove();
      wrap.remove();
    };
  },
};
