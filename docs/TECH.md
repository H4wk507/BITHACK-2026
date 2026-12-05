# NORMA: specyfikacja techniczna

Zasady gry: [`PROJEKT.md`](PROJEKT.md). Plan pracy: [`PLAN-PRACY.md`](PLAN-PRACY.md).
Budujemy na istniejącym kodzie w katalogu głównym repo (działa: telefony przez QR, tunel, ruch, stacje, fazy, logi, `/admin`, testy).

## 1. Technologie (bez zmian)

| Warstwa | Technologia |
|---|---|
| Serwer | Node.js ≥ 20, `ws` (WebSocket), `qrcode`; jeden proces, HTTP + WebSocket na jednym porcie (8788) |
| Dostęp z dowolnej sieci | `cloudflared` (tunel trycloudflare, TCP/HTTP2, IPv4) |
| Ekran gry (TV) | przeglądarka, czysty JS (moduły ES), `<canvas>` (izometria, pixel art) + HTML/CSS na HUD |
| Telefon | przeglądarka, czysty JS, HTML/CSS, Pointer Events; bez instalacji |
| Grafiki | PNG w `public/assets/` + `manifest.json` (magenta = kolor gracza) |
| Testy | `node:test` (logika), smoke test przez sieć, symulator botów |

Zasada: **serwer jest autorytatywny**, telefon wysyła tylko intencje, a serwer mówi mu, jaki ekran pokazać.

## 2. Architektura

```
telefony (join.html, js/phone.js, js/minigames/*)        ekran gry (host.html, js/host.js, js/render.js)
            │  WebSocket /ws (JSON)                                   │
            └──────────────────────┬──────────────────────────────────┘
                              server/hub.js        ← routing wiadomości, ekrany telefonów, komendy
                                   │
                         server/game/game.js       ← rdzeń: gracze, ruch, AKCJA, silnik faz, widoki
                ┌──────────┬───────┴───────┬──────────────┬──────────────┐
            stations/   phases/        mapgen.js     weather.js     hazards.js
                                   │
                         server/matchlog.js        ← dziennik meczu + podsumowanie
```

## 3. Zmiany w kodzie względem obecnego PoC (pliki w katalogu głównym)

### 3.1 Logika (`server/game/`)

| Plik | Zmiana |
|---|---|
| `balance.js` | nowe klucze z tabeli w sekcji 6; usunięte klucze poszlak i inspekcji |
| `game.js` | obiekty dynamiczne (utrudnienia) zmieniające `blocked`; stan minigierki gracza `p.minigame = { type, level, startedAt }`; `g.day` + cel dnia; `g.upgrades` (zbiór), `g.upgradeQueue`; `g.weather`; licznik węgla na gracza (Przodownik); rola gracza `p.role = 'elf' \| 'lud'` |
| `stations/kopalnia.js` | AKCJA nie daje węgla od razu: startuje minigierkę (`g.startMinigame(p)`); węgiel dopiero po `minigame_done` |
| `stations/pakowalnia.js` | **automat**: `tick` co `packIntervalMs` (gdy ciepło > 0, brak awarii) dodaje prezent do `g.eco.pile` (maks. `pileMax`); AKCJA = podnieś z kupki |
| `stations/stos.js` (nowy, zamiast `magazyn.js`) | AKCJA z prezentem: `g.eco.stack++` |
| `stations/zaspa.js` (nowy) | obiekt dynamiczny; AKCJA ×3 usuwa zaspę i odblokowuje pola |
| `stations/kotlownia.js` | spadek ciepła × mnożnik pogody × mnożnik pieca |
| `stations/dacza.js` | bez zmian (bez świadków) |
| `phases/dzien.js` (zamiast `praca.js`) | 90 s; tick stacji, pogody i utrudnień; na koniec: rzeczy z rąk przepadają, przerwanie minigierek |
| `phases/wieczor.js` (zamiast `inspekcja.js`) | ocena celu dnia (porażka → `koniec`), przyznanie ulepszenia; głosowanie elfów (`choice`); głosowanie Ludu na pogodę (`choice`) |
| `phases/werdykt.js` (zamiast `wynik.js`) | 4 s, wynik głosowania, ustawienie pogody na jutro |
| `phases/koniec.js` | Przodownik, Premia, ranking z ujawnieniem worków; wariant „Lista niegrzecznych”; ankieta |
| `clues.js` | **usunięty** |
| `mapgen.js` (nowy) | generator mapy (sekcja 4) |
| `weather.js` (nowy) | definicje pogód: mnożniki, losowanie kart, efekt odwilży (pęknięte pola) |
| `hazards.js` (nowy) | harmonogram utrudnień na dzień (liczba wg dnia, losowe chwile 20–70 s), start i koniec każdego |
| `bots.js` | kopanie: zamiast minigierki odczekanie 3–5 s; noszenie na stos; złodziej czasem do daczy; Lud-bot do testów |

### 3.2 Sieć (`server/hub.js`) i protokół

Nowe wiadomości (pełna lista: [`protocol.md`](protocol.md), do aktualizacji):

| Kierunek | `t` | Pola | Znaczenie |
|---|---|---|---|
| serwer → telefon | `screen` z `kind: 'minigame'` | `game` (`lampy` \| `szyb` \| `wagonik` \| `skala`), `level`, `seed` | pokaż minigierkę |
| telefon → serwer | `minigame_done` | `game`, `ms` | ukończona; serwer sprawdza: faza = dzień, gracz nadal przy kopalni, czas ≥ `minigameMinMs`, typ zgodny |
| telefon → serwer | `minigame_cancel` | | gracz przerwał (albo ruszył krzyżakiem: serwer przerywa sam) |
| telefon → serwer | `profile` | `+ role: 'elf' \| 'lud'` | dołączenie jako Lud |
| serwer → TV | `state` | `+ goal: { stack, plan, upper, reward }`, `weather`, `hazards`, `upgrades`, `pile`, `players[].mining` | nowe dane HUD i mapy |
| serwer → TV | `world` | mapa z generatora (zamiast stałego `content/map.json`) | po każdym starcie partii wysyłane ponownie |

### 3.3 Telefon (`public/`)

| Plik | Zmiana |
|---|---|
| `js/phone.js` | obsługa `kind: 'minigame'` (pełny ekran, przycisk ✕ = przerwij), przycisk „DOŁĄCZ JAKO LUD”, nagłówek z celem dnia |
| `js/minigames/lampy.js`, `szyb.js`, `wagonik.js`, `skala.js` (nowe) | każda: `start(container, { level, seed }, onDone)`; czysty DOM/CSS albo `<canvas>`, Pointer Events, bez bibliotek |
| `join.html` | kontener minigierki, styl kart pogody |

Interfejs minigierki (wspólny dla wszystkich):

```js
// public/js/minigames/<nazwa>.js
export default {
  id: 'lampy',
  title: 'PODŁĄCZ LAMPY',
  start(root, { level, seed }, done) { /* rysuje w root, woła done() po sukcesie */ return () => {/* sprzątanie */}; },
};
```

### 3.4 Ekran gry (`public/js/`)

| Plik | Zmiana |
|---|---|
| `render.js` | ikona ⛏️ nad kopiącymi; kupka prezentów przy pakowalni; stos rosnący w 4 etapach; zaspy, pęknięte pola, ślizgawica; efekt zamieci (cząsteczki + przyciemnienie części mapy); ulepszone budynki |
| `host.js` / `host.html` | pasek celu z kreskami PLAN i ULEPSZENIE; ikona pogody; komunikaty radia (utrudnienia, ulepszenia); panele wieczoru, werdyktu, Wigilii (ujawnienie worków), „Lista niegrzecznych”; licznik Ludu w panelu bocznym |

## 4. Generator mapy (`mapgen.js`)

1. Siatka 14×14 śniegu, seed z partii (`createRng`).
2. **Jezioro**: prostokąt 2×3–3×4 w losowym miejscu z dala od krawędzi.
3. **Budynki 2×2** w strefach (ćwiartki i środek), z ograniczeniami: kopalnia–kotłownia ≥ 6 pól, pakowalnia–stos ≥ 4, stos blisko środka.
4. **Dacze 1×1** w rogach (po jednej na elfa).
5. **Drogi** (`=`): najkrótsze ścieżki BFS między budynkami (tylko grafika, chodzić można wszędzie).
6. **Przeszkody**: 6–10 drzew i skał na wolnych polach, nie na drogach.
7. **Walidacja**: BFS z każdego punktu startu do pola obok każdego budynku i każdej daczy. Porażka = losuj ponownie (maks. 50 prób, potem mapa zapasowa `content/map.json`).
8. Test: 200 seedów → 200 poprawnych map, generacja < 20 ms.

Format wyniku: taki sam jak `content/map.json` (`w`, `h`, `ground`, `objects`, `spawns`), więc renderer i silnik się nie zmieniają.

## 5. Dziennik meczu i debugowanie

Zostaje wszystko z PoC (`logs/game-*.log`, `logs/match-*.jsonl`, `logs/summary-*.json`, `/admin`, `D` na TV, `SEED`, `SPEED`).
Nowe zdarzenia w dzienniku:

`map_generated` (seed, próby), `weather_set`, `hazard_start` / `hazard_end`, `minigame_start` / `minigame_done` (typ, poziom, czas) / `minigame_cancel` / `minigame_rejected` (za szybko, za daleko),
`coal_mined`, `coal_delivered`, `gift_spawned`, `gift_picked`, `gift_stacked`, `gift_stashed`, `day_result` (stos, plan, górna kreska, ulepszenie), `upgrade_unlocked`,
`vote`, `verdict`, `lud_vote`, `match_end`, `survey`.

Podsumowanie partii (nowe pola): czas minigierek na gracza (średni), procent czasu „w telefonie”, węgiel, kradzieże, wpadki, nadwyżka na stosie w każdym dniu.

Panel `/admin` (nowe przyciski): ustaw pogodę, wywołaj utrudnienie, daj ulepszenie, nowa mapa (seed), dodaj Lud-bota.

## 6. Nowe klucze `balance.js`

```js
days: 4, daySec: 90, eveningSec: 15, verdictSec: 4,
goals: [ { plan: 6, upper: 8 }, { plan: 9, upper: 12 }, { plan: 12, upper: 15 }, { plan: 15, upper: 18 } ], // dla 4 elfów
goalScale: { 2: 0.5, 3: 0.75, 4: 1 },
upgradeQueue: ['piec', 'tasma', 'kilof'], finalReward: 'premia', premiaPoints: 2,
heatStart: 70, heatMax: 100, heatDecayPerSec: 1.0, heatPerCoal: 20, piecDecayMult: 0.75,
packIntervalMs: 4000, tasmaIntervalMs: 3000, pileMax: 6,
minigameMinMs: 1500, minigameLevels: { lampy: [3, 4, 5], szyb: [6, 8, 10], wagonik: [1, 2, 3], skala: [8, 10, 12] },
weather: { mroz: { heatMult: 1.5 }, zamiec: { moveMult: 1.4 }, odwilz: { heatMult: 0.6, crackTiles: [3, 5] } },
hazardsPerDay: [0, 1, 2, 2], hazardWindowSec: [20, 70],
hazards: { zaspa: { actions: 3 }, awaria: { sec: 15 }, zawal: { sec: 10 }, slizgawica: { tiles: 3, slide: 2 } },
przodownikPoints: 5, wrongVotePenalty: 1,
```

## 7. Testy

| Rodzaj | Co sprawdza |
|---|---|
| `npm test` (jednostkowe) | minigierka: start, odrzucenie za szybkiego wyniku, przerwanie ruchem; automat pakowalni (kupka, maks., stop bez ciepła, awaria); stos i cel dnia (porażka, ulepszenie, Premia); głosowanie (większość, kara, brak większości); pogoda (mnożniki, pęknięcia); utrudnienia (zaspa ×3); generator (200 seedów, osiągalność); Przodownik (remis); pełna partia na udawanym zegarze |
| `npm run smoke` | serwer, strony, grafiki, TV + 2 telefony (w tym minigierka przez `minigame_done`) + Lud + 2 boty: pełna partia, dziennik, brak błędów |
| `npm run sim -- 200` | boty z różnymi rolami: % partii z wykonanym planem (cel: 50–75%), średnia nadwyżka, ulepszenia na partię, kradzieże |
