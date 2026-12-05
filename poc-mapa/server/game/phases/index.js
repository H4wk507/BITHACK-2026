// Rejestr faz. Nowa faza = import + wpis.
import lobby from './lobby.js';
import praca from './praca.js';
import inspekcja from './inspekcja.js';
import wynik from './wynik.js';
import koniec from './koniec.js';

export const PHASES = Object.fromEntries([lobby, praca, inspekcja, wynik, koniec].map((f) => [f.id, f]));
