// Kopalnia: kilka tapnięć AKCJA = 1 węgiel do rąk.
export default {
  type: 'kopalnia',
  label(g, p) {
    if (p.carry) return 'RĘCE PEŁNE';
    return `KOP ${p.mineProgress}/${g.balance.minePerCoal}`;
  },
  action(g, p) {
    if (p.carry) return g.emit('blocked', { pid: p.id, reason: 'ręce pełne' });
    p.mineProgress++;
    if (p.mineProgress >= g.balance.minePerCoal) {
      p.mineProgress = 0;
      p.carry = 'coal';
      g.stat(p, 'mined');
      g.emit('mined', { pid: p.id });
    }
  },
};
