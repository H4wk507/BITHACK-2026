// Stacja „kotłownia” (S1, docs/PROJEKT.md §4–5): AKCJA z węglem = ciepło + heatPerCoal (maks. heatMax).
// Ciepło (g.vars.heat) cały czas spada: heatDecayPerSec × g.modifiers.heatDecayMult (pogoda) × lepszy piec. Ciepło 0 = pakowalnia stoi.
import { t } from '../../../shared/teksty.ts';
import type { StationDef } from '../types.ts';
import type { Game } from '../game.ts';
import type { MapObject } from '../../../shared/map.ts';

/**
 * Mnożnik spadku ciepła: pogoda dnia × ulepszenie „lepszy piec”.
 * Pogodę bierzemy WYŁĄCZNIE z g.modifiers.heatDecayMult (ustawia weather.ts: mróz / odwilż / 1) – nie z g.vars.weather,
 * żeby mnożnik pogody nie liczył się dwa razy.
 */
function decayMult(g: Game): number {
  let m = g.modifiers.heatDecayMult;
  if ((g.vars.upgrades['piec'] ?? 0) > 0) m *= g.balance.upgradePiecDecayMult;
  return m;
}

/** Ciepło jest wspólne, a tick idzie dla każdego obiektu-kotłowni: spadek liczy tylko pierwsza na mapie. */
const isFirstKotlownia = (g: Game, obj: MapObject): boolean => g.map.objects.find((o) => o.type === 'kotlownia') === obj;

/** Kolor paska: zimno (niebieski) → ciepło (pomarańczowy) → gorąco (czerwony). */
function heatColor(heat: number, max: number): string {
  const f = heat / max;
  if (f <= 0.25) return '#6ec6ff';
  if (f <= 0.6) return '#ffb347';
  return '#ff5a36';
}

export const kotlownia = {
  type: 'kotlownia',
  label: (_g, p) => (p.carry === 'coal' ? t('stacje.kotlownia.przyciskDorzuc') : null),
  action(g, p) {
    if (p.carry !== 'coal') return g.emit('blocked', { pid: p.id, reason: 'brak węgla' });
    p.carry = null;
    g.vars.heat = Math.min(g.balance.heatMax, g.vars.heat + g.balance.heatPerCoal);
    g.stat(p, 'coalDelivered', 1);
    g.emit('coal_delivered', { pid: p.id, heat: g.vars.heat });
  },
  tick(g, obj, dtMs) {
    if (!isFirstKotlownia(g, obj)) return;
    g.vars.heat = Math.max(0, g.vars.heat - (g.balance.heatDecayPerSec * decayMult(g) * dtMs) / 1000);
  },
  overlay: (g) => ({ bar: { value: g.vars.heat, max: g.balance.heatMax, color: heatColor(g.vars.heat, g.balance.heatMax) } }),
} satisfies StationDef;
