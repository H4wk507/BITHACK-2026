// Kotłownia: węgiel podnosi wspólne ciepło, które cały czas spada. Bez ciepła pakowalnia zamarza.
export default {
  type: 'kotlownia',
  label(g, p) { return p.carry === 'coal' ? 'DORZUĆ WĘGIEL' : 'POTRZEBNY WĘGIEL'; },
  action(g, p) {
    if (p.carry !== 'coal') return g.emit('blocked', { pid: p.id, reason: 'brak węgla' });
    p.carry = null;
    g.eco.heat = Math.min(g.balance.heatMax, g.eco.heat + g.balance.heatPerCoal);
    g.eco.coalDelivered++;
    g.stat(p, 'coalDelivered');
    g.emit('coal_delivered', { pid: p.id, heat: g.eco.heat });
  },
  // Wywoływane co takt tylko w fazie PRACA.
  tick(g, dtMs) {
    const before = g.eco.heat;
    g.eco.heat = Math.max(0, g.eco.heat - (g.balance.heatDecayPerSec * dtMs) / 1000);
    if (before > 0 && g.eco.heat === 0) g.emit('frozen', {});
  },
};
