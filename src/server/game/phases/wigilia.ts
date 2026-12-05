// ZAŚLEPKA (R1): faza zarejestrowana, logikę dopisuje zadanie F5 z docs/PLAN-PRACY.md.
// Na razie nic do niej nie prowadzi (lobby → runda → koniec to przykład rdzenia).
// Zasady: docs/PROJEKT.md §3–6. Wzór: phases/_template.ts i phases/runda.ts.
import type { PhaseDef } from '../types.ts';

export const wigilia = {
  id: 'wigilia',
  title: 'WIGILIA',
  allowMove: false,
  allowAction: false,
  durationMs: () => null,
  next: () => 'lobby',
  phone: () => ({ kind: 'card', title: 'WIGILIA', text: 'Faza w budowie (F5).' }),
} satisfies PhaseDef;
