// SZABLON NOWEJ STACJI.
// 1. Skopiuj jako stations/<typ>.ts i zmień nazwę eksportu.
// 2. Dopisz typ do STATION_TYPES w ids.ts i wpis w stations/index.ts.
// 3. Postaw obiekt o tym typie na mapie (content/map.json albo generator) i dodaj sprite w public/assets/manifest.json.
// 4. Liczby do balance.ts, stan do vars.ts, zdarzenia do events.ts. Test w test/<obszar>.test.ts.

import type { StationDef } from '../types.ts';

export const kotlownia = {
  // @ts-expect-error – 'kotlownia' nie istnieje w STATION_TYPES; po skopiowaniu ustaw prawdziwy typ
  type: 'kotlownia',
  label: (g, p) => (p.carry === 'coal' ? 'DORZUĆ WĘGIEL' : null),
  action(g, p, obj) {
    if (p.carry !== 'coal') {
      return g.emit('blocked', { pid: p.id, reason: 'nie masz węgla' });
    }
    // Dodaj ciepło
    const heatGain = g.balance.heatPerCoal;
    g.vars.heat = Math.min(g.vars.heat + heatGain, g.balance.maxHeat);
    g.emit('coal_delivered', { pid: p.id, stationId: obj.id });
    g.stat(p, 'coalDelivered');
    p.carry = null;
    g.addScore(p, 1, obj.id);
  },
  tick(g, obj, dtMs) {
    // Spadek ciepła w czasie
    const heatLoss = g.balance.heatDecayPerTick * (g.vars.weather === 'frost' ? 2 : 1);
    g.vars.heat = Math.max(g.vars.heat - heatLoss, 0);
  },
  overlay: (g, obj) => ({
    bar: {
      value: g.vars.heat,
      max: g.balance.maxHeat,
      color: g.vars.heat > g.balance.maxHeat * 0.8 ? '#ff6b6b' : '#ffb347'
    }
  }),
} satisfies StationDef;