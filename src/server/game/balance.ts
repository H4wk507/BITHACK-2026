// WSZYSTKIE liczby gry w jednym miejscu. Balans = zmiana wartości tutaj (sprawdź: npm run sim).
// Nowa liczba = nowy klucz (zmiany addytywne, AGENTS.md zasada 6).

import type { MineMinigameId } from './ids.ts';

export const BALANCE = {
  // --- przebieg (rdzeń)
  lobbyMinElves: 2,
  maxElves: 4,

  // --- ruch i akcje (rdzeń)
  moveCooldownMs: 70,
  minigameMinMs: 1500,      // krótsza minigierka = odrzucona (ochrona przed oszukiwaniem)
  idleAfterMs: 5000,        // brak ruchu i akcji dłużej = bezczynność (statystyka)
  positionsEveryMs: 1000,   // co ile pozycje graczy trafiają do dziennika meczu
  // Ruch ciągły (docs/decisions/tech/2026-12-06-swobodny-ruch.md): pełne wychylenie joysticka = 1 pole na moveStepMs
  // (× moveCooldownMult pogody). 150 ms = dotychczasowe tempo trzymanego joysticka (REPEAT_MS telefonu), więc gra nie przyspiesza.
  moveStepMs: 150,
  elfRadius: 0.3,           // promień koła kolizji elfa (pola)
  stickTimeoutMs: 500,      // brak wiadomości `stick` dłużej = joystick puszczony (zgubione puszczenie, rozłączenie)
  stickBumpEveryMs: 700,    // najczęstsze „uderzenie” (TV) przy pchaniu joysticka w ścianę
  // Rozpęd joysticka: od zera do pełnej prędkości w stickAccelMs, z pełnej do zera w stickDecelMs (płynny start i stop
  // zamiast skoku prędkości w jednym takcie). Składowa prędkości w ścianę jest zerowana – rozpęd nigdy nie pcha w budynek.
  stickAccelMs: 80,
  stickDecelMs: 60,
  stickBumpAfterMs: 250,    // „uderzenie” (TV) dopiero po tylu ms ciągłego pchania w ścianę – muśnięcie rogu przy ślizgu nie trzęsie
  botGlideMs: 250,          // bot (krok po polu przez move) dojeżdża do środka pola w tyle ms – krócej niż botStepMs, więc nie zostaje w tyle

  // --- boty (rdzeń)
  botStepMs: 320,           // tempo bota zbliżone do człowieka z telefonem
  botMinigameMs: [2500, 4500] as const,
  botStashChance: 0.25 as number, // NORMA: szansa, że bot z prezentem niesie go do własnej daczy zamiast na stos
  botHeatLowFrac: 0.4,      // NORMA: ciepło poniżej tej części heatMax = bot z pustymi rękami idzie po węgiel
  botAvoidMs: 15000,        // NORMA: stacja nic nie zrobiła (zaślepka / zawał / brak drogi) = bot tyle czasu ją omija
  botWanderMs: 3000,        // NORMA: nie ma dokąd iść = bot tyle czasu błąka się jak dawniej, potem znów planuje

  // --- ciepło (kotłownia)
  heatStart: 70,            // ciepło na start partii (PROJEKT.md §11)
  // ================================================================ NORMA (docs/PROJEKT.md, §11 = liczby startowe)
  // --- przebieg
  days: 4,
  daySec: 90,
  daysChoices: [3, 4, 5] as const,        // ustawienie partii w poczekalni (USTAWIENIA na TV): liczba dni
  daySecChoices: [60, 90, 120] as const,  // ustawienie partii w poczekalni: długość dnia w sekundach
  eveningSec: 15,
  eveningFailSec: 5,        // wieczór po niewykonanym planie: tylko panel z wynikiem, bez głosowania
  verdictSec: 4,

  // --- cel dnia (§5): [plan, górna kreska] dla 4 elfów; inna liczba elfów: × goalScale, zaokrąglenie w górę
  // B6 (npm run sim, 200 partii, pogoda + utrudnienia): plan wykonany ~60% partii, górna kreska ~2× na partię.
  // Wąskie gardło to pakowalnia (~22 prezenty/dzień, wspólna dla wszystkich), nie liczba rąk – stąd skala 3 i 2 elfów blisko 1.
  goals: [[10, 15], [12, 16], [13, 18], [15, 20]] as const,
  goalScale: { 2: 0.8, 3: 0.95, 4: 1 } as const,

  // --- kotłownia (§4)
  heatMax: 100,
  heatDecayPerSec: 1.5, // było 1.0 – playtest: za łatwo
  heatPerCoal: 20,

  // --- pakowalnia (§4)
  packIntervalMs: 4000,
  pileMax: 6,

  // --- ulepszenia za górną kreskę (§5), kolejność w UPGRADE_IDS (ids.ts)
  upgradePiecDecayMult: 0.75,   // lepszy piec: ciepło spada o 25% wolniej
  upgradeTasmaIntervalMs: 3000, // szybsza taśma: prezent co 3 s
  upgradeKilofLevelDelta: -1,   // nowy kilof: minigierki o stopień łatwiejsze

  // --- minigierki w kopalni (§6): poziom wg dnia (dni 1–2 = poziom 1, dni 3–4 = poziom 2), minimum 1.
  // Łagodniej po playteście (docs/decisions/design/2026-12-06-latwiejsze-dni.md); poziom 3 zostaje w minigierkach (admin/testy).
  minigameLevelByDay: [1, 1, 2, 2] as const,
  // Minigierki, które kopalnia losuje: TYLKO te, które są już w rejestrze telefonu (src/client/phone/minigames/index.ts),
  // inaczej telefon pokaże „Brak minigierki”. Skala to zapasowa (BACKUP_MINIGAME) – nie losujemy jej.
  mineMinigames: ['szyb', 'lampy', 'wagonik'] as readonly MineMinigameId[],

  // --- pogoda (§7): od dnia 2, Lud wybiera z 2 kart
  weatherFromDay: 2,
  weatherCards: 2,
  mrozHeatDecayMult: 1.5,
  zamiecMoveCooldownMult: 1.4,
  odwilzHeatDecayMult: 0.6,
  odwilzCrackTiles: [3, 5] as const,

  // --- utrudnienia (§8)
  hazardsByDay: [0, 1, 2, 2] as const,
  hazardWindowSec: [20, 70] as const, // losowy moment w dniu
  zaspaTiles: [1, 2] as const,
  zaspaDigs: 3,                       // AKCJA ×3 (kilku elfów może kopać razem)
  stealTaps: 3,                       // kradzież ze stosu: AKCJA ×3 z pustymi rękami przy stosie
  stealTapWindowMs: 1500,             // … każda najwyżej tyle ms po poprzedniej, inaczej liczenie od nowa
  awariaSec: 15,
  zawalSec: 10,
  slizgawicaTiles: 3,
  slideTiles: 2,                      // wejście na ślizgawicę = poślizg o 2 pola

  // --- wieczór i Wigilia (§9–10)
  wrongVotePenalty: 1,                // głos na kogoś, kto dziś nic nie schował
  przodownikPoints: 5,                // najwięcej wykopanego węgla (remis: wszyscy z remisu)
  premiaPoints: 2,                    // dzień 4 do górnej kreski: każdy elf

  // --- stos Mikołaja: od ilu prezentów kolejny etap sprite'a (stos_1, stos_2, stos_3); 0 prezentów = stos_0
  stackStageFrom: [1, 5, 10] as const,

} as const;

export type Balance = typeof BALANCE;
