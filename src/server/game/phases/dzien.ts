// Faza „dzien” (F1 + F2, docs/PROJEKT.md §5.1–5.2): 90 s pracy na mapie.
// Start dnia: numer dnia, pogoda dnia (weather.ts), pusty stos, cel dnia (PLAN i górna kreska) wg liczby elfów.
// Koniec dnia: rzeczy w rękach przepadają („zabiera Mikołaj”), kupka przy pakowalni zostaje.
// Ocena dnia (plan / ulepszenie / Premia) jest w fazie „wieczor” – czyta g.vars.dayPlan i g.vars.dayUpper.
import type { Game } from '../game.ts';
import { installHazards } from '../hazards.ts';
import type { PhaseDef } from '../types.ts';
import { startDayWeather } from '../weather.ts';
import { t, tDynamic } from '../../../shared/teksty.ts';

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
  title: t('fazy.dzien.tytul'),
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
    g.vars.dayUpperReached = false;
    for (const p of g.elves()) p.vars.stashedToday = 0;
    g.toast(t('fazy.dzien.komunikatStart', { dzien: g.round, dni: g.balance.days, plan }), 'info');
  },
  exit(g) {
    // Koniec dnia: Mikołaj zabiera wszystko, co elfy mają w rękach.
    for (const p of g.elves()) p.carry = null;
  },
  phone: (g, p) => g.defaultDpad(p, t('fazy.dzien.telefon.podpowiedz')),
  phoneInfo(g, p) {
    // Przedmiot bez tekstu w fazy.dzien.przedmioty → samo id.
    if (!p.carry) return t('fazy.dzien.telefon.infoPusteRece', { worek: p.vars.sack, stos: g.vars.stack, plan: g.vars.dayPlan });
    const przedmiot = tDynamic(`fazy.dzien.przedmioty.${p.carry}`, {}, p.carry);
    return t('fazy.dzien.telefon.infoNiesiesz', { przedmiot, worek: p.vars.sack, stos: g.vars.stack, plan: g.vars.dayPlan });
  },
  hud(g) {
    const { stack, dayPlan, dayUpper, heat } = g.vars;
    const last = isLastDay(g);
    const next = g.vars.upgradeQueue[0];
    // Nazwy ulepszeń są w jednym miejscu: fazy.wieczor.ulepszenia (wieczór je ogłasza).
    const reward = last ? t('fazy.dzien.hud.nagrodaPremia') : next ? tDynamic(`fazy.wieczor.ulepszenia.${next}`, {}, next) : null;
    return {
      subtitle: '',
      progress: t('fazy.dzien.hud.postep', { dzien: g.round, dni: g.balance.days }),
      meters: [
        {
          label: reward ? t('fazy.dzien.hud.celDniaZNagroda', { nagroda: reward }) : t('fazy.dzien.hud.celDnia'),
          value: stack,
          max: Math.max(dayUpper, stack, 1),
          text: t('fazy.dzien.hud.stanCelu', { stos: stack, norma: dayPlan }),
          marks: [
            { at: dayPlan, label: t('fazy.dzien.hud.kreskaPlan') },
            // Nagroda (ulepszenie / Premia) jest w nazwie miernika; kreska nazywa się zawsze „PONAD NORMĘ”.
            { at: dayUpper, label: t('fazy.dzien.hud.kreskaPonadNorme'), reached: g.vars.dayUpperReached },
          ],
          tone: stack >= dayPlan ? 'good' : 'neutral',
        },
        {
          label: t('fazy.dzien.hud.cieplo'),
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
