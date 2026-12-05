// KONIEC (Wigilia): plan wykonany? ranking worków, podsumowanie partii, ankieta na telefonach.
const QUESTIONS = [
  { id: 'fun', text: 'Jak dobra była zabawa?' },
  { id: 'clear', text: 'Czy zasady były jasne?' },
  { id: 'again', text: 'Zagrałbyś jeszcze raz?' },
];

export default {
  id: 'koniec',
  title: 'WIGILIA',
  allowMove: false,
  allowAction: false,
  durationMs: () => null,
  next: () => 'lobby',
  enter(g) {
    const planOk = g.eco.stored >= g.eco.planTarget;
    const ranking = g.playersList().map((p) => ({ id: p.id, nick: p.nick, color: p.color, sack: p.sack, stats: p.stats, isBot: p.isBot }))
      .sort((a, b) => b.sack - a.sack);
    g.phase.data.final = { planOk, stored: g.eco.stored, planTarget: g.eco.planTarget, ranking, winnerId: planOk ? ranking[0]?.id : null };
    for (const p of g.players.values()) p.survey = {};
    g.emit('match_end', { matchId: g.matchId, seed: g.seed, ...g.phase.data.final, eco: g.eco });
  },
  choose(g, p, id) {
    const q = QUESTIONS.find((q2) => !(q2.id in (p.survey ?? {})));
    const v = Number(id);
    if (!q || !(v >= 1 && v <= 5)) return 'invalid';
    p.survey[q.id] = v;
    if (Object.keys(p.survey).length === QUESTIONS.length) g.emit('survey', { pid: p.id, nick: p.nick, ...p.survey });
    return 'ok';
  },
  phone(g, p) {
    const f = g.phase.data.final;
    const q = p.isBot ? null : QUESTIONS.find((q2) => !(q2.id in (p.survey ?? {})));
    if (q) {
      return { kind: 'choice', title: q.text, text: `Pytanie ${QUESTIONS.indexOf(q) + 1}/3 · 1 = słabo, 5 = super`,
               options: [1, 2, 3, 4, 5].map((n) => ({ id: String(n), label: String(n) })), selected: null, row: true };
    }
    const place = f.ranking.findIndex((r) => r.id === p.id) + 1;
    return { kind: 'card', title: f.planOk ? (f.winnerId === p.id ? 'WYGRAŁEŚ!' : 'PLAN WYKONANY') : 'LISTA NIEGRZECZNYCH',
             text: `${f.planOk ? `Miejsce: ${place}.` : 'Plan niewykonany, przegrywają wszyscy.'}\nTwój worek: ${p.sack}.\nDzięki za ankietę!` };
  },
  hostView(g) { return g.phase.data.final; },
};
