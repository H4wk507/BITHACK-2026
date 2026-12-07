// Stacja Dacza (S5): elf chowa prezent do WŁASNEGO worka. Zasady: docs/PROJEKT.md §4.
// Cudza dacza nic nie przyjmuje. Worek jest tajny (ujawnia go dopiero Wigilia), więc bez nakładki na TV.
import { t } from '../../../shared/teksty.ts';
import type { StationDef } from '../types.ts';

export const dacza = {
  type: 'dacza',
  label: (_g, p, obj) => (obj.slot === p.slot && p.carry === 'gift' ? t('stacje.dacza.przyciskDoDaczy') : null),
  action(g, p, obj) {
    if (obj.slot !== p.slot) return g.emit('blocked', { pid: p.id, reason: 'to cudza dacza – nic nie przyjmie' });
    if (p.carry !== 'gift') return g.emit('blocked', { pid: p.id, reason: 'nie niesiesz prezentu' });
    p.carry = null;
    p.vars.sack++;
    p.vars.stashedToday++;
    g.addScore(p, 1, 'dacza');
    g.emit('gift_stashed', { pid: p.id, sack: p.vars.sack });
  },
} satisfies StationDef;
