// WIECZÓR (docs/PROJEKT.md §5.2–5.3): ocena dnia + głosowanie „Kogo wydajesz?”.
// - enter: stos vs PLAN (g.vars.dayPlan) i górna kreska (g.vars.dayUpper), oba ustawia faza „dzien”.
//   Poniżej planu → dayResult 'fail', krótki panel i od razu Wigilia (Lista niegrzecznych).
//   Górna kreska → następne ulepszenie z kolejki; w ostatnim dniu zamiast tego Premia (wypłaca ją Wigilia: dayResult 'upper').
// - głosowanie: każdy elf wybiera innego elfa albo NIKOGO (p.vars.vote, null = NIKOGO), może zmieniać zdanie;
//   koniec przed czasem, gdy zagłosowali wszyscy podłączeni elfowie. Werdykt liczy faza „werdykt”.
// - Lud: wybór pogody to zadanie B4 (na razie karta).
import type { Game } from '../game.ts';
import type { PhaseDef, Player } from '../types.ts';

const NIKOGO = 'nikogo';

const failed = (g: Game): boolean => g.vars.stack < g.vars.dayPlan;
const voters = (g: Game): Player[] => g.elves().filter((p) => p.connected);
const votedCount = (g: Game): number => voters(g).filter((p) => p.vars.voted).length;

function evaluate(g: Game): void {
  const { stack, dayPlan: plan, dayUpper: upper } = g.vars;
  const day = g.round;
  g.vars.eveningUpgrade = null;
  let result: 'fail' | 'plan' | 'upper';
  if (stack < plan) result = 'fail';
  else if (upper > 0 && stack >= upper) result = 'upper';
  else result = 'plan';
  g.vars.dayResult = result;
  g.emit('day_result', { day, stack, plan, upper, result });
  if (result === 'upper' && day < g.balance.days) {
    const upgrade = g.vars.upgradeQueue.shift();
    if (upgrade !== undefined) {
      g.vars.upgrades[upgrade] = 1;
      g.vars.eveningUpgrade = upgrade;
      g.emit('upgrade_unlocked', { upgrade, day });
    }
  }
}

/** Wszyscy podłączeni elfowie zagłosowali → koniec wieczoru przed czasem. */
function endIfAllVoted(g: Game): void {
  if (g.phase.id !== 'wieczor' || failed(g)) return;
  const v = voters(g);
  if (v.length > 0 && v.every((p) => p.vars.voted)) g.go(wieczor.next(g));
}

const UPGRADE_NAMES: Record<string, string> = { piec: 'lepszy piec', tasma: 'szybsza taśma', kilof: 'nowy kilof' };

function resultLine(g: Game): string {
  switch (g.vars.dayResult) {
    case 'fail': return 'PLAN NIEWYKONANY! Przegrywają wszyscy.';
    case 'upper': {
      if (g.vars.eveningUpgrade) return `Górna kreska! Ulepszenie: ${UPGRADE_NAMES[g.vars.eveningUpgrade] ?? g.vars.eveningUpgrade}.`;
      return g.round >= g.balance.days ? 'Górna kreska! Premia Mikołaja dla każdego elfa.' : 'Górna kreska!';
    }
    default: return 'Plan wykonany.';
  }
}

export const wieczor: PhaseDef = {
  id: 'wieczor',
  title: 'WIECZÓR',
  allowMove: false,
  allowAction: false,
  // Liczone przed enter(): porażka = krótki panel z wynikiem, bez głosowania.
  durationMs: (g) => (failed(g) ? g.balance.eveningFailSec : g.balance.eveningSec) * 1000,
  next: (g) => (g.vars.dayResult === 'fail' ? 'wigilia' : 'werdykt'),
  enter(g) {
    for (const p of g.elves()) { p.vars.vote = null; p.vars.voted = false; }
    evaluate(g);
  },
  tick(g) { endIfAllVoted(g); },
  choose(g, p, id) {
    if (p.role !== 'elf' || g.vars.dayResult === 'fail') return 'locked';
    let target: string | null;
    if (id === NIKOGO) target = null;
    else {
      const t = g.byId(id);
      if (!t || t.role !== 'elf' || t.id === p.id) return 'invalid';
      target = t.id;
    }
    p.vars.vote = target;
    p.vars.voted = true;
    g.emit('vote', { pid: p.id, target });
    endIfAllVoted(g);
    return 'ok';
  },
  phone(g, p) {
    if (g.vars.dayResult === 'fail') return { kind: 'card', title: 'PLAN NIEWYKONANY', text: 'Stos za niski. Komisarz jest niezadowolony…' };
    const options = [
      ...g.elves().filter((e) => e.id !== p.id).map((e) => ({ id: e.id, label: e.nick, color: e.color })),
      { id: NIKOGO, label: 'NIKOGO' },
    ];
    return {
      kind: 'choice', title: 'Kogo wydajesz?', text: 'Możesz zmienić zdanie do końca wieczoru.',
      options, selected: p.vars.voted ? (p.vars.vote ?? NIKOGO) : null, layout: 'list',
    };
  },
  ludPhone: () => ({ kind: 'card', title: 'WIECZÓR', text: 'Wybór pogody wkrótce. Patrz na ekran gry.' }),
  panel(g) {
    const fail = g.vars.dayResult === 'fail';
    return {
      title: `WIECZÓR · DZIEŃ ${g.round}/${g.balance.days}`,
      lines: [resultLine(g)],
      rows: [
        { label: 'Stos', value: String(g.vars.stack) },
        { label: 'Plan', value: String(g.vars.dayPlan) },
        { label: 'Górna kreska', value: String(g.vars.dayUpper) },
      ],
      footer: fail ? '' : `Głosy: ${votedCount(g)}/${voters(g).length}`,
    };
  },
};
