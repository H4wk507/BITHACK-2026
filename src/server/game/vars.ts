// Zmienne gry z typami: tu zespół dopisuje stan potrzebny mechanikom.
// - PlayerVars: stan jednego gracza (np. worek, wykopany węgiel, głos).
// - GameVars: stan wspólny (np. ciepło, stos, pogoda, ulepszenia).
// Każde pole MUSI mieć wartość domyślną w funkcji obok (silnik woła je na start partii).
// Liczby do strojenia NIE tutaj, tylko w balance.ts.

import { BALANCE } from './balance.ts';

export interface PlayerVars {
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
  /** Kradzież ze stosu: ile AKCJI z rzędu przy stosie z pustymi rękami (balance.stealTaps = kradzież). */
  stealTaps: number;
  /** Czas (g.now) ostatniej takiej AKCJI; przerwa dłuższa niż balance.stealTapWindowMs zeruje licznik. */
  stealTapAt: number;
}

export function defaultPlayerVars(): PlayerVars {
  return {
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
    stealTaps: 0,
    stealTapAt: 0,
  };
}

export interface GameVars {
  /** Aktualne ciepło w kotłowni (0–100). */
  heat: number;
  /** Werdykt ostatniego wieczoru (null = jeszcze nie było); liczy faza „werdykt” na wejściu. losses: id elfa → ile stracił z worka. */
  verdict: { target: string | null; votes: number; needed: number; lostSack: number; penalized: string[]; losses: Record<string, number> } | null;
  /** Liczba prezentów na stosie (plan). */
  stack: number;
  /** Liczba prezentów w kupce przy pakowalni. */
  pile: number;
  /** Pakowalnia: ms pracy taśmy od ostatniego prezentu (prezent co packIntervalMs). */
  packTimerMs: number;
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
  /** Utrudnienia zaplanowane na dziś (hazards.ts): id z HAZARD_IDS + sekunda dnia (czas gry), w której ruszają. */
  hazardPlan: { hazard: string; atSec: number }[];
  /** Utrudnienia trwające teraz (id z HAZARD_IDS); hazards.ts kończy je i czyści na koniec dnia. */
  hazardActive: string[];
  /** Id zasp postawionych przez dzisiejsze utrudnienie „zaspa” (jeszcze nieodkopanych). */
  hazardZaspy: string[];
  /** Pola ślizgawicy ([x, y]) – przechodnie; wejście = poślizg (hazards.ts). */
  slizgawica: [number, number][];
  /** Wynik dnia (sukces/porażka/nadwyżka). */
  dayResult: string | null;
  /** Cel dnia (PLAN) ustawiany przez fazę „dzien” na starcie dnia; czyta go faza „wieczor”. */
  dayPlan: number;
  /** Górna kreska dnia (ULEPSZENIE / Premia w dniu 4); ustawia „dzien”, czyta „wieczor”. */
  dayUpper: number;
  /** Stos doszedł dziś do górnej kreski („ponad normę”); raz na dzień – kradzież go nie cofa (fanfara na TV gra raz). */
  dayUpperReached: boolean;
  /** Odkopywanie zaspy: id zaspy → id elfa przy każdej AKCJI (długość = liczba AKCJI, licznik wspólny dla zaspy). */
  zaspaDigs: Record<string, string[]>;
  /** Pola jeziora pęknięte przez odwilż ([x, y]); zamarzają z powrotem na starcie następnego dnia (weather.ts). */
  crackedIce: [number, number][];
}

export function defaultGameVars(): GameVars {
  return {
    heat: BALANCE.heatStart,
    verdict: null,
    stack: 0,
    pile: 0,
    packTimerMs: 0,
    upgrades: {},
    upgradeQueue: ['piec', 'tasma', 'kilof'], // kolejność z PROJEKT.md §5.2
    eveningUpgrade: null,
    weather: null,
    nextWeather: null,
    weatherCards: [],
    pakBrokenUntil: null,
    mineClosedUntil: null,
    hazardPlan: [],
    hazardActive: [],
    hazardZaspy: [],
    slizgawica: [],
    dayResult: null,
    dayPlan: 0,
    dayUpper: 0,
    dayUpperReached: false,
    zaspaDigs: {},
    crackedIce: [],
  };
}
