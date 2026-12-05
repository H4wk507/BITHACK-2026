// PRZYKŁAD stacji z minigierką (do usunięcia, gdy powstaną prawdziwe stacje).
// AKCJA → minigierka „klik” na telefonie → po ukończeniu +punkt. Pokazuje: label, action, minigameDone, overlay, zdarzenie.
import type { StationDef } from '../types.ts';

export const skrzynka: StationDef = {
  type: 'skrzynka',
  label: () => 'OTWÓRZ',
  action(g, p, obj) {
    g.startMinigame(p, obj, 'klik', g.balance.chestMinigameLevel);
  },
  minigameDone(g, p, obj) {
    p.vars.chests++;
    g.vars.chestsOpened++;
    g.stat(p, 'chests');
    g.addScore(p, g.balance.chestPoints, 'skrzynka');
    g.emit('chest_opened', { pid: p.id, chest: obj.id });
  },
  overlay(g, obj) {
    const busy = g.elves().some((p) => p.minigame?.stationId === obj.id);
    return busy ? { badge: 'otwierają…' } : null;
  },
};
