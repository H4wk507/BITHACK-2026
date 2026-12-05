// INSPEKCJA: Komisarz pokazuje poszlaki z dzisiejszego dnia, gracze głosują na telefonach.
import { makeClues } from '../clues.js';

export default {
  id: 'inspekcja',
  title: 'INSPEKCJA',
  allowMove: false,
  allowAction: false,
  durationMs: (g) => g.balance.inspectSec * 1000,
  next: () => 'wynik',
  enter(g) {
    g.phase.data.clues = makeClues(g);
    for (const p of g.players.values()) p.vote = null;
    g.emit('clues', { clues: g.phase.data.clues.map((c) => c.text) });
  },
  choose(g, p, id) {
    const valid = id === 'none' || g.playersList().some((o) => o.id === id && o.id !== p.id);
    if (!valid) return 'invalid';
    p.vote = id;
    g.emit('vote', { pid: p.id, target: id });
    // Wszyscy podłączeni zagłosowali: kończymy wcześniej.
    if (g.playersList().every((o) => o.vote !== null || !o.connected)) g.phase.endsAt = Math.min(g.phase.endsAt, g.now() + 1200 / g.speed);
    return 'ok';
  },
  exit(g) { g.lastResult = resolveVotes(g); g.emit('verdict', g.lastResult); },
  phone(g, p) {
    const options = g.playersList().filter((o) => o.id !== p.id).map((o) => ({ id: o.id, label: o.nick, color: o.color }));
    options.push({ id: 'none', label: 'NIKOGO' });
    return { kind: 'choice', title: 'Kogo wydajesz?', text: 'Poszlaki są na ekranie gry.', options, selected: p.vote };
  },
  hostView(g) {
    const voters = g.playersList();
    return { clues: g.phase.data.clues.map((c) => c.text), voted: voters.filter((p) => p.vote !== null).map((p) => p.id), total: voters.length };
  },
};

/** Głosowanie: wydanie wymaga większości wszystkich graczy. Złodziej traci część worka, trafni głosujący zyskują. */
export function resolveVotes(g) {
  const B = g.balance;
  const all = g.playersList();
  const counts = {};
  for (const p of all) if (p.vote && p.vote !== 'none') counts[p.vote] = (counts[p.vote] ?? 0) + 1;
  const [topId, topVotes] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  const majority = Math.floor(all.length / 2) + 1;
  const result = { accusedId: null, accusedNick: null, guilty: false, lost: 0, votes: counts, majority, stashedToday: {} };
  for (const p of all) result.stashedToday[p.id] = p.dayStats.stashed ?? 0;
  if (!topId || topVotes < majority) { result.text = 'Brak większości. Nikt nie został wydany.'; return result; }
  const acc = g.byId(topId);
  result.accusedId = acc.id;
  result.accusedNick = acc.nick;
  const voters = all.filter((p) => p.vote === acc.id);
  if ((acc.dayStats.stashed ?? 0) > 0) {
    result.guilty = true;
    result.lost = Math.max(1, Math.floor(acc.sack * B.penaltySackShare));
    acc.sack = Math.max(0, acc.sack - result.lost);
    g.stat(acc, 'caught');
    for (const v of voters) v.sack += B.rightVoteBonus;
    result.text = `${acc.nick} kradł! Traci ${result.lost} z worka. Trafni donosiciele: +${B.rightVoteBonus}.`;
  } else {
    for (const v of voters) v.sack = Math.max(0, v.sack - B.wrongVotePenalty);
    result.text = `${acc.nick} był dziś uczciwy. Fałszywi donosiciele: -${B.wrongVotePenalty}.`;
  }
  return result;
}
