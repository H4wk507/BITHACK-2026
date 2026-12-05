// KONIEC: ranking, podsumowanie partii (match_end → logs/summary-*.json), ankieta na telefonach.
import type { Game } from '../game.ts';
import type { PhaseDef, Player } from '../types.ts';

const QUESTIONS = [
  { id: 'fun', text: 'Jak dobra była zabawa?' },
  { id: 'clear', text: 'Czy zasady były jasne?' },
  { id: 'again', text: 'Zagrałbyś jeszcze raz?' },
] as const;

const ranking = (g: Game): Player[] => [...g.elves()].sort((a, b) => b.score - a.score);
const nextQuestion = (p: Player) => QUESTIONS.find((q) => !(q.id in p.vars.survey));

export const koniec: PhaseDef = {
  id: 'koniec',
  title: 'KONIEC',
  allowMove: false,
  allowAction: false,
  durationMs: () => null,
  next: () => 'lobby',
  enter(g) {
    g.emit('match_end', {
      matchId: g.matchId ?? '-', seed: g.seed, result: 'koniec przykładowej partii',
      ranking: ranking(g).map((p) => ({ pid: p.id, nick: p.nick, color: p.color, score: p.score, isBot: p.isBot, stats: p.stats })),
    });
  },
  choose(g, p, id) {
    const q = nextQuestion(p);
    const v = Number(id);
    if (!q || !Number.isInteger(v) || v < 1 || v > 5) return 'invalid';
    p.vars.survey[q.id] = v;
    if (!nextQuestion(p)) g.emit('survey', { pid: p.id, nick: p.nick, answers: { ...p.vars.survey } });
    return 'ok';
  },
  phone(g, p) {
    const q = p.isBot ? undefined : nextQuestion(p);
    if (q) {
      return { kind: 'choice', title: q.text, text: `Pytanie ${QUESTIONS.indexOf(q) + 1}/${QUESTIONS.length} · 1 = słabo, 5 = super`,
               options: [1, 2, 3, 4, 5].map((n) => ({ id: String(n), label: String(n) })), selected: null, layout: 'row' };
    }
    const place = ranking(g).findIndex((r) => r.id === p.id) + 1;
    return { kind: 'card', title: place === 1 ? 'WYGRAŁEŚ!' : 'KONIEC', text: `Miejsce: ${place}. Punkty: ${p.score}.\nDzięki za ankietę!` };
  },
  panel(g) {
    return {
      title: 'KONIEC PARTII',
      lines: ['Wyniki:'],
      rows: ranking(g).map((p, i) => ({ label: `${i + 1}. ${p.nick}`, value: `${p.score} pkt`, color: p.color })),
      footer: 'S = nowa partia',
    };
  },
};
