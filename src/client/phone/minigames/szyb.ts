// „Otwórz szyb”: tapnij liczby 1…N po kolei (szukanie wzrokiem).
// Pomyłka = krótka kara (plansza zablokowana, widać odliczanie), postęp zostaje.
// Poziomy 1/2/3: 6/7/8 liczb; na 1–2 następna liczba lekko świeci, na 3 trzeba jej szukać samemu (kara krótsza).
// Bez liczby-wabika (za trudne na koniec – playtest). Decyzje: docs/decisions/design/2026-12-05-minigierki-z-decyzja.md,
// docs/decisions/design/2026-12-05-szyb-czytelniej-latwiej.md
import type { IconId } from '../../../shared/icons.ts';
import type { MinigameDef } from './types.ts';

/** Pikselowa ikona (jak iconEl z src/client/common/icons.ts – minigierka nie może importować spoza types.ts i src/shared). */
function iconEl(id: IconId): HTMLElement {
  const el = document.createElement('i');
  el.className = `px-ico px-ico--${id}`;
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', id);
  return el;
}

/** Liczba kafelków na poziom 1/2/3. */
const COUNT = [6, 7, 8] as const;
/** Siatka 3 kolumny × wiersze na poziom (więcej pól niż liczb = puste dziury). */
const ROWS = [3, 3, 4] as const;
const COLS = 3;
/** Kara za pomyłkę na poziom 1/2/3 (ms). Na 3 krótsza, bo brak podpowiedzi. */
const PENALTY_MS = [2000, 2000, 1000] as const;
/** Do którego poziomu następna liczba świeci (podpowiedź dla nowych). */
const HINT_UP_TO_LEVEL = 2;
/** Serwer odrzuca wynik szybszy niż balance.minigameMinMs (1,5 s); szybki gracz kończy poziom 1 w ~1,2 s, więc wynik czeka. */
const MIN_DONE_MS = 1600;

// Style tylko tej minigierki (prefiks szb-), wstrzykiwane przy montowaniu i usuwane w sprzątaniu.
// Pikselowo jak public/assets/ui/pixel.css: tokeny z zapasowymi wartościami (działa też bez pixel.css).
// Animacje przez `transform` (pojedyncze `translate`/`scale` wymagają iOS 14.5+).
const HEAD_FONT = "var(--px-font-head, var(--px-font, ui-monospace, Menlo, Consolas, monospace))";
const SHADOW = 'var(--px-shadow, 4px 4px 0 #000)';
const CSS = `
.szb { font-family:var(--px-font, ui-monospace, Menlo, Consolas, monospace); font-synthesis:none; position:absolute; inset:0;
  display:flex; flex-direction:column; gap:10px; padding:10px; box-sizing:border-box; }
.szb-head { flex:none; display:flex; align-items:center; gap:12px; }
.szb-next { flex:none; display:flex; flex-direction:column; align-items:center; justify-content:center; min-width:92px; height:92px; box-sizing:border-box;
  background:var(--me, #FFB000); color:var(--bg, #140D06); border:4px solid #000; box-shadow:${SHADOW}; font-weight:bold; line-height:1; }
.szb-next small { font-size:12px; letter-spacing:1px; margin-bottom:6px; }
.szb-next b { font-family:${HEAD_FONT}; font-size:72px; line-height:.75; }
.szb-next.ok { background:var(--ink, #F3E6C8); color:var(--green, #2E8B57); }
.szb-next .px-ico { display:block; width:48px; height:48px; }
.szb-side { flex:1; min-width:0; display:flex; flex-direction:column; gap:8px; }
.szb-tip { font-size:20px; font-weight:bold; color:var(--ink, #F3E6C8); line-height:1.2; }
.szb-pips { display:flex; gap:5px; }
.szb-pips i { flex:1; height:16px; max-width:34px; background:var(--bg-3, #2A1C0E); border:2px solid #000; }
.szb-pips i.on { background:var(--me, #FFB000); }
.szb-area { flex:1; min-height:0; display:flex; align-items:center; container-type:size; }
.szb-board { position:relative; box-sizing:border-box; width:100%; height:100%; display:grid; gap:12px; padding:0 4px 4px 0; }
.szb-board.shake { animation:szb-shake .28s steps(4); }
.szb-t { font-family:${HEAD_FONT}; font-size:clamp(48px, 18vmin, 88px); font-size:clamp(44px, min(30vmin, var(--szb-fit, 30vmin)), 140px); font-weight:bold; line-height:1; min-height:64px; padding:0;
  border:4px solid #000; border-radius:0; background:var(--line, #3A2A18); color:var(--ink, #F3E6C8); text-shadow:3px 3px 0 #000;
  box-shadow:inset 3px 3px 0 rgba(255,255,255,.12), inset -3px -3px 0 rgba(0,0,0,.35), ${SHADOW};
  touch-action:none; -webkit-tap-highlight-color:transparent; }
.szb-t.hint { border-color:var(--me, #FFB000); animation:szb-pulse 1s steps(2) infinite; }
.szb-t.done { transform:translate(2px, 2px); box-shadow:var(--px-shadow-sm, 2px 2px 0 #000); background:var(--bg, #140D06);
  border-color:var(--bg-3, #2A1C0E); color:var(--line, #3A2A18); text-shadow:none; animation:none; }
.szb-t.bad { animation:szb-bad .4s steps(1); }
.szb-lock { position:absolute; inset:0 4px 4px 0; z-index:2; display:none; flex-direction:column; align-items:center; justify-content:center; gap:10px;
  background:rgba(20,13,6,.85); border:4px solid var(--red, #C8372D); color:var(--ink, #F3E6C8); font-weight:bold; text-align:center; }
.szb-lock.on { display:flex; animation:szb-flash .3s steps(2); }
.szb-lock .szb-left { font-family:${HEAD_FONT}; font-size:clamp(60px, 22vmin, 104px); line-height:1; color:#FF8A70; text-shadow:4px 4px 0 #000; }
.szb-lock .lbl { font-size:22px; letter-spacing:3px; background:var(--red, #C8372D); padding:2px 10px; box-shadow:${SHADOW}; }
.szb-lock .bar { width:60%; height:16px; background:var(--red-dark, #7A1F19); border:3px solid #000; box-shadow:${SHADOW}; }
.szb-lock .bar i { display:block; height:100%; background:var(--red, #C8372D); transform-origin:left; }
@keyframes szb-shake { 25% { transform:translateX(-10px); } 50% { transform:translateX(8px); } 75% { transform:translateX(-4px); } }
@keyframes szb-pulse { 50% { background:var(--bg-3, #2A1C0E); border-color:var(--ink, #F3E6C8); } }
@keyframes szb-bad { 0% { background:var(--red, #C8372D); color:var(--bg, #140D06); } }
@keyframes szb-flash { 0% { background:rgba(200,55,45,.8); } }
@keyframes szb-drain { from { transform:scaleX(1); } to { transform:scaleX(0); } }
`;

export const szyb: MinigameDef = {
  id: 'szyb',
  title: 'OTWÓRZ SZYB',
  mount(root, ctx) {
    const lvl = Math.min(3, Math.max(1, Math.round(ctx.level)));
    const n = COUNT[lvl - 1] ?? 6;
    const rows = ROWS[lvl - 1] ?? 3;
    const penaltyMs = PENALTY_MS[lvl - 1] ?? 2000;
    const hints = lvl <= HINT_UP_TO_LEVEL;
    root.innerHTML = '';

    const style = document.createElement('style');
    style.textContent = CSS;
    const wrap = document.createElement('div');
    wrap.className = 'szb';
    wrap.innerHTML = `<div class="szb-head">
        <div class="szb-next"><small>NASTĘPNA</small><b></b></div>
        <div class="szb-side"><div class="szb-tip">Tapnij liczby po kolei</div><div class="szb-pips"></div></div>
      </div>
      <div class="szb-area"><div class="szb-board"><div class="szb-lock"><span class="lbl">POMYŁKA!</span><span class="szb-left"></span><span class="bar"><i></i></span></div></div></div>`;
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
    board.style.gridTemplateColumns = `repeat(${COLS}, 1fr)`;
    board.style.gridTemplateRows = `repeat(${rows}, minmax(56px, 1fr))`;
    // Kafelki mniej więcej kwadratowe na wysokim ekranie (jednostki kontenera; bez nich plansza wypełnia całą wysokość).
    board.style.setProperty('height', `min(100%, calc(100cqw * ${rows} / ${COLS} * 1.2))`);
    // Liczba ma się mieścić w kafelku także w poziomie (niski ekran).
    board.style.setProperty('--szb-fit', `calc(100cqh / ${rows} * 0.8)`);

    const pips: HTMLElement[] = [];
    for (let i = 0; i < n; i++) { const p = document.createElement('i'); pips.push(p); pipsBox.append(p); }

    // Liczby 1..n rozrzucone po losowych polach siatki.
    const slots: number[] = [];
    for (let i = 0; i < COLS * rows; i++) slots.push(i);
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
      b.textContent = String(v);
      b.dataset['v'] = String(v);
      b.style.gridRow = String(Math.floor(slot / COLS) + 1);
      b.style.gridColumn = String((slot % COLS) + 1);
      tiles.set(v, b);
      board.append(b);
    }

    let next = 1;
    const startedAt = performance.now();
    let doneTimer: ReturnType<typeof setTimeout> | null = null;
    let lockedUntil = 0;
    let timer: ReturnType<typeof setInterval> | null = null;
    const show = (): void => {
      nextNum.textContent = String(Math.min(next, n));
      pips.forEach((p, i) => p.classList.toggle('on', i < next - 1));
      if (hints) tiles.forEach((t, v) => t.classList.toggle('hint', v === next));
    };

    const stopTimer = (): void => { if (timer !== null) { clearInterval(timer); timer = null; } };
    const restart = (el: HTMLElement, cls: string): void => {
      el.classList.remove(cls);
      void el.offsetWidth; // restart animacji
      el.classList.add(cls);
    };
    const penalty = (tapped: HTMLElement): void => {
      lockedUntil = performance.now() + penaltyMs;
      ctx.buzz([80, 40, 80]);
      restart(board, 'shake');
      restart(tapped, 'bad');
      lockBar.style.animation = 'none';
      void lockBar.offsetWidth;
      lockBar.style.animation = `szb-drain ${penaltyMs}ms linear forwards`;
      restart(lock, 'on');
      const tickLock = (): void => {
        const left = lockedUntil - performance.now();
        if (left <= 0) { lock.classList.remove('on'); stopTimer(); return; }
        lockNum.textContent = `${(left / 1000).toFixed(1)} s`;
      };
      stopTimer();
      tickLock();
      timer = setInterval(tickLock, 100);
    };

    const onTap = (e: PointerEvent): void => {
      const t = e.target;
      if (!(t instanceof HTMLButtonElement) || t.parentElement !== board) return;
      e.preventDefault();
      if (performance.now() < lockedUntil || t.disabled) return;
      if (Number(t.dataset['v']) !== next) { penalty(t); return; }
      t.disabled = true;
      t.classList.remove('hint');
      t.classList.add('done');
      ctx.buzz(15);
      next++;
      show();
      if (next > n) {
        nextNum.replaceChildren(iconEl('ok'));
        nextBox.classList.add('ok');
        tip.textContent = 'OTWARTE!';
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
