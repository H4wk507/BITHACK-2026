// Magazyn: prezent oddany tutaj liczy się do wspólnego planu.
export default {
  type: 'magazyn',
  label(g, p) { return p.carry === 'gift' ? 'ODDAJ DO PLANU' : 'POTRZEBNY PREZENT'; },
  action(g, p) {
    if (p.carry !== 'gift') return g.emit('blocked', { pid: p.id, reason: 'brak prezentu' });
    p.carry = null;
    g.eco.stored++;
    g.stat(p, 'stored');
    g.emit('stored', { pid: p.id, stored: g.eco.stored });
  },
};
