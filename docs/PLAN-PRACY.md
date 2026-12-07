# NORMA: plan pracy (granularne zadania)

Zasady gry: [`PROJEKT.md`](PROJEKT.md) · technika i API rdzenia: [`TECH.md`](TECH.md) · jak dodać stację/fazę/minigierkę: [`rozbudowa.md`](rozbudowa.md).

**Stan wyjściowy:** gotowy rdzeń w TypeScript (sieć, telefony przez QR, ruch, AKCJA, minigierki, fazy, HUD/panele z serwera, logi, `/admin`, testy)
i jeden przykład (stacja `skrzynka`, minigierka `klik`, fazy `runda`/`koniec`). Poniżej wszystko, co trzeba dobudować, żeby powstała NORMA.

## Stan zadań (6.12.2026, rano)

Źródło: GitHub Issues (`gh issue list --state all`). Kolumna **Stan** w tabelach niżej: **gotowe** = issue zamknięte, zmiana w `main`.

| Etap | Gotowe | Otwarte |
|---|---|---|
| 1 · Rdzeń gry (M1) | R1–R10, S1–S6, F1–F6, M1–M5, E1–E4, G0, Q1–Q3 | – |
| 2 · Losowość (M2) | B1–B6, E5, G1 | – |
| 3 · Szlif i pokaz (M3) | E6 (muzyka + efekty) | G2 (#24, własne grafiki; w toku PR-y #161, #163), T1 (#26), Q4 (#27), Q5 (#28) |

Poza planem, już w `main` (po playtestach): joystick w 8 kierunkach zamiast krzyżaka, wygodny układ poziomy i małe telefony od 320×568,
pikselowy interfejs (`public/assets/ui/pixel.css`) i pikselowe ikony zamiast emoji, wyrzucanie gracza z lobby (klik na TV, `/admin`),
łatwiejsze minigierki w kolejnych dniach (`docs/PROJEKT.md` §6), przeładowanie stron po restarcie serwera z nowym kodem (`version.json`).

## Jak czytać zadania

- **ID** (np. `S2`) – do commitów i issues. **Obszar** = etykieta `mod:<obszar>` (lista w `AGENTS.md`).
- **Gotowe, gdy** – zawsze dodatkowo: test nowego zachowania (`AGENTS.md`, „Testy”) i `tools/verify.sh` przechodzi (też CI w PR).
- **Zależy** – nie zaczynaj przed ukończeniem tych zadań (albo pracuj na atrapach: test jednostkowy, boty, `/admin`).
- **[L]** = dotyka rdzenia albo protokołu (obszar `rdzen`): kontrakt ustala się z człowiekiem, zanim inne obszary na nim oprą pracę.

## Role (propozycja)

| Osoba | Zakres | Zadania |
|---|---|---|
| **A** | rdzeń i fazy | R*, F* |
| **B** | stacje, losowość, boty | S*, B*, Q2 |
| **C** | telefon i minigierki | M*, T* |
| **D** | ekran gry, grafika, dźwięk, prezentacja | E*, G*, Q1, Q4 |

---

## Etap 1 · Rdzeń gry (M1: pełna partia NORMY na stałej mapie)

### R · Fundamenty gry (A) [L]

| ID | Obszar | Pliki | Zadanie | Gotowe, gdy | Zależy | Czas | Stan |
|---|---|---|---|---|---|---|---|
| R1 | rdzen | `ids.ts` | `PHASE_IDS`: `lobby, dzien, wieczor, werdykt, wigilia`; `STATION_TYPES`: `kopalnia, kotlownia, pakowalnia, stos, dacza, zaspa` (przykład `skrzynka` zostaje do R6) | kompilator wskazuje brakujące rejestry (to oczekiwane) | – | 15 min | gotowe |
| R2 | rdzen | `vars.ts` | `PlayerVars`: `sack`, `coalMined`, `vote`, `survey`, `lastMinigame`; `GameVars`: `heat`, `stack`, `pile`, `upgrades`, `upgradeQueue`, `weather`, `nextWeather`, `pakBrokenUntil`, `mineClosedUntil`, `dayResult` + wartości domyślne | typy kompilują się | – | 30 min | gotowe |
| R3 | rdzen | `events.ts` | zdarzenia: `coal_mined`, `coal_delivered`, `gift_spawned`, `gift_picked`, `gift_stacked`, `gift_stashed`, `day_result`, `upgrade_unlocked`, `vote`, `verdict`, `weather_set`, `hazard_start`, `hazard_end`, `moved` | typy kompilują się | – | 20 min | gotowe |
| R4 | rdzen | `balance.ts` | klucze z `PROJEKT.md` §11: dni, czasy faz, `goals`, `goalScale`, ciepło, pakowalnia, poziomy minigierek, pogoda, utrudnienia, Przodownik, Premia, kara za zły głos | wszystkie liczby z GDD w jednym miejscu | – | 30 min | gotowe |
| R5 | rdzen | `content/map.json` | mapa zapasowa 14×14: kopalnia, kotłownia, pakowalnia, stos (2×2), 4 domki (`dacza`) ze `slot` 0–3 w rogach, drzewa, jezioro | test mapy przechodzi | R1 | 30 min | gotowe |
| R6 | rdzen | przykład + testy | usunięcie przykładu (`skrzynka`, `klik`, `runda`, `koniec`) | zero odwołań do przykładu, testy przepisane | S1–S5, F1–F5 | 30 min | gotowe |
| R7 | rdzen | `game.ts` | `g.addObject(obj)` / `g.removeObject(id)` (zaspy jako obiekty z AKCJĄ) + ponowne wysłanie `world` do TV | test: obiekt blokuje i znika | – | 45 min | gotowe |
| R8 | rdzen | `game.ts` | `g.modifiers.moveCooldownMult` (zamieć spowalnia elfy) | test: wolniejszy ruch przy mnożniku 1,4 | – | 20 min | gotowe |
| R9 | rdzen | `game.ts`, `events.ts` | zdarzenie `moved` po każdym kroku + `g.slide(p, dir, pola)` (ślizgawica) | test: poślizg o 2 pola, stop na przeszkodzie | R3 | 45 min | gotowe |
| R10 | rdzen | `shared/map.ts`, `render.ts` | znak podłoża `_` = lód przechodni (odwilż zamienia pola w przerębel przez `blockTile`) | mapa z `_` się wczytuje i rysuje | – | 20 min | gotowe |

### S · Stacje (B)

| ID | Obszar | Pliki | Zadanie | Gotowe, gdy | Zależy | Czas | Stan |
|---|---|---|---|---|---|---|---|
| S1 | stacja-kotlownia | `stations/kotlownia.ts` | AKCJA z węglem: ciepło + `heatPerCoal` (maks.), `stat coalDelivered`; `tick`: spadek × pogoda × piec; `overlay`: pasek ciepła; label „DORZUĆ WĘGIEL” / null | test: spadek, dorzucenie, maksimum | R2, R4 | 45 min | gotowe |
| S2 | stacja-kopalnia | `stations/kopalnia.ts` | AKCJA: `startMinigame` z losową z `lampy/szyb/wagonik` (nie tą samą co ostatnio), poziom = dzień (−1 z kilofem); `minigameDone`: węgiel do rąk, `coalMined++`; nieczynna przy zawale; label „KOP” / „RĘCE PEŁNE” | test: minigierka → węgiel, pełne ręce blokują | R2, R4 | 1 h | gotowe |
| S3 | stacja-pakowalnia | `stations/pakowalnia.ts` | `tick`: co `packIntervalMs` (z taśmą krócej) prezent na kupkę (maks. `pileMax`), gdy ciepło > 0 i brak awarii; AKCJA: podnieś; `overlay`: kupka + „ZAMARZNIĘTA”/„AWARIA” | test: bez ciepła nic, limit kupki | S1 | 1 h | gotowe |
| S4 | stacja-stos | `stations/stos.ts` | AKCJA z prezentem: `stack++`, `gift_stacked`; `overlay`: sprite wg etapu stosu (4 etapy) | test: stos rośnie | R2 | 30 min | gotowe |
| S5 | stacja-dacza | `stations/dacza.ts` | tylko własna (`obj.slot === p.slot`): `sack++`, `addScore +1`, `gift_stashed`; cudza: `blocked` | test: własna / cudza | R2 | 30 min | gotowe |
| S6 | stacja-zaspa | `stations/zaspa.ts` | AKCJA ×N (licznik na obiekcie, kilku elfów naraz), potem `removeObject`; label „ODKOP 1/3” | test: 3 akcje usuwają zaspę | R7 | 45 min | gotowe |

### F · Fazy (A)

| ID | Obszar | Pliki | Zadanie | Gotowe, gdy | Zależy | Czas | Stan |
|---|---|---|---|---|---|---|---|
| F1 | faza-dzien | `phases/dzien.ts` | 90 s; `enter`: dzień++, stos = 0, komunikat; `hud`: pasek celu z kreskami NORMA i PONAD NORMĘ (dawniej PLAN i ULEPSZENIE) + ciepło; `phoneInfo`: „niesiesz · twoje prezenty · cel”; `exit`: rzeczy z rąk przepadają | test: koniec dnia czyści ręce | R1–R4, S1–S5 | 1 h | gotowe |
| F2 | faza-dzien | `phases/dzien.ts` | cel dnia: norma i „ponad normę” (górna kreska) z `goals` × `goalScale`; kolejka ulepszeń; dzień 4: Premia | test dla 2, 3 i 4 elfów | F1 | 45 min | gotowe |
| F3 | faza-wieczor | `phases/wieczor.ts` | ocena dnia (poniżej normy → `wigilia` z porażką, ponad normę → ulepszenie); głosowanie elfów (`choice`: wszyscy + NIKOGO, koniec przed czasem, gdy wszyscy zagłosują); `panel`: wynik dnia, „głosy x/n” | test: porażka, ulepszenie, głosy | F2 | 1 h | gotowe |
| F4 | faza-werdykt | `phases/werdykt.ts` | większość wszystkich podłączonych elfów; wydany traci schowane prezenty; zły głos −1; `panel` + karta na telefonie | test: większość, brak większości, kara | F3 | 45 min | gotowe |
| F5 | faza-wigilia | `phases/wigilia.ts` | Przodownik +5 (remisy), Premia +2, ranking z ujawnieniem schowanych prezentów; wariant „Lista niegrzecznych”; ankieta (z `koniec.ts`) | test: remis Przodownika, porażka | F3 | 1 h | gotowe |
| F6 | faza-lobby | `phases/lobby.ts` | panel z 3 zdaniami zasad z `GAME.md`, licznik elfów i widzów | widać na TV | – | 15 min | gotowe |

### M · Minigierki na telefonie (C)

Wspólne wymagania: 3–5 s, jeden gest, elementy ≥ 64 px, Pointer Events, poziom z `ctx.level`, układ z `ctx.rng()`, sprzątanie w funkcji zwrotnej.
Szablon: `src/client/phone/minigames/_template.ts`, rejestr: `minigames/index.ts`.

| ID | Obszar | Pliki | Zadanie | Gotowe, gdy | Zależy | Czas | Stan |
|---|---|---|---|---|---|---|---|
| M1 | minigierka-lampy | `minigames/lampy.ts` | „Podłącz lampy”: przeciągnij kabel do gniazda w tym samym kolorze; 3/4/5 kabli (po playteście: 2/2/3 kable na 3×3/3×4/3×5) | gra się jedną ręką | – | 1,5 h | gotowe |
| M2 | minigierka-szyb | `minigames/szyb.ts` | „Otwórz szyb”: tapnij 1…N po kolei, pomyłka = od nowa; N = 6/8/10 (po playteście: N = 5/6/7, pomyłka = krótka kara, postęp zostaje) | jw. | – | 45 min | gotowe |
| M3 | minigierka-wagonik | `minigames/wagonik.ts` | „Wypchnij wagonik”: przeciągnij do prawej krawędzi, tapnij 1/2/3 kamienie na torach (po playteście: 1/2/2 zwrotnice, 1 na kamień) | jw. | – | 1,5 h | gotowe |
| M4 | minigierka-skala | `minigames/skala.ts` | zapasowa „Rozbij skałę”: N tapnięć (8/10/12; po playteście 6/7/8), skała pęka wizualnie | jw. | – | 30 min | gotowe |
| M5 | telefon | `phone/screens/minigame.ts` | animacja sukcesu (0,3 s) przed powrotem do krzyżaka; obrót ekranu | brak „mignięcia” | M1 | 30 min | gotowe |

### E · Ekran gry (D)

| ID | Obszar | Pliki | Zadanie | Gotowe, gdy | Zależy | Czas | Stan |
|---|---|---|---|---|---|---|---|
| E1 | ekran | `host.html`, `host/main.ts` | czytelność z 3 m: większe liczby celu, wyraźne kreski NORMA / PONAD NORMĘ, kolor paska ciepła wg wartości | test na rzutniku | F1 | 45 min | gotowe |
| E2 | ekran | `host/render.ts` | kilof nad kopiącym większy i animowany (widać, kto nie patrzy na TV) | widać z daleka | S2 | 30 min | gotowe |
| E3 | ekran | `host/main.ts`, `host.html` | panele wieczoru, werdyktu i Wigilii: tabela z kolumnami (prezenty, Przodownik, Premia, razem) | jury rozumie bez komentarza | F3–F5 | 1 h | gotowe |
| E4 | ekran | `host/main.ts` | komunikaty radia: większe, ikona typu, wjazd z boku | czytelne | – | 30 min | gotowe |
| G0 | grafika | `public/assets/`, `tools/make-placeholders.ts` | sprite'y zastępcze dla `stos` i `zaspa` (+ wpisy w `manifest.json` z `label`) | smoke: wszystkie pliki istnieją | – | 30 min | gotowe |

### Q · Jakość

| ID | Obszar | Pliki | Zadanie | Gotowe, gdy | Zależy | Czas | Stan |
|---|---|---|---|---|---|---|---|
| Q1 | testy | `test/smoke.ts` | smoke na zasady NORMY: telefony kopią (minigierki), noszą węgiel i prezenty, głosują; zdarzenia NORMY w dzienniku | `npm run smoke` zielony | etap 1 | 1 h | gotowe |
| Q2 | boty | `src/server/game/bots.ts` | strategia NORMY: węgiel → kotłownia, prezent → stos (czasem domek), mało ciepła → kopalnia, kupka → podnieś; głos losowy | `npm run sim` kończy partie bez błędów | S1–S5, F1–F4 | 1,5 h | gotowe |
| Q3 | wszyscy | – | **playtest M1** w 4 osoby (2 partie), notatki, ankieta | lista 5 największych problemów | etap 1 | 45 min | gotowe |

**Kamień milowy M1:** pełna partia NORMY (4 dni) na stałej mapie, 4 telefony, minigierki, głosowanie, Wigilia. Około 4 h przy 4 osobach.

---

## Etap 2 · Losowość (M2: każda partia inna)

| ID | Obszar | Pliki | Zadanie | Gotowe, gdy | Zależy | Czas | Stan |
|---|---|---|---|---|---|---|---|
| B1 | mapa | `src/server/game/mapgen.ts`, `map.ts` | generator: jezioro 2×3–3×4 (`_`), budynki 2×2 w strefach (kopalnia–kotłownia ≥ 6 pól, pakowalnia–stos ≥ 4, stos blisko środka), domki w rogach, drogi BFS, 6–10 przeszkód; `checkReachability`, ponawianie do 50 prób, potem mapa zapasowa | test: 200 seedów = 200 poprawnych map, < 20 ms każda | R5, R10 | 2 h | gotowe |
| B2 | mapa | `src/server/hub.ts` [L], `phases/lobby.ts` | nowa mapa przy starcie partii (seed partii) | każda partia inna, ten sam seed = ta sama mapa | B1 | 30 min | gotowe |
| B3 | pogoda | `src/server/game/weather.ts` | mróz / zamieć / odwilż (mnożniki z `balance`), losowanie 2 kart bez powtórki, zastosowanie na starcie dnia (`modifiers`, pęknięte pola lodu), `weatherFx` dla TV | test każdej pogody | R8, R10 | 1,5 h | gotowe |
| B4 | faza-wieczor | `phases/wieczor.ts` | widzowie: `ludPhone` z 2 kartami pogody, `choose` dla `role === 'lud'`; bez widzów losowo; wynik w `nextWeather` | 3 telefony widzów wybierają pogodę | B3, F3 | 45 min | gotowe |
| B5 | pogoda | `src/server/game/hazards.ts` | harmonogram utrudnień (0/1/2/2 na dzień, chwila 20–70 s): zaspa (`addObject`), awaria pakowalni, zawał kopalni, ślizgawica (`moved` + `slide`); komunikaty radia | test każdego utrudnienia | R7, R9, S3, S6 | 2 h | gotowe |
| B6 | boty | `tools/sim.ts`, `balance.ts` | strojenie: norma wykonana w 50–75% partii, ok. 1–2 ulepszenia na partię | raport `npm run sim -- 200` w opisie PR | Q2, B3, B5 | 1 h | gotowe |
| E5 | ekran | `host/render.ts`, `shared/protocol.ts` [L] | efekty pogody: mróz (szron na brzegach), zamieć (jest), odwilż (krople, pęknięcia); nowe `weatherFx: 'frost'` | widać różnicę dni | B3 | 1 h | gotowe |
| G1 | grafika | `public/assets/` | sprite'y: stos (4 etapy), prezent na kupce, przerębel, ślizgawica, zepsuta pakowalnia, ulepszone budynki (piec, taśma, kilof), ikony pogody | smoke: wszystkie pliki istnieją | – | 2 h | gotowe |

**Kamień milowy M2:** losowa mapa, pogoda wybierana przez widzów, utrudnienia. Playtest nr 2.

---

## Etap 3 · Szlif i pokaz (M3: zamrożenie funkcji)

| ID | Obszar | Pliki | Zadanie | Gotowe, gdy | Czas | Stan |
|---|---|---|---|---|---|---|
| G2 | grafika | `public/assets/` | podmiana placeholderów na własne grafiki (`docs/assets.md`) | gra wygląda spójnie | wg czasu | otwarte |
| E6 | ekran [L] | `shared/protocol.ts`, `host/` | dźwięk: muzyka + 6 efektów (kopanie, stos, kradzież, alarm, pogoda, werdykt), wyciszenie klawiszem `M` | licencje w README | 1,5 h | gotowe |
| T1 | telefon | `src/client/phone/` | test na iPhonie i Androidzie: dotyk, wibracje, obrót, wygaszanie ekranu | lista poprawek zrobiona | 1 h | otwarte |
| Q4 | wszyscy | – | nagranie partii (mp4, zapas na pokaz), slajdy, README dla jury | gotowe przed oddaniem | 2 h | otwarte |
| Q5 | wszyscy | – | oddanie: repo publiczne, formularz (wysyłamy do 10:30, termin 11:15) | wysłane | 15 min | otwarte |

---

## Kamienie milowe

| Kamień | Kryterium |
|---|---|
| **M1** | pełna partia NORMY na stałej mapie z 4 telefonami; `tools/verify.sh` zielony |
| **M2** | losowa mapa, pogoda (widzowie), utrudnienia; `npm run sim` stroi normę na 50–75% |
| **M3** | zamrożenie funkcji: tylko poprawki, grafiki, dźwięk, balans |
| **Oddanie** | repo publiczne + prezentacja (formularz do 6.12.2026, 11:15) |

## Kolejność startowa (pierwsze 2 godziny)

1. **A:** R1 → R2 → R3 → R4 (fundamenty, ok. 1,5 h), potem F1.
2. **B:** R5 (mapa) → S4, S5 (proste stacje) → S1 → S3 → S2.
3. **C:** M2 (najprostsza) → M1 → M3 (minigierki nie zależą od niczego).
4. **D:** G0 (grafiki zastępcze) → E1 → E2.
