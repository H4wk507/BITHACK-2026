// Animacje sprite'ów: PNG to poziomy pasek `frames` klatek tej samej szerokości (anchor liczony w jednej klatce).
// Bez DOM-u – czyste funkcje, testowane w test/ekran.test.ts i używane przez assets.ts, render.ts i /podglad.

/** Domyślna prędkość animacji, gdy manifest nie podaje `fps`. */
export const DEFAULT_FPS = 6;

export type StripLayout = { ok: true; frames: number; fw: number } | { ok: false; error: string };

/** Podział paska o szerokości `width` na `frames` klatek. Szerokość niepodzielna przez liczbę klatek = błąd (źle wyeksportowany arkusz). */
export function stripLayout(width: number, frames = 1): StripLayout {
  if (!Number.isInteger(frames) || frames < 1) return { ok: false, error: `frames musi być liczbą całkowitą ≥ 1 (jest ${frames})` };
  if (width % frames !== 0) return { ok: false, error: `szerokość ${width} px nie dzieli się przez ${frames} klatek (reszta ${width % frames} px)` };
  return { ok: true, frames, fw: width / frames };
}

/**
 * Numer klatki w chwili `nowMs` (pętla). `phase` = przesunięcie w klatkach (np. z id obiektu), żeby takie same budynki
 * nie mrugały razem. Tylko arytmetyka – wołane w pętli rysowania.
 */
export function frameAt(nowMs: number, frames: number, fps = DEFAULT_FPS, phase = 0): number {
  if (frames <= 1 || fps <= 0) return 0;
  const f = Math.floor((nowMs / 1000) * fps + phase) % frames;
  return f < 0 ? f + frames : f;
}

/** Stałe przesunięcie fazy (0..1) z napisu, np. id obiektu na mapie: FNV-1a, bez alokacji. */
export function phaseOf(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return ((h >>> 0) % 1000) / 1000;
}
