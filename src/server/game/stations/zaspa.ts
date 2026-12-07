// Stacja „zaspa” (PROJEKT.md, tabela utrudnień): obiekt stawiany w trakcie dnia przez g.addObject.
// AKCJA ×balance.zaspaDigs – jeden elf albo kilku razem (licznik jest na zaspie, nie na graczu) –
// potem zaspa znika (g.removeObject), pole znów jest przejezdne, zdarzenie „zaspa_cleared”.
import { t } from '../../../shared/teksty.ts';
import type { Game } from '../game.ts';
import type { StationDef } from '../types.ts';

/** Ile AKCJI już włożono w zaspę o danym id. */
function digs(g: Game, id: string): number {
  return g.vars.zaspaDigs[id]?.length ?? 0;
}

/** Gry, w których słuchamy już „object_removed” (jedna subskrypcja na grę; stan i tak siedzi w g.vars). */
const watched = new WeakSet<Game>();

/** Zaspa zdjęta czymkolwiek innym (np. pogodą) traci licznik – zaspa o tym samym id zaczyna od zera. */
function watchRemovals(g: Game): void {
  if (watched.has(g)) return;
  watched.add(g);
  g.bus.on('object_removed', (e) => { delete g.vars.zaspaDigs[e.id]; });
}

export const zaspa = {
  type: 'zaspa',
  label: (g, _p, obj) => t('stacje.zaspa.przyciskOdkop', { n: Math.min(digs(g, obj.id) + 1, g.balance.zaspaDigs), max: g.balance.zaspaDigs }),
  action(g, p, obj) {
    watchRemovals(g);
    const list = g.vars.zaspaDigs[obj.id] ?? [];
    list.push(p.id);
    g.vars.zaspaDigs[obj.id] = list;
    if (list.length < g.balance.zaspaDigs) return;
    g.removeObject(obj.id); // „object_removed” czyści licznik
    g.emit('zaspa_cleared', { id: obj.id, by: [...new Set(list)] });
  },
  overlay(g, obj) {
    const n = digs(g, obj.id);
    return n > 0 ? { bar: { value: n, max: g.balance.zaspaDigs, color: '#bfe6ff' } } : null;
  },
} satisfies StationDef;
