// Mapa zdarzeń gry: nazwa → dane. Każde zdarzenie trafia do dziennika meczu (logs/match-*.jsonl).
// Nowe zdarzenie dopisz TUTAJ (typ danych), a potem emituj przez g.emit('nazwa', {...}).
import type { ColorId, Role } from '../../shared/constants.ts';

export interface GameEvents {
  // --- gracze
  join: { pid: string; nick: string; color: ColorId; role: Role; isBot: boolean };
  profile: { pid: string; nick: string; color: ColorId };
  disconnect: { pid: string };
  reconnect: { pid: string };
  // --- przebieg
  phase: { id: string; round: number; durationMs: number | null };
  match_start: { matchId: string; seed: number; speed: number; players: { pid: string; nick: string; color: ColorId; role: Role; isBot: boolean; slot: number | null }[] };
  match_end: { matchId: string; seed: number; ranking: { pid: string; nick: string; color: ColorId; score: number; isBot: boolean; stats: Record<string, number> }[]; result: string };
  pause: Record<string, never>;
  resume: Record<string, never>;
  reset: Record<string, never>;
  // --- akcje
  action: { pid: string; station: string | null };
  blocked: { pid: string; reason: string };
  score: { pid: string; delta: number; reason: string };
  positions: { p: [string, number, number][] };
  toast: { text: string };
  // --- mapa w trakcie gry (g.addObject / g.removeObject)
  object_added: { id: string; type: string; x: number; y: number; w: number; h: number };
  object_removed: { id: string };
  // --- minigierki
  minigame_start: { pid: string; game: string; level: number; attempt: string; station: string };
  minigame_done: { pid: string; game: string; ms: number; station: string };
  minigame_cancel: { pid: string; reason: string };
  minigame_rejected: { pid: string; reason: string };
  // --- ankieta i debug
  survey: { pid: string; nick: string; answers: Record<string, number> };
  admin: { cmd: string };
  /** Zaspa odkopana i usunięta z mapy; by = elfowie, którzy przy niej kopali (bez powtórzeń). */
  zaspa_cleared: { id: string; by: string[] };
  // --- NORMA: węgiel i ciepło (docs/PROJEKT.md §4)
  /** Minigierka w kopalni zaliczona: elf ma węgiel w rękach. */
  coal_mined: { pid: string; game: string; level: number; total: number };
  /** Węgiel wrzucony do kotłowni. */
  coal_delivered: { pid: string; heat: number };
  // --- NORMA: prezenty
  /** Pakowalnia wyrzuciła prezent na kupkę. */
  gift_spawned: { pile: number };
  /** Elf podniósł prezent z kupki. */
  gift_picked: { pid: string; pile: number };
  /** Prezent na Stosie Mikołaja (cel dnia). */
  gift_stacked: { pid: string; stack: number };
  /** Prezent ukradziony ze Stosu (AKCJA ×3 z pustymi rękami); na TV bez śladu – widać tylko elfa z prezentem. */
  gift_stolen: { pid: string; stack: number };
  /** Stos pierwszy raz tego dnia doszedł do górnej kreski („ponad normę”). */
  upper_reached: { stack: number; upper: number };
  /** Prezent schowany do własnej daczy (worek = punkty). */
  gift_stashed: { pid: string; sack: number };
  // --- NORMA: dzień, ulepszenia, wieczór
  /** Ocena dnia: stos vs plan i górna kreska. */
  day_result: { day: number; stack: number; plan: number; upper: number; result: 'fail' | 'plan' | 'upper' };
  /** Odblokowane ulepszenie (id z UPGRADE_IDS w ids.ts). */
  upgrade_unlocked: { upgrade: string; day: number };
  /** Głos elfa wieczorem (target null = NIKOGO). */
  vote: { pid: string; target: string | null };
  /** Werdykt: wydany elf (null = brak większości), ile stracił, kto dostał karę za zły głos. */
  verdict: { target: string | null; votes: number; needed: number; lostSack: number; penalized: string[] };
  // --- NORMA: pogoda i utrudnienia (id z WEATHER_IDS / HAZARD_IDS w ids.ts)
  /** Pogoda ustalona na dzień (null = spokojnie; by: kto wybrał; cracked: ile pól jeziora pękło przy odwilży, weather.ts). */
  weather_set: { day: number; weather: string | null; by: 'lud' | 'los'; cracked: number };
  /** Głos Ludu wieczorem na pogodę jutra (id z WEATHER_IDS). */
  weather_vote: { pid: string; weather: string };
  hazard_start: { hazard: string; until: number | null; tiles: [number, number][] };
  hazard_end: { hazard: string };
  // --- ruch (dla ślizgawicy); tylko szyna, NIE trafia do dziennika meczu (BUS_ONLY w src/server/matchlog.ts)
  moved: { pid: string; x: number; y: number };
}

export type GameEventType = keyof GameEvents;
