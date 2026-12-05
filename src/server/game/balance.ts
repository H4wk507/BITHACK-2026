// WSZYSTKIE liczby gry w jednym miejscu. Balans = zmiana wartości tutaj (sprawdź: npm run sim).
// Nowa liczba = nowy klucz (zmiany addytywne, AGENTS.md zasada 6).

export const BALANCE = {
  // --- przebieg (rdzeń)
  rounds: 2,                // PRZYKŁAD: liczba rund (docelowo dni: 4)
  roundSec: 60,             // PRZYKŁAD: długość rundy (docelowo dzień: 90 s)
  lobbyMinElves: 2,
  maxElves: 4,

  // --- ruch i akcje (rdzeń)
  moveCooldownMs: 70,
  minigameMinMs: 1500,      // krótsza minigierka = odrzucona (ochrona przed oszukiwaniem)
  idleAfterMs: 5000,        // brak ruchu i akcji dłużej = bezczynność (statystyka)
  positionsEveryMs: 1000,   // co ile pozycje graczy trafiają do dziennika meczu

  // --- boty (rdzeń)
  botStepMs: 320,           // tempo bota zbliżone do człowieka z telefonem
  botMinigameMs: [2500, 4500] as const,

  // --- ciepło (kotłownia)
  heatStart: 70,            // ciepło na start partii (PROJEKT.md §11)

  // --- utrudnienia (§8)
  zaspaDigs: 3,                       // AKCJA ×3 (kilku elfów może kopać razem)

  // --- PRZYKŁAD: stacja „skrzynka”
  chestPoints: 1,
  chestMinigameLevel: 1,
} as const;

export type Balance = typeof BALANCE;
