// Stos Mikołaja (docs/PROJEKT.md §5.1): AKCJA z prezentem = +1 do celu dnia (g.vars.stack).
// Kradzież (decyzja docs/decisions/design/2026-12-07-kradziez-ze-stosu.md): z pustymi rękami AKCJA ×3 w krótkim odstępie
// zdejmuje prezent ze stosu do rąk. Na TV bez komunikatu i dźwięku – kradzież widać tylko wzrokiem.
// Na TV sprite rośnie w 4 etapach (stos_0 … stos_3), progi w balance.stackStageFrom.
import { t } from '../../../shared/teksty.ts';
import type { Game } from '../game.ts';
import type { Player, StationDef } from '../types.ts';

/** Ile AKCJI kradzieży elf już zrobił (0, gdy przerwa była za długa). */
function stealTaps(g: Game, p: Player): number {
  return g.now() - p.vars.stealTapAt <= g.balance.stealTapWindowMs ? p.vars.stealTaps : 0;
}

/** Etap stosu 0–3 dla danej liczby prezentów. */
export function stackStage(stack: number, from: readonly number[]): number {
  return from.filter((n) => stack >= n).length;
}

export const stos = {
  type: 'stos',
  label(g, p) {
    if (p.carry === 'gift') return t('stacje.stos.przyciskNaStos');
    if (!p.carry && g.vars.stack > 0) return t('stacje.stos.przyciskUkradnij', { n: stealTaps(g, p), max: g.balance.stealTaps });
    return null;
  },
  action(g, p) {
    if (p.carry === 'gift') {
      p.carry = null;
      g.vars.stack++;
      g.stat(p, 'giftsStacked');
      g.emit('gift_stacked', { pid: p.id, stack: g.vars.stack });
      if (!g.vars.dayUpperReached && g.vars.dayUpper > 0 && g.vars.stack >= g.vars.dayUpper) {
        g.vars.dayUpperReached = true;
        g.emit('upper_reached', { stack: g.vars.stack, upper: g.vars.dayUpper });
      }
      return;
    }
    if (p.carry) return g.emit('blocked', { pid: p.id, reason: 'na stos tylko prezenty' });
    if (g.vars.stack <= 0) return g.emit('blocked', { pid: p.id, reason: 'stos pusty – nie ma czego ukraść' });
    p.vars.stealTaps = stealTaps(g, p) + 1;
    p.vars.stealTapAt = g.now();
    if (p.vars.stealTaps < g.balance.stealTaps) return;
    p.vars.stealTaps = 0;
    g.vars.stack--;
    p.carry = 'gift';
    g.stat(p, 'giftsStolen');
    g.emit('gift_stolen', { pid: p.id, stack: g.vars.stack });
  },
  overlay: (g) => ({ sprite: `stos_${stackStage(g.vars.stack, g.balance.stackStageFrom)}` }),
} satisfies StationDef;
