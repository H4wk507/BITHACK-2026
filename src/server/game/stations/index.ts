// Rejestr stacji. Nowa stacja: import + wpis (kompilator pilnuje, żeby każdy typ z STATION_TYPES miał definicję).
import type { StationType } from '../ids.ts';
import type { StationDef } from '../types.ts';
import { dacza } from './dacza.ts';
import { kopalnia } from './kopalnia.ts';
import { kotlownia } from './kotlownia.ts';
import { pakowalnia } from './pakowalnia.ts';
import { skrzynka } from './skrzynka.ts';
import { stos } from './stos.ts';
import { zaspa } from './zaspa.ts';

export const STATIONS: Readonly<Record<StationType, StationDef>> = { kopalnia, kotlownia, pakowalnia, stos, dacza, zaspa, skrzynka };
