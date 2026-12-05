// Rejestr minigierek telefonu. Nowa minigierka: import + wpis. Id musi się zgadzać z tym, co wysyła serwer.
import { klik } from './klik.ts';
import { lampy } from './lampy.ts';
import { szyb } from './szyb.ts';
import type { MinigameDef } from './types.ts';

export const MINIGAMES: Readonly<Record<string, MinigameDef>> = Object.fromEntries([klik, lampy, szyb].map((m) => [m.id, m]));
