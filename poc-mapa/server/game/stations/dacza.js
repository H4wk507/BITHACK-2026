// Dacza: prezent schowany we własnej daczy idzie do prywatnego worka. To jest przekręt.
// Do cudzej daczy nie da się nic włożyć.
export default {
  type: 'dacza',
  label(g, p, obj) {
    if (obj.slot !== p.slot) return 'CUDZA DACZA';
    return p.carry === 'gift' ? 'SCHOWAJ DO WORKA' : 'TWOJA DACZA';
  },
  action(g, p, obj) {
    if (obj.slot !== p.slot) return g.emit('blocked', { pid: p.id, reason: 'cudza dacza' });
    if (p.carry !== 'gift') return g.emit('blocked', { pid: p.id, reason: 'brak prezentu' });
    p.carry = null;
    p.sack++;
    g.stat(p, 'stashed');
    // Świadkowie: kto stał blisko w chwili kradzieży (do poszlak).
    const witnesses = g.playersList().filter((o) => o.id !== p.id && Math.abs(o.x - p.x) + Math.abs(o.y - p.y) <= g.balance.witnessRadius);
    g.emit('stashed', { pid: p.id, sack: p.sack, witnesses: witnesses.map((w) => w.id) });
  },
};
