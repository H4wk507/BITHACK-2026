// LOBBY: gracze dołączają i mogą pochodzić po wiosce (rozgrzewka). Start: klawisz S na TV albo /admin.
export default {
  id: 'lobby',
  title: 'POCZEKALNIA',
  allowMove: true,
  allowAction: false,
  durationMs: () => null,
  next: () => 'praca',
  phone(g, p) {
    return { kind: 'dpad', label: 'PODSKOK', hint: 'Rozgrzewka: pochodź po wiosce. Partię startuje ekran gry (klawisz S).' };
  },
  hostView(g) {
    return { minPlayers: g.balance.lobbyMinPlayers, canStart: g.players.size >= g.balance.lobbyMinPlayers };
  },
};
