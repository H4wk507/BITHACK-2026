// WIGILIA (docs/PROJEKT.md §5.4): wynik partii, ujawnienie worków, ankieta na telefonach.
// - enter: dayResult 'fail' (któryś dzień poniżej planu) → „Lista niegrzecznych”: bez bonusów, przegrywają wszyscy.
//   Inaczej: Przodownik Pracy (+przodownikPoints dla elfów z największym coalMined, remis = wszyscy, tylko gdy > 0)
//   i Premia Mikołaja (+premiaPoints dla każdego elfa, gdy ostatni dzień skończył się górną kreską: dayResult 'upper').
//   Potem match_end z rankingiem (podsumowanie partii w logs/summary-*.json).
// - bez limitu czasu: S na ekranie gry (skip) = nowa partia (lobby).
// - telefony elfów: 3 pytania ankiety 1–5 (zdarzenie survey po ostatnim), potem karta z wynikiem; Lud: karta z wynikiem.
import type { Game } from '../game.ts';
import type { PhaseDef, Player } from '../types.ts';
import { plural } from '../util.ts';

const QUESTIONS = [
  { id: 'fun', text: 'Jak dobra była zabawa?' },
  { id: 'clear', text: 'Czy zasady były jasne?' },
  { id: 'again', text: 'Zagrałbyś jeszcze raz?' },
] as const;

const failed = (g: Game): boolean => g.vars.dayResult === 'fail';
const ranking = (g: Game): Player[] => [...g.elves()].sort((a, b) => b.score - a.score);
const nextQuestion = (p: Player) => QUESTIONS.find((q) => !(q.id in p.vars.survey));
/** Punkty z worka = wynik bez bonusów Wigilii (worek po karach z wieczoru). */
const sackPoints = (p: Player): number => p.score - p.vars.przodownikBonus - p.vars.premiaBonus;
const bonus = (n: number): string => (n > 0 ? `+${n}` : '–');

function awardBonuses(g: Game): void {
  const elves = g.elves();
  const best = Math.max(0, ...elves.map((p) => p.vars.coalMined));
  if (best > 0) {
    for (const p of elves) {
      if (p.vars.coalMined !== best) continue;
      p.vars.przodownikBonus = g.balance.przodownikPoints;
      g.addScore(p, g.balance.przodownikPoints, 'przodownik');
    }
  }
  if (g.vars.dayResult === 'upper' && g.round >= g.balance.days) {
    for (const p of elves) {
      p.vars.premiaBonus = g.balance.premiaPoints;
      g.addScore(p, g.balance.premiaPoints, 'premia');
    }
  }
}

function resultCard(g: Game, p: Player): { title: string; text: string } {
  if (failed(g)) {
    return { title: 'LISTA NIEGRZECZNYCH', text: p.role === 'elf'
      ? `Plan niewykonany – przegrywają wszyscy.\nTwój worek: ${plural(p.vars.sack, 'prezent', 'prezenty', 'prezentów')}.`
      : 'Plan niewykonany – elfy przegrywają wszyscy.\nDzięki za grę!' };
  }
  const top = ranking(g)[0];
  if (p.role !== 'elf') return { title: 'WIGILIA', text: top ? `Wygrywa ${top.nick} (${top.score} pkt).\nDzięki za grę!` : 'Dzięki za grę!' };
  const place = ranking(g).findIndex((r) => r.id === p.id) + 1;
  const first = top !== undefined && p.score === top.score;
  return { title: first ? 'WYGRAŁEŚ!' : 'WIGILIA', text: `Miejsce: ${place}. Punkty: ${p.score}.\nDzięki za ankietę!` };
}

export const wigilia = {
  id: 'wigilia',
  title: 'WIGILIA',
  allowMove: false,
  allowAction: false,
  durationMs: () => null,
  next: () => 'lobby',
  enter(g) {
    for (const p of g.elves()) { p.vars.przodownikBonus = 0; p.vars.premiaBonus = 0; }
    if (!failed(g)) awardBonuses(g);
    g.emit('match_end', {
      matchId: g.matchId ?? '-', seed: g.seed, result: failed(g) ? 'lista niegrzecznych' : 'wigilia',
      ranking: ranking(g).map((p) => ({ pid: p.id, nick: p.nick, color: p.color, score: p.score, isBot: p.isBot, stats: p.stats })),
    });
  },
  choose(g, p, id) {
    if (p.role !== 'elf') return 'locked';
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
    return { kind: 'card', ...resultCard(g, p) };
  },
  phoneInfo: (_g, p) => (p.role === 'elf' ? `Wigilia · twój wynik ${p.score}` : 'Lud'),
  ludPhone(g, p) {
    return { kind: 'card', ...resultCard(g, p) };
  },
  panel(g) {
    if (failed(g)) {
      return {
        title: 'PLAN NIEWYKONANY – Lista niegrzecznych',
        lines: ['Któryś dzień nie wykonał planu. Przegrywają wszyscy.', 'Worki (kto ile schował):'],
        rows: ranking(g).map((p) => ({ label: p.nick, value: plural(p.vars.sack, 'prezent', 'prezenty', 'prezentów'), color: p.color })),
        footer: 'S = nowa partia',
      };
    }
    return {
      title: 'WIGILIA – WYNIKI',
      lines: ['Worki ujawnione!', 'worek · Przodownik · Premia · razem'],
      rows: ranking(g).map((p, i) => ({
        label: `${i + 1}. ${p.nick}`,
        value: `${sackPoints(p)} · ${bonus(p.vars.przodownikBonus)} · ${bonus(p.vars.premiaBonus)} · ${p.score} pkt`,
        color: p.color,
      })),
      footer: 'S = nowa partia',
    };
  },
} satisfies PhaseDef;
