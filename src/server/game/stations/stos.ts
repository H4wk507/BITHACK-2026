// Stos Mikołaja (docs/PROJEKT.md §5.1): AKCJA z prezentem = +1 do celu dnia (g.vars.stack).
// Na TV sprite rośnie w 4 etapach (stos_0 … stos_3), progi w balance.stackStageFrom.
import { t } from '../../../shared/teksty.ts';
import type { StationDef } from '../types.ts';

/** Etap stosu 0–3 dla danej liczby prezentów. */
export function stackStage(stack: number, from: readonly number[]): number {
  return from.filter((n) => stack >= n).length;
}

export const stos = {
  type: 'stos',
  label: (_g, p) => (p.carry === 'gift' ? t('stacje.stos.przyciskNaStos') : null),
  action(g, p) {
    if (p.carry !== 'gift') return g.emit('blocked', { pid: p.id, reason: p.carry ? 'na stos tylko prezenty' : 'puste ręce' });
    p.carry = null;
    g.vars.stack++;
    g.stat(p, 'giftsStacked');
    g.emit('gift_stacked', { pid: p.id, stack: g.vars.stack });
  },
  overlay: (g) => ({ sprite: `stos_${stackStage(g.vars.stack, g.balance.stackStageFrom)}` }),
} satisfies StationDef;
