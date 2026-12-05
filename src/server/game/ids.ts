// Identyfikatory faz i stacji. Nowa faza / stacja: dopisz id TUTAJ, plik w phases/ albo stations/ i wpis w rejestrze index.ts.
// Kompilator sprawdzi, że każde id ma swoją definicję w rejestrze.

export const PHASE_IDS = ['lobby', 'runda', 'koniec'] as const;
export type PhaseId = (typeof PHASE_IDS)[number];

export const STATION_TYPES = ['skrzynka', 'kotlownia'] as const;
export type StationType = (typeof STATION_TYPES)[number];

/** Rzeczy, które elf może nieść (sprite: `item.<id>` w public/assets/manifest.json). */
export const ITEM_IDS = ['coal', 'gift'] as const;
export type ItemId = (typeof ITEM_IDS)[number];

export const isStationType = (t: string): t is StationType => (STATION_TYPES as readonly string[]).includes(t);
