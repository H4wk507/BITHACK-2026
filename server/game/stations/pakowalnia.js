// Pakowalnia: wskaźnik jeździ na TV, AKCJA w zielonym polu = prezent do rąk. Działa tylko przy cieple > 0.
export default {
  type: 'pakowalnia',
  label(g, p) {
    if (g.eco.heat <= 0) return 'ZAMARZNIĘTA';
    if (p.carry) return 'RĘCE PEŁNE';
    if (g.now() < p.packBlockedUntil) return 'PUDŁO…';
    return 'PAKUJ';
  },
  action(g, p) {
    if (g.eco.heat <= 0) return g.emit('blocked', { pid: p.id, reason: 'pakowalnia zamarznięta' });
    if (p.carry) return g.emit('blocked', { pid: p.id, reason: 'ręce pełne' });
    if (g.now() < p.packBlockedUntil) return;
    if (g.packInZone()) {
      p.carry = 'gift';
      g.eco.produced++;
      g.eco.heat = Math.max(0, g.eco.heat - g.balance.heatPerGift);
      g.stat(p, 'packed');
      g.emit('packed', { pid: p.id });
    } else {
      p.packBlockedUntil = g.now() + g.balance.packMissCooldownMs / g.speed;
      g.stat(p, 'packMiss');
      g.emit('pack_miss', { pid: p.id, pos: Math.round(g.packPos() * 100) / 100 });
    }
  },
};
