// WIGILIA (docs/PROJEKT.md §5.4): wynik partii, ujawnienie worków, ankieta na telefonach.
// - enter: dayResult 'fail' (któryś dzień poniżej planu) → „Lista niegrzecznych”: bez bonusów, przegrywają wszyscy.
//   Inaczej: Złoty Kilof (+przodownikPoints dla elfów z największym coalMined, remis = wszyscy, tylko gdy > 0)
//   i Premia Mikołaja (+premiaPoints dla każdego elfa, gdy ostatni dzień skończył się górną kreską: dayResult 'upper').
//   Potem match_end z rankingiem (podsumowanie partii w logs/summary-*.json).
// - bez limitu czasu: S na ekranie gry (skip) = nowa partia (lobby).
// - telefony elfów: 3 pytania ankiety 1–5 (zdarzenie survey po ostatnim), potem karta z wynikiem; Lud: karta z wynikiem.
import type { Game } from '../game.ts';
import type { PhaseDef, Player } from '../types.ts';
import { t, tl } from '../../../shared/teksty.ts';

const QUESTIONS = [
  { id: 'fun', text: t('fazy.wigilia.ankieta.zabawa') },
  { id: 'clear', text: t('fazy.wigilia.ankieta.zasady') },
  { id: 'again', text: t('fazy.wigilia.ankieta.jeszczeRaz') },
] as const;

const failed = (g: Game): boolean => g.vars.dayResult === 'fail';
const ranking = (g: Game): Player[] => [...g.elves()].sort((a, b) => b.score - a.score);
const nextQuestion = (p: Player) => QUESTIONS.find((q) => !(q.id in p.vars.survey));
/** Punkty z worka = wynik bez bonusów Wigilii (worek po karach z wieczoru). */
const sackPoints = (p: Player): number => p.score - p.vars.przodownikBonus - p.vars.premiaBonus;
const bonus = (n: number): string => (n > 0 ? t('fazy.wigilia.panel.bonus', { n }) : t('fazy.wigilia.panel.bonusBrak'));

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
    return { title: t('fazy.wigilia.telefon.porazkaTytul'), text: p.role === 'elf'
      ? t('fazy.wigilia.telefon.porazkaElf', { worek: p.vars.sack })
      : t('fazy.wigilia.telefon.porazkaLud') };
  }
  const top = ranking(g)[0];
  if (p.role !== 'elf') {
    const text = top ? t('fazy.wigilia.telefon.ludWygrywa', { nick: top.nick, pkt: top.score }) : t('fazy.wigilia.telefon.ludDzieki');
    return { title: t('fazy.wigilia.tytul'), text };
  }
  const place = ranking(g).findIndex((r) => r.id === p.id) + 1;
  const first = top !== undefined && p.score === top.score;
  return {
    title: first ? t('fazy.wigilia.telefon.tytulWygrales') : t('fazy.wigilia.tytul'),
    text: t('fazy.wigilia.telefon.wynikElfa', { miejsce: place, pkt: p.score }),
  };
}

export const wigilia = {
  id: 'wigilia',
  title: t('fazy.wigilia.tytul'),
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
      return { kind: 'choice', title: q.text, text: t('fazy.wigilia.ankieta.podpis', { nr: QUESTIONS.indexOf(q) + 1, z: QUESTIONS.length }),
               options: [1, 2, 3, 4, 5].map((n) => ({ id: String(n), label: String(n) })), selected: null, layout: 'row' };
    }
    return { kind: 'card', ...resultCard(g, p) };
  },
  phoneInfo: (_g, p) => (p.role === 'elf' ? t('fazy.wigilia.telefon.infoElf', { pkt: p.score }) : t('fazy.wigilia.telefon.infoLud')),
  ludPhone(g, p) {
    return { kind: 'card', ...resultCard(g, p) };
  },
  panel(g) {
    if (failed(g)) {
      return {
        title: t('fazy.wigilia.panel.porazkaTytul'),
        lines: tl('fazy.wigilia.panel.porazkaLinie'),
        rows: ranking(g).map((p) => ({ label: p.nick, value: t('fazy.wigilia.panel.porazkaWorek', { worek: p.vars.sack }), color: p.color })),
        footer: t('fazy.wigilia.panel.stopka'),
      };
    }
    return {
      title: t('fazy.wigilia.panel.tytul'),
      lines: tl('fazy.wigilia.panel.linie'),
      rows: ranking(g).map((p, i) => ({
        label: t('fazy.wigilia.panel.wierszGracz', { miejsce: i + 1, nick: p.nick }),
        value: t('fazy.wigilia.panel.wierszWynik', {
          worek: sackPoints(p), kilof: bonus(p.vars.przodownikBonus), premia: bonus(p.vars.premiaBonus), razem: p.score,
        }),
        color: p.color,
      })),
      footer: t('fazy.wigilia.panel.stopka'),
    };
  },
} satisfies PhaseDef;
