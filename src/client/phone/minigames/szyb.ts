// „Otwórz szyb”: tapnij liczby 1…N po kolei (szukanie wzrokiem).
// Pomyłka = kara 2 s (plansza zablokowana), postęp zostaje. Od poziomu 3 pęknięta liczba-wabik też daje karę.
// Decyzja: docs/decisions/design/2026-12-05-minigierki-z-decyzja.md
import type { MinigameDef } from './types.ts';

/** Liczba kafelków na poziom 1/2/3. */
const COUNT = [6, 8, 10] as const;
/** Siatka 3 kolumny × wiersze na poziom (więcej pól niż liczb = puste dziury). */
const ROWS = [3, 4, 4] as const;
const COLS = 3;
const PENALTY_MS = 2000;
const DECOY_FROM_LEVEL = 3;
/** Serwer odrzuca wynik szybszy niż balance.minigameMinMs (1,5 s); szybki gracz kończy poziom 1 w ~1,2 s, więc wynik czeka. */
const MIN_DONE_MS = 1600;

export const szyb: MinigameDef = {
  id: 'szyb',
  title: 'OTWÓRZ SZYB',
  mount(root, ctx) {
    const lvl = Math.min(3, Math.max(1, Math.round(ctx.level)));
    const n = COUNT[lvl - 1] ?? 6;
    const rows = ROWS[lvl - 1] ?? 3;
    root.innerHTML = '';

    const info = document.createElement('div');
    info.className = 'mg-info';
    const grid = document.createElement('div');
    grid.style.cssText = `position:absolute; inset:44px 10px 10px; display:grid; gap:10px;
      grid-template-columns:repeat(${COLS}, 1fr); grid-template-rows:repeat(${rows}, 1fr);`;
    const lock = document.createElement('div');
    lock.style.cssText = `position:absolute; inset:0; display:none; align-items:center; justify-content:center;
      background:rgba(20,13,6,.72); color:#ff7b72; font-size:40px; font-weight:bold; z-index:2;`;
    root.append(info, grid, lock);

    // Wartości kafelków: 1..n (+ wabik = kopia losowej liczby 2..n), rozrzucone po losowych polach siatki.
    const values: { v: number; decoy: boolean }[] = [];
    for (let v = 1; v <= n; v++) values.push({ v, decoy: false });
    if (lvl >= DECOY_FROM_LEVEL) values.push({ v: 2 + Math.floor(ctx.rng() * (n - 1)), decoy: true });
    const slots: number[] = [];
    for (let i = 0; i < COLS * rows; i++) slots.push(i);
    for (let i = slots.length - 1; i > 0; i--) {
      const j = Math.floor(ctx.rng() * (i + 1));
      const a = slots[i], b = slots[j];
      if (a === undefined || b === undefined) continue;
      slots[i] = b; slots[j] = a;
    }
    values.forEach((val, i) => {
      const slot = slots[i];
      if (slot === undefined) return;
      const b = document.createElement('button');
      b.textContent = String(val.v);
      b.dataset['v'] = String(val.v);
      if (val.decoy) b.dataset['decoy'] = '1';
      b.style.cssText = `font:inherit; font-size:34px; font-weight:bold; border:0; border-radius:12px; min-height:64px;
        background:#3a2a18; color:var(--ink); box-shadow:inset 0 -6px 0 rgba(0,0,0,.35); touch-action:none;
        grid-row:${Math.floor(slot / COLS) + 1}; grid-column:${(slot % COLS) + 1};`;
      // Pęknięcie: ukośna rysa przez kafelek (subtelna, ale widoczna, gdy się patrzy).
      if (val.decoy) b.style.backgroundImage = 'linear-gradient(60deg, transparent 47%, #140D06 48%, #140D06 52%, transparent 53%)';
      grid.append(b);
    });

    let next = 1;
    const startedAt = performance.now();
    let doneTimer: ReturnType<typeof setTimeout> | null = null;
    let lockedUntil = 0;
    let timer: ReturnType<typeof setInterval> | null = null;
    const showInfo = (): void => { info.textContent = `Następna: ${next} / ${n}`; };

    const stopTimer = (): void => { if (timer !== null) { clearInterval(timer); timer = null; } };
    const penalty = (): void => {
      lockedUntil = performance.now() + PENALTY_MS;
      ctx.buzz([80, 40, 80]);
      root.classList.remove('shake');
      void root.offsetWidth; // restart animacji
      root.classList.add('shake');
      lock.style.display = 'flex';
      const tickLock = (): void => {
        const left = lockedUntil - performance.now();
        if (left <= 0) { lock.style.display = 'none'; stopTimer(); return; }
        lock.textContent = `KARA ${(left / 1000).toFixed(1)} s`;
      };
      stopTimer();
      tickLock();
      timer = setInterval(tickLock, 100);
    };

    const onTap = (e: PointerEvent): void => {
      const t = e.target;
      if (!(t instanceof HTMLButtonElement) || t.parentElement !== grid) return;
      e.preventDefault();
      if (performance.now() < lockedUntil || t.disabled) return;
      if (t.dataset['decoy'] !== '1' && Number(t.dataset['v']) === next) {
        t.disabled = true;
        t.style.background = '#46a758';
        t.style.color = '#140D06';
        t.style.opacity = '.45';
        t.style.boxShadow = 'none';
        ctx.buzz(15);
        next++;
        if (next > n) {
          info.textContent = 'OTWARTE!';
          doneTimer = setTimeout(() => ctx.done(), Math.max(0, MIN_DONE_MS - (performance.now() - startedAt)));
          return;
        }
        showInfo();
        return;
      }
      penalty();
    };

    // #mgRoot jest wspólny dla wszystkich minigierek: klasa animacji nie może na nim zostać.
    const onShakeEnd = (): void => root.classList.remove('shake');
    root.addEventListener('animationend', onShakeEnd);
    grid.addEventListener('pointerdown', onTap);
    showInfo();
    return () => {
      grid.removeEventListener('pointerdown', onTap);
      root.removeEventListener('animationend', onShakeEnd);
      root.classList.remove('shake');
      stopTimer();
      if (doneTimer !== null) clearTimeout(doneTimer);
    };
  },
};
