// Faza „dzien” (F1 + F2, docs/PROJEKT.md §5.1–5.2): 90 s pracy na mapie.
// Start dnia: numer dnia, pogoda dnia (weather.ts), pusty stos, cel dnia (PLAN i górna kreska) wg liczby elfów.
// Koniec dnia: rzeczy w rękach przepadają („zabiera Komisarz”), kupka przy pakowalni zostaje.
// Ocena dnia (plan / ulepszenie / Premia) jest w fazie „wieczor” – czyta g.vars.dayPlan i g.vars.dayUpper.
import type { Game } from '../game.ts';
import { installHazards } from '../hazards.ts';
import type { ItemId } from '../ids.ts';
import type { PhaseDef } from '../types.ts';
import { startDayWeather } from '../weather.ts';

const ITEM_NAMES: Record<ItemId, string> = { coal: 'węgiel', gift: 'prezent' };
const UPGRADE_NAMES: Record<string, string> = { piec: 'lepszy piec', tasma: 'szybsza taśma', kilof: 'nowy kilof' };

/** Cel dnia: [plan, górna kreska] = goals[dzień] × goalScale[elfy], w górę (PROJEKT.md §5.2). */
function dayGoal(g: Game, day: number): [number, number] {
  const b = g.balance;
  const goals = b.goals[Math.min(Math.max(day, 1), b.goals.length) - 1] ?? [0, 0];
  // Liczba elfów przycięta do 2..4 (tyle ma goalScale).
  const elves = g.elves().length;
  const scale = elves <= 2 ? b.goalScale[2] : elves === 3 ? b.goalScale[3] : b.goalScale[4];
  return [Math.ceil(goals[0] * scale), Math.ceil(goals[1] * scale)];
}

const isLastDay = (g: Game): boolean => g.round >= g.balance.days;

export const dzien = {
  id: 'dzien',
  title: 'DZIEŃ',
  allowMove: true,
  allowAction: true,
  durationMs: (g) => g.balance.daySec * 1000,
  next: () => 'wieczor',
  enter(g) {
    // Utrudnienia dnia (B5): podpięcie raz na grę (idempotentne); plan dnia robi hazards.ts po zdarzeniu „phase”.
    installHazards(g);

    g.round++;
    // Pogoda dnia (B3): dzień 1 spokojny, potem wybór Ludu (g.vars.nextWeather) albo losowo.
    startDayWeather(g);
    g.vars.stack = 0;
    const [plan, upper] = dayGoal(g, g.round);
    g.vars.dayPlan = plan;
    g.vars.dayUpper = upper;
    for (const p of g.elves()) p.vars.stashedToday = 0;
    g.toast(`Dzień ${g.round}/${g.balance.days}. Plan: ${plan} prezentów na stos!`, 'info');
  },
  exit(g) {
    // Koniec dnia: Komisarz zabiera wszystko, co elfy mają w rękach.
    for (const p of g.elves()) p.carry = null;
  },
  phone: (g, p) => g.defaultDpad(p, 'Węgiel → kotłownia, prezent → stos. AKCJA przy budynku.'),
  phoneInfo(g, p) {
    const hands = p.carry ? `niesiesz: ${ITEM_NAMES[p.carry]}` : 'puste ręce';
    return `${hands} · worek ${p.vars.sack} · cel ${g.vars.stack}/${g.vars.dayPlan}`;
  },
  hud(g) {
    const { stack, dayPlan, dayUpper, heat } = g.vars;
    const last = isLastDay(g);
    const next = g.vars.upgradeQueue[0];
    const reward = last ? 'Premia Mikołaja' : next ? (UPGRADE_NAMES[next] ?? next) : null;
    return {
      subtitle: `DZIEŃ ${g.round}/${g.balance.days}`,
      meters: [
        {
          label: reward ? `CEL DNIA · górna kreska: ${reward}` : 'CEL DNIA',
          value: stack,
          max: Math.max(dayUpper, stack, 1),
          text: `${stack}/${dayPlan}`,
          marks: [{ at: dayPlan, label: 'PLAN' }, { at: dayUpper, label: last ? 'PREMIA' : 'ULEPSZENIE' }],
          tone: stack >= dayPlan ? 'good' : 'neutral',
        },
        {
          label: 'CIEPŁO',
          value: heat,
          max: g.balance.heatMax,
          text: `${Math.round(heat)}/${g.balance.heatMax}`,
          marks: [],
          tone: heat > 0 ? 'warm' : 'cold',
        },
      ],
    };
  },
} satisfies PhaseDef;
