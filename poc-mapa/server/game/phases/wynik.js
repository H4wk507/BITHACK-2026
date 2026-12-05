// WYNIK: werdykt inspekcji i stan planu, krótka pauza przed kolejnym dniem.
export default {
  id: 'wynik',
  title: 'WERDYKT',
  allowMove: false,
  allowAction: false,
  durationMs: (g) => g.balance.resultSec * 1000,
  next: (g) => (g.day >= g.balance.days ? 'koniec' : 'praca'),
  phone(g, p) {
    const r = g.lastResult;
    return { kind: 'card', title: r?.accusedId === p.id ? (r.guilty ? 'WPADŁEŚ!' : 'OSKARŻONO CIĘ NIESŁUSZNIE') : 'WERDYKT',
             text: `${r?.text ?? ''}\nTwój worek: ${p.sack}.` };
  },
  hostView(g) {
    return { result: g.lastResult, stored: g.eco.stored, planTarget: g.eco.planTarget, nextDay: g.day < g.balance.days };
  },
};
