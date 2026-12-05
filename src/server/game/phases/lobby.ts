// LOBBY: gracze dołączają i chodzą po mapie (rozgrzewka). Start: klawisz S na TV albo /admin.
import type { PhaseDef } from '../types.ts';

export const lobby: PhaseDef = {
  id: 'lobby',
  title: 'POCZEKALNIA',
  allowMove: true,
  allowAction: false,
  durationMs: () => null,
  next: () => 'runda',
  phone: (g, p) => g.defaultDpad(p, 'Rozgrzewka: pochodź po mapie. Partię startuje ekran gry (klawisz S).'),
  panel(g) {
    const n = g.elves().length;
    const can = n >= g.balance.lobbyMinElves;
    return {
      title: 'POCZEKALNIA',
      lines: ['Zeskanujcie kod i wybierzcie kolor. Możecie już chodzić po mapie.', can ? 'Naciśnij S, żeby zacząć.' : `Potrzeba co najmniej ${g.balance.lobbyMinElves} elfów (teraz: ${n}).`],
      rows: [],
      footer: g.spectators().length ? `Lud: ${g.spectators().length}` : '',
    };
  },
};
