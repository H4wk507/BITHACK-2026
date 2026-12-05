// Dziennik meczu: każde zdarzenie gry jako linia JSON w logs/match-<id>.jsonl,
// po partii podsumowanie w logs/summary-<id>.json. Ostatnie zdarzenia w pamięci dla /admin.
import fs from 'node:fs';
import path from 'node:path';
import type { Game } from './game/game.ts';
import type { GameEvents } from './game/events.ts';
import { config } from './config.ts';
import { log } from './log.ts';

export interface MatchLogEntry { ms: number; type: string; round: number; phase: string; [k: string]: unknown }
const QUIET = new Set<string>(['positions']); // do pliku tak, do podglądu /admin nie
/** Zdarzenia tylko do szyny (np. każdy krok elfa): ani do pliku, ani do /admin. Pozycje i tak zapisuje 'positions' co sekundę. */
const BUS_ONLY = new Set<string>(['moved']);

export function attachMatchLog(game: Game): { recent: MatchLogEntry[]; file(): string | null } {
  let stream: fs.WriteStream | null = null;
  let file: string | null = null;
  let startAt = 0;
  const recent: MatchLogEntry[] = [];

  const close = (): void => { stream?.end(); stream = null; };

  game.bus.onAny(<K extends keyof GameEvents>(type: K, data: GameEvents[K]) => {
    if (BUS_ONLY.has(String(type))) return;
    const t = game.now();
    if (type === 'match_start') {
      close();
      const d = data as GameEvents['match_start'];
      file = path.join(config.logDir, `match-${d.matchId}.jsonl`);
      stream = fs.createWriteStream(file, { flags: 'a' });
      stream.on('error', (err) => log('error', 'mecz', 'zapis dziennika nieudany', { message: err.message }));
      startAt = t;
      recent.length = 0;
      log('info', 'mecz', `start ${d.matchId} (seed ${d.seed}, graczy ${d.players.length}, speed ${d.speed})`, { file });
    }
    const entry: MatchLogEntry = { ms: t - startAt, type: String(type), round: game.round, phase: game.phase.id, ...(data as object) };
    stream?.write(JSON.stringify(entry) + '\n');
    if (!QUIET.has(String(type))) { recent.push(entry); if (recent.length > 80) recent.shift(); }

    if (type === 'phase') log('info', 'mecz', `faza ${(data as GameEvents['phase']).id} (runda ${game.round})`);
    if (type === 'survey') log('info', 'ankieta', `${(data as GameEvents['survey']).nick}: ${JSON.stringify((data as GameEvents['survey']).answers)}`);
    if (type === 'match_end') { writeSummary(data as GameEvents['match_end'], t - startAt); }
    // Po końcu partii zdarzenia z lobby nie trafiają już do jej dziennika (ankieta tak, dlatego zamykamy przy wyjściu z końca).
    if (type === 'phase' && (data as GameEvents['phase']).id === 'lobby') close();
  });

  function writeSummary(e: GameEvents['match_end'], durationMs: number): void {
    const summary = { matchId: e.matchId, seed: e.seed, result: e.result, durationS: Math.round(durationMs / 1000), players: e.ranking };
    const out = path.join(config.logDir, `summary-${e.matchId}.json`);
    fs.writeFile(out, JSON.stringify(summary, null, 2), (err) => { if (err) log('error', 'mecz', 'zapis podsumowania nieudany', { message: err.message }); });
    log('info', 'mecz', `koniec: ${e.result}; podsumowanie: ${out}`);
    for (const p of e.ranking) log('info', 'mecz', `  ${p.nick.padEnd(12)} ${p.score} pkt · ${JSON.stringify(p.stats)}`);
  }

  return { recent, file: () => file };
}
