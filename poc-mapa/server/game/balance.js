// WSZYSTKIE liczby gry w jednym miejscu. Balans = zmiana tych wartości, bez ruszania kodu.
export const BALANCE = {
  // przebieg
  days: 3,
  lobbyMinPlayers: 2,
  workSec: 90,
  inspectSec: 30,
  resultSec: 7,
  planPerPlayer: 8,         // plan na Wigilię = tyle prezentów w magazynie × liczba graczy

  // ruch
  moveCooldownMs: 70,

  // kopalnia
  minePerCoal: 8,           // tapnięcia AKCJA na 1 węgiel

  // kotłownia (ciepło 0..heatMax)
  heatStart: 60,
  heatMax: 100,
  heatPerCoal: 20,
  heatDecayPerSec: 1.5,
  heatPerGift: 6,           // każdy spakowany prezent zużywa trochę ciepła

  // pakowalnia: wskaźnik jeździ tam i z powrotem w packPeriodMs, zielone pole ma szerokość packZone (0..1)
  packPeriodMs: 1600,
  packZone: 0.24,
  packMissCooldownMs: 700,  // kara za pudło

  // inspekcja
  witnessRadius: 4,         // świadek kradzieży: elf w tej odległości (w polach) od złodzieja
  stealClueChance: 0.7,     // szansa, że kradzież zostawi poszlakę
  falseClueChance: 0.25,    // szansa na fałszywą poszlakę o niewinnym
  penaltySackShare: 0.5,    // wydany złodziej traci tę część worka
  rightVoteBonus: 1,        // trafny głos: +1 do worka
  wrongVotePenalty: 1,      // głos na niewinnego, który przeszedł: -1 z worka

  // monitorowanie
  idleAfterMs: 5000,        // brak ruchu i akcji dłużej niż tyle = bezczynność
};
