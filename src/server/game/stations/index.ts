// Rejestr stacji. Nowa stacja: import + wpis (kompilator pilnuje, żeby każdy typ z STATION_TYPES miał definicję).

import type { StationDef } from '../types.ts';
import { skrzynka } from './skrzynka.ts';
import { kotlownia } from './kotlownia.ts';

export const STATIONS: Readonly<Record<string, StationDef>> = { skrzynka, kotlownia };
