// SZABLON NOWEJ FAZY.
// 1. Skopiuj jako phases/<id>.ts i zmień nazwę eksportu.
// 2. Dopisz id do PHASE_IDS w ids.ts i wpis w phases/index.ts.
// 3. Ustaw `next` w fazie poprzedzającej, żeby prowadziła tutaj.
// 4. Test w test/engine.test.ts albo test/<obszar>.test.ts.
import type { PhaseDef } from '../types.ts';

export const template = {
  // @ts-expect-error – 'moja_faza' nie istnieje w PHASE_IDS; po skopiowaniu ustaw prawdziwe id
  id: 'moja_faza',
  title: 'MOJA FAZA',
  allowMove: false,
  allowAction: false,
  durationMs: () => 20_000,
  next: () => 'lobby',
  enter(g) { g.toast('Zaczyna się moja faza!'); },
  choose(g, p, id) { void g; void p; void id; return 'ok'; },
  phone: () => ({ kind: 'card', title: 'MOJA FAZA', text: 'Patrz na ekran gry.' }),
  panel: () => ({ title: 'MOJA FAZA', lines: ['Opis dla wszystkich na TV.'], rows: [], footer: '' }),
} satisfies PhaseDef;
