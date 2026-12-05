// Rejestr stacji. Nowa stacja = import + wpis w tablicy.
import kopalnia from './kopalnia.js';
import kotlownia from './kotlownia.js';
import pakowalnia from './pakowalnia.js';
import magazyn from './magazyn.js';
import dacza from './dacza.js';

export const STATIONS = Object.fromEntries([kopalnia, kotlownia, pakowalnia, magazyn, dacza].map((s) => [s.type, s]));
