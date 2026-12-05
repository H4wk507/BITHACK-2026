// Zmienne gry z typami: tu zespół dopisuje stan potrzebny mechanikom.
// - PlayerVars: stan jednego gracza (np. worek, wykopany węgiel, głos).
// - GameVars: stan wspólny (np. ciepło, stos, pogoda, ulepszenia).
// Każde pole MUSI mieć wartość domyślną w funkcji obok (silnik woła je na start partii).
// Liczby do strojenia NIE tutaj, tylko w balance.ts.

import { BALANCE } from './balance.ts';

export interface PlayerVars {
  /** PRZYKŁAD: ile skrzynek otworzył gracz (stacja „skrzynka”). */
  chests: number;
  /** Worek elfa: prezenty schowane w daczy. */
  sack: number;
  /** Ile prezentów elf schował dziś do daczy (kara za głos na „czystego”, PROJEKT.md §5.3; zeruje faza wieczoru). */
  stashedToday: number;
  /** Węgiel wykopany w tej sesji (dla Przodownika Pracy). */
  coalMined: number;
  /** Głos na wieczornym zebraniu: id wybranego elfa lub null. */
  vote: string | null;
  /** Czy elf oddał głos tego wieczoru (vote = null + voted = NIKOGO); zeruje faza „wieczor” na wejściu. */
  voted: boolean;
  /** Głos Ludu na pogodę jutra (id z g.vars.weatherCards, null = brak głosu); zeruje faza „wieczor” na wejściu. */
  weatherVote: string | null;
  /** Ankieta po grze: id pytania → ocena 1–5. */
  survey: Record<string, number>;
  /** Identyfikator ostatnio zagranej minigierki (aby nie powtarzać). */
  lastMinigame: string | null;
  /** Wigilia: punkty z Przodownika Pracy dopisane temu elfowi (0 = brak; do tabeli wyników). */
  przodownikBonus: number;
  /** Wigilia: punkty z Premii Mikołaja dopisane temu elfowi (0 = brak; do tabeli wyników). */
  premiaBonus: number;
}

export function defaultPlayerVars(): PlayerVars {
  return {
    chests: 0,
    sack: 0,
    stashedToday: 0,
    coalMined: 0,
    vote: null,
    voted: false,
    weatherVote: null,
    survey: {},
    lastMinigame: null,
    przodownikBonus: 0,
    premiaBonus: 0,
  };
}

export interface GameVars {
  /** PRZYKŁAD: ile skrzynek otwarto w całej partii. */
  chestsOpened: number;
  /** Aktualne ciepło w kotłowni (0–100). */
  heat: number;
  /** Werdykt ostatniego wieczoru (null = jeszcze nie było); liczy faza „werdykt” na wejściu. losses: id elfa → ile stracił z worka. */
  verdict: { target: string | null; votes: number; needed: number; lostSack: number; penalized: string[]; losses: Record<string, number> } | null;
  /** Liczba prezentów na stosie (plan). */
  stack: number;
  /** Liczba prezentów w kupce przy pakowalni. */
  pile: number;
  /** Aktywne ulepszenia (mapa ulepszenie → poziom). */
  upgrades: Record<string, number>;
  /** Kolejka ulepszeń do odblokowania (pierwsze = następne). */
  upgradeQueue: string[];
  /** Ulepszenie odblokowane tego wieczoru (null = żadne); ustawia faza „wieczor”. */
  eveningUpgrade: string | null;
  /** Aktualna pogoda (zmienia się z dniem). */
  weather: string | null;
  /** Pogoda wybrana przez Lud na jutro. */
  nextWeather: string | null;
  /** Karty pogody na jutro pokazane Ludowi tego wieczoru ([] = brak wyboru); ustawia faza „wieczor”. */
  weatherCards: string[];
  /** Czas (timestamp), do którego pakowalnia jest zepsuta. */
  pakBrokenUntil: number | null;
  /** Czas (timestamp), do którego kopalnia jest zablokowana. */
  mineClosedUntil: number | null;
  /** Wynik dnia (sukces/porażka/nadwyżka). */
  dayResult: string | null;
  /** Cel dnia (PLAN) ustawiany przez fazę „dzien” na starcie dnia; czyta go faza „wieczor”. */
  dayPlan: number;
  /** Górna kreska dnia (ULEPSZENIE / Premia w dniu 4); ustawia „dzien”, czyta „wieczor”. */
  dayUpper: number;
  /** Odkopywanie zaspy: id zaspy → id elfa przy każdej AKCJI (długość = liczba AKCJI, licznik wspólny dla zaspy). */
  zaspaDigs: Record<string, string[]>;
  /** Pola jeziora pęknięte przez odwilż ([x, y]); zamarzają z powrotem na starcie następnego dnia (weather.ts). */
  crackedIce: [number, number][];
}

export function defaultGameVars(): GameVars {
  return {
    chestsOpened: 0,
    heat: BALANCE.heatStart,
    verdict: null,
    stack: 0,
    pile: 0,
    upgrades: {},
    upgradeQueue: ['piec', 'tasma', 'kilof'], // kolejność z PROJEKT.md §5.2
    eveningUpgrade: null,
    weather: null,
    nextWeather: null,
    weatherCards: [],
    pakBrokenUntil: null,
    mineClosedUntil: null,
    dayResult: null,
    dayPlan: 0,
    dayUpper: 0,
    zaspaDigs: {},
    crackedIce: [],
  };
}
