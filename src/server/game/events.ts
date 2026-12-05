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
  // --- NORMA: węgiel i ciepło (docs/PROJEKT.md §4)
  /** Minigierka w kopalni zaliczona: elf ma węgiel w rękach. */
  coal_mined: { pid: string; game: string; level: number; total: number };
  // --- PRZYKŁAD (do usunięcia razem ze stacją „skrzynka”)
  chest_opened: { pid: string; chest: string };
}

export type GameEventType = keyof GameEvents;
