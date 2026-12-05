// Dziennik meczu: każde zdarzenie gry jako linia JSON w logs/match-<id>.jsonl,
// a po partii podsumowanie w logs/summary-<id>.json. Ostatnie zdarzenia trzymamy w pamięci dla /admin.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { log } from './log.js';

export function attachMatchLog(game) {
  let stream = null;
  let file = null;
  let startAt = 0;
  const recent = [];
  const QUIET = new Set(['positions']); // zapisywane do pliku, ale nie zaśmiecają podglądu w /admin

  game.bus.onAny((type, e) => {
    if (type === 'match_start') {
      stream?.end();
      file = path.join(config.logDir, `match-${e.matchId}.jsonl`);
      stream = fs.createWriteStream(file, { flags: 'a' });
      stream.on('error', (err) => log('error', 'mecz', 'zapis dziennika nieudany', { message: err.message }));
      startAt = e.at;
      recent.length = 0;
      log('info', 'mecz', `start ${e.matchId} (seed ${e.seed}, graczy ${e.players.length}, speed ${e.speed})`, { file });
    }
    const entry = { ms: e.at - startAt, ...e };
    delete entry.at;
    stream?.write(JSON.stringify(entry) + '\n');
    if (!QUIET.has(type)) { recent.push(entry); if (recent.length > 80) recent.shift(); }

    if (type === 'phase') log('info', 'mecz', `faza ${e.id}${e.day ? ` (dzień ${e.day})` : ''}`);
    if (type === 'verdict') log('info', 'mecz', `werdykt: ${e.text}`);
    if (type === 'survey') log('info', 'ankieta', `${e.nick}: zabawa ${e.fun}, jasność ${e.clear}, znowu ${e.again}`);
    if (type === 'match_end') writeSummary(e);
  });

  function writeSummary(e) {
    const summary = {
      matchId: e.matchId, seed: e.seed, planOk: e.planOk, stored: e.stored, planTarget: e.planTarget, durationS: Math.round((e.at - startAt) / 1000),
      players: e.ranking.map((r) => ({ nick: r.nick, bot: r.isBot, sack: r.sack, ...r.stats, idleS: Math.round(r.stats.idleMs / 1000) })),
    };
    const out = path.join(config.logDir, `summary-${e.matchId}.json`);
    fs.writeFile(out, JSON.stringify(summary, null, 2), (err) => { if (err) log('error', 'mecz', 'zapis podsumowania nieudany', { message: err.message }); });
    log('info', 'mecz', `koniec: plan ${e.planOk ? 'WYKONANY' : 'NIEWYKONANY'} (${e.stored}/${e.planTarget}); podsumowanie: ${out}`);
    for (const p of summary.players) log('info', 'mecz', `  ${p.nick.padEnd(12)} worek ${p.sack} · węgiel ${p.mined} · prezenty ${p.packed} · magazyn ${p.stored} · dacza ${p.stashed} · wpadki ${p.caught} · bezczynność ${p.idleS}s`);
  }

  return { recent, file: () => file };
}
