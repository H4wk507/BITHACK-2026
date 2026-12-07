// LOBBY: gracze dołączają i chodzą po mapie (rozgrzewka). Start: klawisz S na TV albo /admin.
// Panel na TV: zasady w 3 zdaniach (GAME.md), licznik elfów i Ludu. Listy graczy tu nie ma: pokazuje ją pasek boczny TV,
// a niski panel nie zasłania planszy w trakcie rozgrzewki.
import { t, tl } from '../../../shared/teksty.ts';
import type { PhaseDef } from '../types.ts';

export const lobby: PhaseDef = {
  id: 'lobby',
  title: t('fazy.lobby.tytul'),
  allowMove: true,
  allowAction: false,
  durationMs: () => null,
  next: () => 'dzien',
  phone: (g, p) => g.defaultDpad(p, t('fazy.lobby.telefon')),
  panel(g) {
    const n = g.elves().length;
    const lud = g.spectators().length;
    const can = n >= g.balance.lobbyMinElves;
    return {
      title: t('fazy.lobby.tytul'),
      lines: [
        ...tl('fazy.lobby.zasady'),
        t('fazy.lobby.dolaczcie'),
        can ? t('fazy.lobby.moznaStart') : t('fazy.lobby.zaMaloElfow', { min: g.balance.lobbyMinElves, n }),
      ],
      rows: [],
      footer: t('fazy.lobby.stopka', { n, max: g.maxElves(), lud }),
    };
  },
};
