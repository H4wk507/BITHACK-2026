// ZAŚLEPKA (R1): stacja zarejestrowana, logikę dopisuje zadanie S6 z docs/PLAN-PRACY.md.
// Zasady: docs/PROJEKT.md §4. Wzór: stations/_template.ts i stations/skrzynka.ts.
import type { StationDef } from '../types.ts';

export const zaspa = {
  type: 'zaspa',
  label: () => null,
  action(g, p) { g.emit('blocked', { pid: p.id, reason: 'stacja w budowie (S6)' }); },
} satisfies StationDef;
