// SZABLON NOWEJ STACJI. Skopiuj plik, zmień `type`, dopisz w server/game/stations/index.js
// i postaw obiekt o tym typie w content/map.json. Liczby trzymaj w balance.js.
export default {
  type: 'moja_stacja',
  // Podpis przycisku AKCJA na telefonie, gdy gracz stoi obok (krótko, WIELKIMI LITERAMI).
  label(g, p, obj) { return 'ZRÓB COŚ'; },
  // Co się dzieje po AKCJI. g.emit(...) zapisuje zdarzenie w dzienniku meczu i może zasilić poszlaki.
  action(g, p, obj) {
    g.stat(p, 'mojaStacja');
    g.emit('moja_stacja_uzyta', { pid: p.id });
  },
  // Opcjonalnie: co takt w fazie PRACA (dtMs = milisekundy gry od poprzedniego taktu).
  // tick(g, dtMs) {},
};
