// Rejestr stacji. Nowa stacja: import + wpis (kompilator pilnuje, żeby każdy typ z STATION_TYPES miał definicję).
import type { StationType } from '../ids.ts';
import type { StationDef } from '../types.ts';
import { skrzynka } from './skrzynka.ts';

export const STATIONS: Readonly<Record<StationType, StationDef>> = { skrzynka };
