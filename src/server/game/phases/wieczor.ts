// ZAŚLEPKA (R1): faza zarejestrowana, logikę dopisuje zadanie F3 z docs/PLAN-PRACY.md.
// Na razie nic do niej nie prowadzi (lobby → runda → koniec to przykład rdzenia).
// Zasady: docs/PROJEKT.md §3–6. Wzór: phases/_template.ts i phases/runda.ts.
import type { PhaseDef } from '../types.ts';

export const wieczor = {
  id: 'wieczor',
  title: 'WIECZÓR',
  allowMove: false,
  allowAction: false,
  durationMs: () => null,
  next: () => 'lobby',
  phone: () => ({ kind: 'card', title: 'WIECZÓR', text: 'Faza w budowie (F3).' }),
} satisfies PhaseDef;
