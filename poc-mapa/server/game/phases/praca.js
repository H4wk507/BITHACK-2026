// PRACA: chodzenie, stacje, kradzież. Ciepło kotłowni spada co takt.
import { STATIONS } from '../stations/index.js';

export default {
  id: 'praca',
  title: 'PRACA',
  allowMove: true,
  allowAction: true,
  durationMs: (g) => g.balance.workSec * 1000,
  next: () => 'inspekcja',
  enter(g) {
    g.day++;
    g.dayLog = [];
    for (const p of g.players.values()) { p.dayStats = Object.fromEntries(Object.keys(p.stats).map((k) => [k, 0])); p.vote = null; }
    g.phase.data.startStored = g.eco.stored;
    g.phase.data.startProduced = g.eco.produced;
  },
  tick(g, dt) {
    for (const s of Object.values(STATIONS)) s.tick?.(g, dt);
    for (const p of g.players.values()) {
      if (!p.isBot && g.now() - p.lastActAt > g.balance.idleAfterMs) { p.stats.idleMs += dt; p.dayStats.idleMs += dt; }
    }
    // Co sekundę gry: pozycje wszystkich do dziennika meczu (mapa ciepła, odtworzenie partii).
    g.phase.data.posAcc = (g.phase.data.posAcc ?? 0) + dt;
    if (g.phase.data.posAcc >= 1000) {
      g.phase.data.posAcc = 0;
      g.emit('positions', { p: g.playersList().map((p) => [p.id, p.x, p.y, p.carry]) });
    }
  },
  phone(g, p) {
    const hint = p.carry === 'coal' ? 'Niesiesz węgiel → kotłownia.'
      : p.carry === 'gift' ? 'Niesiesz prezent → magazyn (plan) albo twoja dacza (worek).'
      : g.eco.heat <= 0 ? 'Kotłownia wygasła! Bez ciepła pakowalnia stoi.' : 'Kopalnia → kotłownia → pakowalnia → magazyn.';
    return { kind: 'dpad', label: g.actionLabel(p) ?? 'PODSKOK', hint };
  },
  hostView(g) {
    return { dayStored: g.eco.stored - (g.phase.data.startStored ?? 0), dayProduced: g.eco.produced - (g.phase.data.startProduced ?? 0) };
  },
};
