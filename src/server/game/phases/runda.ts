// PRZYKŁAD fazy z pracą na mapie (docelowo: faza „dzien” z PROJEKT.md).
// Pokazuje: HUD z paskiem i kreskami, licznik rund, przejście do końca gry.
import { plural } from '../util.ts';
import type { PhaseDef } from '../types.ts';

export const runda: PhaseDef = {
  id: 'runda',
  title: 'RUNDA',
  allowMove: true,
  allowAction: true,
  durationMs: (g) => g.balance.roundSec * 1000,
  next: (g) => (g.round >= g.balance.rounds ? 'koniec' : 'runda'),
  enter(g) {
    g.round++;
    g.toast(`Runda ${g.round}! Otwierajcie skrzynki.`, 'info');
  },
  phone: (g, p) => g.defaultDpad(p, 'Podejdź do skrzynki i wciśnij AKCJA.'),
  hud(g) {
    const target = g.elves().length * 3;
    return {
      subtitle: `runda ${g.round}/${g.balance.rounds}`,
      meters: [{
        label: 'SKRZYNKI (przykład)', value: g.vars.chestsOpened, max: Math.max(target, g.vars.chestsOpened, 1),
        text: `${plural(g.vars.chestsOpened, 'skrzynka', 'skrzynki', 'skrzynek')}`, marks: [{ at: target, label: 'cel' }], tone: 'good',
      }],
    };
  },
};
