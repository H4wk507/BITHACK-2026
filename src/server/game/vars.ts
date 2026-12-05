// Zmienne gry z typami: tu zespół dopisuje stan potrzebny mechanikom.
// - PlayerVars: stan jednego gracza (np. worek, wykopany węgiel, głos).
// - GameVars: stan wspólny (np. ciepło, stos, pogoda, ulepszenia).
// Każde pole MUSI mieć wartość domyślną w funkcji obok (silnik woła je na start partii).
// Liczby do strojenia NIE tutaj, tylko w balance.ts.

export interface PlayerVars {
  /** PRZYKŁAD: ile skrzynek otworzył gracz (stacja „skrzynka”). */
  chests: number;
  /** Ankieta po grze: id pytania → ocena 1–5. */
  survey: Record<string, number>;
}

export function defaultPlayerVars(): PlayerVars {
  return { chests: 0, survey: {} };
}

export interface GameVars {
  /** PRZYKŁAD: ile skrzynek otwarto w całej partii. */
  chestsOpened: number;
}

export function defaultGameVars(): GameVars {
  return { chestsOpened: 0 };
}
