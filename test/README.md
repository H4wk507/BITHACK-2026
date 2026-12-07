# Testy: ocena, zasady, refaktor bez psucia logiki

Stan na 2026-12-05 (branch `testy/jakosc-testow`). Jak uruchamiać i co jest obowiązkowe: `AGENTS.md`, sekcja „Testy”.
Decyzja techniczna: `docs/decisions/tech/2026-12-05-testy-mutacyjne-i-wzorzec.md`.

## Werdykt w skrócie

Pokrycie linii testami logiki wynosi **~97%**, ale to liczba myląca. Partie botów (`niezmienniki`, `kontrakty`, `sim`)
przechodzą przez prawie cały kod, tylko że mało asercji sprawdza wynik. Dlatego zmierzyłem testy **mutacjami**: celowo
psułem logikę (np. `>=` → `>`, usunięcie linii) i sprawdzałem, czy któryś test padnie.

| Obszar | Celowe błędy złapane PRZED | PO tej zmianie |
|---|---|---|
| rdzeń `game.ts` (40 ręcznych mutacji) | **15/40 (38%)** | 37/40* (+2 testy dopisane po pomiarze) |
| sieć `hub.ts` (10 ręcznych mutacji, smoke) | **1/10** | 9/10 (nowy test + smoke) |
| fazy, stacje, pogoda, mapa, protokół, util (39) | 25/39 (64%) | 34/39* |
| `werdykt.ts`, automatycznie (`mutacje.ts`, 59) | 37/59 (63%) | 46/59* |

\* Pozostałe to prawie wyłącznie **mutacje równoważne** (zmiana kodu bez zmiany zachowania, np. podwójne zabezpieczenie)
albo ścieżki, do których gra nie dochodzi (np. `minigameDone` w fazie bez AKCJI: zmiana fazy i tak przerywa minigierkę).

**Ogólnie:**
- **Testy stacji i faz są dobre.** Werdykt, Wigilia, kopalnia, zaspa, stos, domek (`dacza`), pakowalnia i pogoda sprawdzają to,
  co widzi gracz: schowane prezenty, punkty, podpisy AKCJI, nakładki na TV, zdarzenia. Mają udawany zegar i seed.
- **Rdzeń był testowany przypadkiem.** Błędy, które przechodziły niezauważone: TV nie widzi, co elf niesie; nowa partia
  zostawia schowane prezenty z poprzedniej; pauza zjada czas fazy; stacje „tykają” w nocy (ciepło spadałoby w werdykcie);
  `exit()` fazy nie jest wołane; prędkość gry ignorowana przy minigierce; rozłączeni wyrzucani w trakcie partii;
  elf → widz zostaje na mapie; brak limitu elfów.
- **Sieć była nietestowana.** Smoke sprawdza, że „nic nie wybuchło”, a nie kto dostaje jaką wiadomość. Przechodziło
  np.: ekran gry przez tunel bez klucza hosta, dwa połączenia tego samego gracza, telefon bez ekranu po powrocie,
  TV bez nowej zaspy na mapie, nowa mapa w trakcie partii, rozłączenie niewidoczne w grze.
- **Smoke i e2e** są cenne jako test „całość działa w prawdziwej sieci / przeglądarce”, ale nie zastępują testów zachowania.

## Słabe miejsca, które zostały (do decyzji / do poprawy przez właścicieli)

1. ~~`test/engine.test.ts` „pauza: … skip w pauzie”: `assert.ok(remaining <= fresh)` przechodziło także przy błędzie~~
   (`fresh` było już zawyżone). Poprawione: dokładne porównanie z `durationMs` nowej fazy.
2. ~~Testy oparte na przykładowych `skrzynka` / `klik` / `runda` / `koniec`~~: usunięte razem z przykładem w R6.
3. `test/mapa.test.ts` „200 seedów … < 20 ms”: pomiar czasu. Pod obciążeniem CPU (np. równoległe testy) dał
   fałszywy alarm, padł bez związku ze zmianą. Do rozważenia: większy próg albo osobny benchmark.
4. `test/boty.test.ts` podmienia stacje na atrapy w rejestrze `STATIONS`. Boty są testowane na kontrakcie
   (podpis AKCJI + skutek), a nie na prawdziwych stacjach. To zamierzone, ale zmiana prawdziwej stacji nie wywróci
   testu botów: tę lukę zatyka `niezmienniki` + złoty wzorzec.
5. **Pytanie do człowieka (design):** w `werdykt.ts` elf, który głosuje na samego siebie, nie dokłada głosu do
   większości. Jeśli jednak ktoś inny też na niego zagłosował, a on dziś nic nie schował, głosujący na siebie dostaje
   karę „zły głos”. Czy tak ma być? Test tego nie przesądza.

## Co dodałem

| Plik | Co sprawdza |
|---|---|
| `test/rdzen-hub.test.ts` (17 testów, <1 s) | `hub.ts` przez prawdziwe WebSockety: dołączenie, kolory, komplet, ruch i „bump”, AKCJA bez skutku, minigierka przez telefon, wibracje, rozłączenie i powrót, drugie urządzenie (4001), klucz hosta przez tunel, telefon bez komend hosta, start z TV, mapa po zaspie i w lobby, nowa mapa tylko w lobby, złe / za duże / binarne wiadomości |
| `test/rdzen-gra.test.ts` (19 testów) | kontrakt `game.ts`: wynik ≥ 0, komplet elfów, elf ↔ widz, usuwanie rozłączonych, obrót i uderzenie na TV, AKCJA w stronę patrzenia, teleport, prędkość a minigierka, co widzi TV, kolejność `exit → cancel → enter → phase`, koniec fazy co do takt, pauza (3 przypadki), takt stacji tylko w fazach z AKCJĄ, dziennik pozycji i bezczynność, czysta nowa partia, reset, komunikaty na TV |
| `test/rdzen-util.test.ts` | `plural` (12–14, 22–24), izolacja błędów w szynie zdarzeń, `rng` (powtarzalność, permutacje) |
| `test/stacja-pakowalnia-takt.test.ts` | taśma przy taktach niedzielących odstępu, odstęp po pełnej kupce |
| dopisane: `faza-werdykt`, `faza-wigilia`, `pogoda`, `mapa`, `protocol` | widoki werdyktu (telefon, widz, TV), głos na siebie, blokada ruchu; remis „WYGRAŁEŚ!”, boty bez ankiety; lód pod elfem; zamurowany domek; granice komend admina |
| `test/wzorzec.ts` | złoty wzorzec na czas refaktoru (niżej) |
| `test/mutacje.ts` | testy mutacyjne dowolnego pliku (niżej) |

`npm test`: +50 testów (po rebase na main razem 221), czas bez zmian (~1–2 s, pliki idą równolegle). **CI nie zwalnia:** `mutacje.ts`
i `wzorzec.ts` nie są ani w `npm test`, ani w CI.

## Refaktor bez psucia logiki: procedura

Testy mutacyjne trwają długo (ok. 1–2 s na mutację, a `hub.ts` ma ich ponad 200, czyli kilkanaście minut). Dlatego
nie ma ich w CI: uruchamiaj je na jednym pliku, który refaktorujesz, i najlepiej na jego testach (`--test`) albo na
fragmencie (`--linie`).

1. **Zanim ruszysz kod:** `npx tsx test/wzorzec.ts zapisz`. Nagrywa 12 partii botów (2–4 boty, różne seedy,
   prędkość ×3, losowa mapa): każde zdarzenie gry plus co sekundę gry stan TV, ekrany telefonów i stan admina
   → `logs/wzorzec/`.
2. **Sprawdź, czy testy pilnują plików, które ruszasz:** `npx tsx test/mutacje.ts src/server/game/game.ts`
   (opcje: `--linie 300-420`, `--test "<polecenie>"`, np. szybciej dla huba:
   `--test "node --import tsx --test test/rdzen-hub.test.ts"`). Gdy przeżywa mutacja w kodzie, który zmieniasz,
   a nie jest równoważna, **najpierw dopisz test**.
3. Refaktoruj małymi krokami, po każdym `npm test` (1–2 s).
4. **Po refaktorze:** `npx tsx test/wzorzec.ts`. Ma wyjść „Wszystkie partie identyczne jak przed zmianą”. Inaczej
   dostaniesz pierwszą różnicę w każdej partii (takt, faza, zdarzenie, wartość PRZED i PO). Różnica = błąd albo
   zamierzona zmiana (wtedy nagraj wzorzec od nowa).
5. `tools/verify.sh` (smoke + e2e w przeglądarce).

Wzorzec widzi tylko to, co robią boty: pełną pętlę NORMY (dzień → wieczór z głosowaniem i pogodą → werdykt → … →
Wigilia), kopalnię, kotłownię, pakowalnię, stos, domki i utrudnienia. Czego boty nie robią (np. ankieta, widzowie,
pauza, rozłączenia, sieć), tego pilnują testy jednostkowe i `rdzen-hub.test.ts`.

## Jak pisać testy, które coś testują

- **Test musi paść, gdy zepsujesz zachowanie.** Sprawdź to raz: zepsuj kod ręcznie albo użyj `mutacje.ts`.
  Test, który przechodzi przy zepsutym kodzie, daje fałszywe poczucie bezpieczeństwa.
- **Dokładne wartości, nie nierówności.** `assert.equal(remaining, full)` zamiast `assert.ok(remaining <= fresh)`.
  Nierówności tylko tam, gdzie jest losowość, i wtedy z sensownym zakresem.
- **Sprawdzaj to, co widzi gracz:** `phoneScreen()`, `hostState()`, punkty i schowane prezenty, zdarzenia (`g.bus.on`).
  Nie prywatne pola.
- **„Nie wybucha” to nie test zachowania.** Kontrakty i niezmienniki łapią crashe, ale nie powiedzą, że wydany elf
  stracił schowane prezenty.
- **Uważaj na oczekiwanie 0.** Test, który oczekuje 0 (albo pustej listy), przechodzi też wtedy, gdy kod nic nie robi.
  Ustaw dane tak, żeby poprawny wynik był niezerowy.
- **Czas tylko udawany:** zegar z `setup()` / `scenario()`. W teście sieci pętle huba idą na `mock.timers`.
- **Nie zakładaj konkretnej fazy po starcie, gdy nie musisz:** faza z AKCJĄ to ta po `g.start()`,
  minigierka to kopalnia.

## Jak czytać wynik `mutacje.ts`

„Przeżyła” oznacza jedno z trzech:
1. **Dziura w testach.** Zachowanie się zmieniło, a żaden test tego nie sprawdza. Dopisz test.
2. **Mutacja równoważna.** Kod inny, zachowanie to samo, np. `if (lost <= 0) return 0` → `if (lost < 0)`
   (przy 0 i tak nic się nie dzieje) albo podwójne sprawdzenie roli w hubie. Zostaw.
3. **Kod obronny / nieosiągalny.** Np. `if (!v)` w widoku werdyktu, gdy `enter()` zawsze ustawia `v`. Zostaw,
   ewentualnie usuń przy refaktorze, skoro nic go nie używa.
