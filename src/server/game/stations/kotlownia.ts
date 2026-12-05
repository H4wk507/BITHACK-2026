// ZAŚLEPKA (R1): stacja zarejestrowana, logikę dopisuje zadanie S1 z docs/PLAN-PRACY.md.
// Zasady: docs/PROJEKT.md §4. Wzór: stations/_template.ts i stations/skrzynka.ts.
import type { StationDef } from '../types.ts';

export const kotlownia = {
  type: 'kotlownia',
  label: () => null,
  action(g, p) { g.emit('blocked', { pid: p.id, reason: 'stacja w budowie (S1)' }); },
} satisfies StationDef;
