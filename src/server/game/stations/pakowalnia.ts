// Stacja „pakowalnia” (S3, docs/PROJEKT.md §4–5): działa sama. Dopóki ciepło > 0 i nie ma awarii,
// co packIntervalMs (z szybszą taśmą: upgradeTasmaIntervalMs) wyrzuca prezent na kupkę (g.vars.pile, maks. pileMax).
// AKCJA z pustymi rękami = podnieś prezent z kupki.
import { t } from '../../../shared/teksty.ts';
import type { StationDef } from '../types.ts';
import type { Game } from '../game.ts';
import type { MapObject } from '../../../shared/map.ts';

const isBroken = (g: Game): boolean => g.vars.pakBrokenUntil !== null && g.now() < g.vars.pakBrokenUntil;

/** Kupka i taśma są wspólne, a tick idzie dla każdego obiektu-pakowalni: taśmę liczy tylko pierwsza na mapie. */
const isFirstPakowalnia = (g: Game, obj: MapObject): boolean => g.map.objects.find((o) => o.type === 'pakowalnia') === obj;

export const pakowalnia = {
  type: 'pakowalnia',
  label: (g, p) => (!p.carry && g.vars.pile > 0 ? t('stacje.pakowalnia.przyciskPodnies') : null),
  action(g, p) {
    if (p.carry) return g.emit('blocked', { pid: p.id, reason: 'ręce zajęte' });
    if (g.vars.pile <= 0) return g.emit('blocked', { pid: p.id, reason: 'brak prezentów' });
    g.vars.pile--;
    p.carry = 'gift';
    g.emit('gift_picked', { pid: p.id, pile: g.vars.pile });
  },
  tick(g, obj, dtMs) {
    if (!isFirstPakowalnia(g, obj)) return;
    // Zamarznięta albo zepsuta: taśma stoi (postęp do następnego prezentu czeka).
    if (g.vars.heat <= 0 || isBroken(g)) return;
    // Pełna kupka: taśma czeka, następny prezent pełny odstęp po zrobieniu miejsca.
    if (g.vars.pile >= g.balance.pileMax) { g.vars.packTimerMs = 0; return; }
    const interval = (g.vars.upgrades['tasma'] ?? 0) > 0 ? g.balance.upgradeTasmaIntervalMs : g.balance.packIntervalMs;
    g.vars.packTimerMs += dtMs;
    if (g.vars.packTimerMs < interval) return;
    g.vars.packTimerMs -= interval;
    g.vars.pile++;
    g.emit('gift_spawned', { pile: g.vars.pile });
  },
  overlay(g) {
    const badge = isBroken(g) ? t('stacje.pakowalnia.plakietkaAwaria') : g.vars.heat <= 0 ? t('stacje.pakowalnia.plakietkaZamarznieta') : undefined;
    return { pile: { sprite: 'item.gift', count: g.vars.pile }, ...(badge ? { badge } : {}) };
  },
} satisfies StationDef;
