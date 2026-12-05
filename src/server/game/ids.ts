// Identyfikatory faz i stacji. Nowa faza / stacja: dopisz id TUTAJ, plik w phases/ albo stations/ i wpis w rejestrze index.ts.
// Kompilator sprawdzi, że każde id ma swoją definicję w rejestrze.

// NORMA (docs/PROJEKT.md §3): lobby → dzien → wieczor → werdykt → … ×4 → wigilia.
// 'runda' i 'koniec' to PRZYKŁAD rdzenia – usuwane w R6.
export const PHASE_IDS = ['lobby', 'dzien', 'wieczor', 'werdykt', 'wigilia', 'runda', 'koniec'] as const;
export type PhaseId = (typeof PHASE_IDS)[number];

// NORMA (docs/PROJEKT.md §4). 'skrzynka' to PRZYKŁAD rdzenia – usuwany w R6.
export const STATION_TYPES = ['kopalnia', 'kotlownia', 'pakowalnia', 'stos', 'dacza', 'zaspa', 'skrzynka'] as const;
export type StationType = (typeof STATION_TYPES)[number];

/** Rzeczy, które elf może nieść (sprite: `item.<id>` w public/assets/manifest.json). */
export const ITEM_IDS = ['coal', 'gift'] as const;
export type ItemId = (typeof ITEM_IDS)[number];

export const isStationType = (t: string): t is StationType => (STATION_TYPES as readonly string[]).includes(t);

/** Pogoda dnia (docs/PROJEKT.md §7). Dzień 1 zawsze bez pogody (null w GameVars). */
export const WEATHER_IDS = ['mroz', 'zamiec', 'odwilz'] as const;
export type WeatherId = (typeof WEATHER_IDS)[number];

/** Ulepszenia za górną kreskę celu, w kolejności odblokowania (docs/PROJEKT.md §5). */
export const UPGRADE_IDS = ['piec', 'tasma', 'kilof'] as const;
export type UpgradeId = (typeof UPGRADE_IDS)[number];

/** Mini utrudnienia dnia (docs/PROJEKT.md §8). */
export const HAZARD_IDS = ['zaspa', 'awaria', 'zawal', 'slizgawica'] as const;
export type HazardId = (typeof HAZARD_IDS)[number];

/** Minigierki kopalni (id = plik w src/client/phone/minigames/). 'skala' = zapasowa. */
export const MINE_MINIGAMES = ['lampy', 'szyb', 'wagonik'] as const;
export const BACKUP_MINIGAME = 'skala';
export type MineMinigameId = (typeof MINE_MINIGAMES)[number] | typeof BACKUP_MINIGAME;
