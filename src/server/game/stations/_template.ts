// SZABLON NOWEJ STACJI.
// 1. Skopiuj jako stations/<typ>.ts i zmień nazwę eksportu.
// 2. Dopisz typ do STATION_TYPES w ids.ts i wpis w stations/index.ts.
// 3. Postaw obiekt o tym typie na mapie (content/map.json albo generator) i dodaj sprite w public/assets/manifest.json.
// 4. Liczby do balance.ts, stan do vars.ts, zdarzenia do events.ts. Test w test/<obszar>.test.ts.
import type { StationDef } from '../types.ts';

export const template = {
  // @ts-expect-error – 'moja_stacja' nie istnieje w STATION_TYPES; po skopiowaniu ustaw prawdziwy typ
  type: 'moja_stacja',
  label: (_g, p) => (p.carry ? 'ODŁÓŻ' : null),
  action(g, p, obj) {
    if (!p.carry) return g.emit('blocked', { pid: p.id, reason: 'puste ręce' });
    p.carry = null;
    g.addScore(p, 1, obj.id);
  },
  // tick(g, obj, dtMs) {},          // co takt w fazach z akcją
  // minigameDone(g, p, obj) {},     // po minigierce (g.startMinigame w action)
  // overlay: (g, obj) => ({ bar: { value: 1, max: 2, color: '#ffb347' } }),
} satisfies StationDef;
