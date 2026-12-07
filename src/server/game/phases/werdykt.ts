// WERDYKT (docs/PROJEKT.md §5.3, §9, §10): wynik głosowania z wieczoru, liczony raz na wejściu.
// - większość WSZYSTKICH podłączonych elfów: floor(n/2)+1 (2 elfy → 2, 3 → 2, 4 → 3); remis / za mało = nikt.
// - wydany oddaje cały worek (punkty z worka schodzą też z wyniku).
// - każdy, kto głosował na elfa, który dziś nic nie schował (stashedToday 0), traci wrongVotePenalty z worka
//   (nie poniżej 0) – niezależnie od tego, czy była większość.
// - głos: p.vars.vote (id elfa albo null = NIKOGO / brak głosu); ustawia go faza „wieczor”.
// - TV nie ujawnia worków (to robi Wigilia); kwotę straty widzi tylko sam zainteresowany na telefonie.
import type { Game } from '../game.ts';
import type { PhaseDef, Player } from '../types.ts';
import { t } from '../../../shared/teksty.ts';

type Verdict = NonNullable<Game['vars']['verdict']>;

/** Zabierz elfowi do `amount` z worka (i tyle samo punktów); zwraca, ile faktycznie zabrano. */
function takeFromSack(g: Game, p: Player, amount: number, reason: string): number {
  const lost = Math.min(Math.max(0, amount), p.vars.sack);
  if (lost <= 0) return 0;
  p.vars.sack -= lost;
  g.addScore(p, -lost, reason);
  return lost;
}

function computeVerdict(g: Game): Verdict {
  const voters = g.elves().filter((p) => p.connected);
  const needed = Math.floor(voters.length / 2) + 1;
  const counts = new Map<string, number>();
  for (const v of voters) {
    const t = v.vars.vote;
    if (t === null || t === v.id) continue;
    const target = g.byId(t);
    if (!target || target.role !== 'elf') continue;
    counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  let votes = 0;
  for (const c of counts.values()) votes = Math.max(votes, c);
  let target: string | null = null;
  // Większość jest jedna (needed > n/2), więc remis na szczycie nigdy jej nie osiąga.
  for (const [id, c] of counts) if (c >= needed) target = id;

  const losses: Record<string, number> = {};
  let lostSack = 0;
  const reported = target === null ? undefined : g.byId(target);
  if (reported) {
    lostSack = takeFromSack(g, reported, reported.vars.sack, 'werdykt');
    if (lostSack > 0) losses[reported.id] = lostSack;
  }
  const penalized: string[] = [];
  for (const v of voters) {
    const t = v.vars.vote;
    if (t === null || !counts.has(t)) continue;
    const target = g.byId(t);
    if (!target || target.vars.stashedToday !== 0) continue;
    penalized.push(v.id);
    const lost = takeFromSack(g, v, g.balance.wrongVotePenalty, 'zły głos');
    if (lost > 0) losses[v.id] = (losses[v.id] ?? 0) + lost;
  }
  return { target, votes, needed, lostSack, penalized, losses };
}

const nick = (g: Game, id: string | null): string => (id === null ? '' : g.byId(id)?.nick ?? '?');

export const werdykt: PhaseDef = {
  id: 'werdykt',
  title: t('fazy.werdykt.tytul'),
  allowMove: false,
  allowAction: false,
  durationMs: (g) => g.balance.verdictSec * 1000,
  next: (g) => (g.round < g.balance.days ? 'dzien' : 'wigilia'),
  enter(g) {
    const v = computeVerdict(g);
    g.vars.verdict = v;
    g.emit('verdict', { target: v.target, votes: v.votes, needed: v.needed, lostSack: v.lostSack, penalized: v.penalized });
  },
  phone(g, p) {
    const v = g.vars.verdict;
    if (!v) return { kind: 'card', title: t('fazy.werdykt.tytul'), text: t('fazy.werdykt.liczymy') };
    const parts: string[] = [];
    if (v.target === p.id) {
      parts.push(t('fazy.werdykt.telefon.tyWydany', { n: v.lostSack }));
    } else if (v.target === null) parts.push(t('fazy.werdykt.nikt'));
    else parts.push(t('fazy.werdykt.telefon.ktosWydany', { nick: nick(g, v.target) }));
    if (v.penalized.includes(p.id)) {
      const lost = v.target === p.id ? 0 : v.losses[p.id] ?? 0;
      parts.push(lost > 0
        ? t('fazy.werdykt.telefon.zlyGlosKara', { n: lost })
        : t('fazy.werdykt.telefon.zlyGlosPustyWorek'));
    }
    return { kind: 'card', title: v.target === p.id ? t('fazy.werdykt.telefon.tytulWydany') : t('fazy.werdykt.tytul'), text: parts.join(' ') };
  },
  phoneInfo(g, p) {
    if (p.role === 'lud') return t('fazy.werdykt.telefon.infoLud');
    const v = g.vars.verdict;
    if (v?.target === p.id) return t('fazy.werdykt.telefon.infoWydany', { worek: p.vars.sack });
    return t('fazy.werdykt.telefon.info', { worek: p.vars.sack });
  },
  ludPhone(g) {
    const v = g.vars.verdict;
    const text = !v || v.target === null ? t('fazy.werdykt.nikt') : t('fazy.werdykt.lud.wydany', { nick: nick(g, v.target) });
    return { kind: 'card', title: t('fazy.werdykt.tytul'), text };
  },
  panel(g) {
    const v = g.vars.verdict;
    const title = t('fazy.werdykt.panel.tytul', { dzien: g.round, dni: g.balance.days });
    if (!v) return { title, lines: [t('fazy.werdykt.liczymy')], rows: [], footer: '' };
    const reported = v.target === null ? undefined : g.byId(v.target);
    const lines = reported
      ? [t('fazy.werdykt.panel.wydany', { nick: reported.nick })]
      : [t('fazy.werdykt.panel.brakWiekszosci')];
    const rows: { label: string; value: string; color?: Player['color'] }[] = [
      { label: reported ? t('fazy.werdykt.panel.wierszGlosyNaWydanego') : t('fazy.werdykt.panel.wierszNajwiecejGlosow'), value: `${v.votes}/${v.needed}` },
    ];
    for (const id of v.penalized) {
      const p = g.byId(id);
      if (!p) continue;
      // Faktyczna strata (worek nie spada poniżej 0): pusty worek = „0”, a nie umowne −1.
      const lost = v.target === id ? 0 : v.losses[id] ?? 0;
      rows.push({ label: p.nick, value: lost > 0 ? t('fazy.werdykt.panel.zlyGlosKara', { n: lost }) : t('fazy.werdykt.panel.zlyGlosZero'), color: p.color });
    }
    const anyLost = v.penalized.some((id) => id !== v.target && (v.losses[id] ?? 0) > 0);
    const footer = !anyLost ? t('fazy.werdykt.panel.stopkaNiktNieStracil') : t('fazy.werdykt.panel.stopkaKara');
    return { title, lines, rows, footer };
  },
};
