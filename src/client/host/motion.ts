// Animacje planszy (ozdoba: spadający śnieg, migotanie sprite'ów, odłamki) – wyłączane systemowym „ogranicz ruch”
// (prefers-reduced-motion) albo ustawieniem „animacje planszy” w pasku bocznym TV (słabszy laptop, rzutnik).
// Sygnały w grze (plakietka kopiącego elfa, budzik) zostają – decydują o tym render.ts i host.html.
const KEY = 'norma.animacje';
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

function read(): boolean {
  try { return localStorage.getItem(KEY) !== '0'; } catch { return true; }
}
let on = read();

/** Zamiennik `matchMedia('(prefers-reduced-motion: reduce)')` dla planszy: `matches` = animacje wyłączone (system albo ustawienie). */
export const boardMotion = { get matches(): boolean { return reduced.matches || !on; } };

export const boardAnimOn = (): boolean => on;
export function setBoardAnim(value: boolean): void {
  on = value;
  try { localStorage.setItem(KEY, value ? '1' : '0'); } catch { /* prywatne okno – trudno */ }
}
