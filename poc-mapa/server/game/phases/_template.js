// SZABLON NOWEJ FAZY. Skopiuj, zmień `id`, dopisz w phases/index.js i ustaw `next` w fazie przed nią.
export default {
  id: 'moja_faza',
  title: 'MOJA FAZA',        // napis na TV i telefonie
  allowMove: false,          // czy krzyżak rusza elfem
  allowAction: false,        // czy AKCJA działa przy stacjach
  durationMs: (g) => 20_000, // null = faza bez limitu czasu
  next: (g) => 'praca',      // dokąd po upływie czasu (albo po g.skip())
  enter(g) {},               // start fazy: przygotuj g.phase.data
  tick(g, dtMs) {},          // co takt
  exit(g) {},                // koniec fazy: rozlicz
  // Wybór z telefonu (dla ekranów 'choice'). Zwróć 'ok' albo 'invalid'.
  choose(g, p, id) { g.emit('moja_faza_wybor', { pid: p.id, id }); return 'ok'; },
  // Co pokazać na telefonie: 'dpad' | 'choice' | 'card'.
  phone(g, p) { return { kind: 'card', title: 'MOJA FAZA', text: 'Patrz na ekran gry.' }; },
  // Dodatkowe dane dla TV (trafiają do state.view).
  hostView(g) { return {}; },
};
