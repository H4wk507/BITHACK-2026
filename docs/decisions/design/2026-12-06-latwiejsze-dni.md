# Łagodniejsza krzywa poziomów minigierek w kolejnych dniach

Data: 2026-12-06
Status: przyjęta
Autor: @jaqbp
Dotyczy: `src/server/game/balance.ts` (`minigameLevelByDay`), `src/server/game/stations/kopalnia.ts`, `docs/PROJEKT.md` §6

## Kontekst

Playtest na prawdziwych telefonach: „na małych telefonach ma być czytelne; możesz nieco uprościć minigierki,
żeby nie były tak trudne w kolejnych dniach”. Dotąd poziom szedł 1 → 2 → 3 → 3, więc już od dnia 3 gracze
dostawali najtrudniejszy wariant, akurat wtedy, gdy na TV dzieje się najwięcej (pogoda, większy plan).

## Decyzja

Decyzja człowieka (właściciela zadania) po playteście:

- `minigameLevelByDay`: **[1, 1, 2, 2]** (było [1, 2, 3, 3]) – dni 1–2 poziom 1, dni 3–4 poziom 2.
- Nowy kilof dalej obniża poziom o 1, minimum 1 (z kilofem cała gra na poziomie 1).
- Poziom 3 zostaje w minigierkach (admin, e2e), ale w normalnej partii nie wypada.

## Dlaczego

Dzień 2 to dopiero drugi kontakt z minigierkami (wiele osób gra pierwszy raz) – zostaje poziom 1.
Wzrost trudności dnia 3–4 robi plan i pogoda, minigierka ma tylko lekko przyspieszyć tempo.
Rozważone [1, 2, 2, 3]: zostawia „ścianę” w ostatnim dniu, której playtest właśnie dotyczył – odrzucone.
Boty: czas minigierki bota (`botMinigameMs`) nie zależy od poziomu, więc symulacja balansu się nie zmienia.

## Konsekwencje

- `docs/PROJEKT.md` §6 (kolumny „Dzień 1 / Dzień 2 / Dzień 3–4”) jest nieaktualny – do poprawienia przez właściciela dokumentu.
- Ulepszenie „kilof” jest słabsze (obniża z 2 do 1 tylko w dniach 3–4) – jeśli przestanie być wybierane, do przemyślenia.
