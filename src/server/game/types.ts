// Kontrakty silnika: gracz, faza, stacja. Fazy i stacje to obiekty spełniające te interfejsy
// (szablony: phases/_template.ts, stations/_template.ts).
import type { ColorId, Dir, Role } from '../../shared/constants.ts';
import type { MapObject } from '../../shared/map.ts';
import type { LobbyView } from '../../shared/protocol.ts';
import type { Hud, ObjectOverlay, Panel, ScreenBody } from '../../shared/screens.ts';
import type { Game } from './game.ts';
import type { ItemId, PhaseId, StationType } from './ids.ts';
import type { PlayerVars } from './vars.ts';

export interface MinigameAttempt {
  attempt: string;
  game: string;
  level: number;
  seed: number;
  stationId: string;
  startedAt: number;
  /** Wynik przyszedł w czasie pauzy: zaliczamy go po wznowieniu. */
  doneWhilePaused?: boolean;
}

/** Statystyki gracza do podsumowania partii. Klucze dowolne (np. 'coalMined'), wartości liczbowe. */
export type Stats = Record<string, number>;

export interface Player {
  readonly id: string;
  readonly token: string;
  nick: string;
  color: ColorId;
  role: Role;
  /** Numer miejsca elfa (0..maxElves-1), np. do przydziału daczy. Lud: null. */
  slot: number | null;
  isBot: boolean;
  connected: boolean;
  disconnectedAt: number | null;
  rtt: number | null;
  // --- na mapie (tylko elfy)
  /** Pole, na którym stoi elf (logika gry: sąsiedztwo, stacje, zdarzenia) = floor(px, py). */
  x: number;
  y: number;
  /**
   * Pozycja ciągła środka elfa (pola, ułamki): pole (x, y) to [x, x+1) × [y, y+1), środek pola = x + 0,5.
   * Zmienia ją tylko rdzeń (takt ruchu). Kod, który ustawia x/y wprost (teleport, poślizg, testy), nie musi jej ruszać:
   * rdzeń dociąga elfa do środka nowego pola.
   */
  px: number;
  py: number;
  facing: Dir;
  carry: ItemId | null;
  /** Pasek nad głową 0..1 (np. postęp pracy) albo null. */
  progress: number | null;
  minigame: MinigameAttempt | null;
  // --- wynik
  score: number;
  stats: Stats;
  vars: PlayerVars;
  // --- czasy (ms zegara gry)
  lastMoveAt: number;
  lastActionAt: number;
  lastBumpAt: number;
  lastActiveAt: number;
}

export type ChooseResult = 'ok' | 'invalid' | 'locked';

export interface PhaseDef {
  readonly id: PhaseId;
  /** Napis na TV i telefonie, np. „DZIEŃ”. */
  readonly title: string;
  readonly allowMove: boolean;
  readonly allowAction: boolean;
  /** Czas trwania w ms (null = bez limitu, np. lobby). */
  durationMs(g: Game): number | null;
  /** Dokąd po upływie czasu albo pominięciu. */
  next(g: Game): PhaseId;
  enter?(g: Game): void;
  /** Co takt (dtMs = milisekundy gry od poprzedniego taktu). */
  tick?(g: Game, dtMs: number): void;
  exit?(g: Game): void;
  /** Wybór z telefonu (ekran 'choice') – elfa albo Ludu (sprawdź p.role). */
  choose?(g: Game, p: Player, id: string): ChooseResult;
  /** Ekran telefonu elfa. */
  phone(g: Game, p: Player): ScreenBody;
  /** Ekran telefonu Ludu (domyślnie: „Patrz na ekran gry”). */
  ludPhone?(g: Game, p: Player): ScreenBody;
  /** Druga linia nagłówka telefonu (domyślnie: co niesiesz i punkty). */
  phoneInfo?(g: Game, p: Player): string;
  /** HUD na TV (domyślnie: tylko nazwa fazy i czas). */
  hud?(g: Game): Hud;
  /** Panel na środku TV (null = brak, widać mapę). */
  panel?(g: Game): Panel | null;
  /** Poczekalnia na TV: wolne miejsca i start (tylko faza lobby). */
  lobby?(g: Game): LobbyView;
}

export interface StationDef {
  readonly type: StationType;
  /** Podpis AKCJI na telefonie, gdy elf stoi obok (null = AKCJA nic tu nie robi). */
  label(g: Game, p: Player, obj: MapObject): string | null;
  /** AKCJA przy stacji. Może od razu coś dać albo uruchomić minigierkę (g.startMinigame). */
  action(g: Game, p: Player, obj: MapObject): void;
  /** Minigierka ukończona i zweryfikowana przez serwer (czas, odległość, faza). */
  minigameDone?(g: Game, p: Player, obj: MapObject): void;
  /** Co takt w fazach z allowAction (np. spadek ciepła, automat). */
  tick?(g: Game, obj: MapObject, dtMs: number): void;
  /** Nakładka na TV: pasek, plakietka, kupka, inny sprite. */
  overlay?(g: Game, obj: MapObject): Omit<ObjectOverlay, 'id'> | null;
}
