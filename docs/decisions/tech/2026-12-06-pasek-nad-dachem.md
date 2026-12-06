# Pasek nad budynkiem stoi nad dachem bryły, nie nad czubkiem sprite'a

Data: 2026-12-06
Status: przyjęta
Autor: @jaqbp
Dotyczy: `src/client/host/render.ts` (`roofRow`, pozycja `ObjBar`), `e2e/ekran.spec.ts`

## Kontekst

Pasek (`ObjectOverlay.bar`) stał 9 pikseli planszy nad górną krawędzią sprite'a. Sprite kotłowni (64×88) ma nad dachem
wysoki słup dymu, więc pasek wisiał wysoko nad budynkiem, obok flagi Stosu Mikołaja – wyglądał jak pasek stosu.

## Decyzja

Pasek stoi tuż nad dachem: dolna krawędź obrysu 1 u nad pierwszym wierszem sprite'a (klatka 0), w którym
nieprzezroczyste piksele zajmują ≥ 40% szerokości klatki. Wiersz liczony raz na obraz (mapa w pamięci, czyszczona
przy podmianie grafik); obraz bez dostępu do pikseli = góra sprite'a jak dawniej.

## Dlaczego

- Działa dla każdego budynku i każdej podmiany PNG bez nowego pola w manifeście (obszar `grafika`) ani w protokole.
- Rozważono stałą wysokość nad podstawą budynku – odrzucone: budynki mają różną wysokość, pasek wisiałby w powietrzu
  albo wchodził w dach. Rozważono pole `barY` w manifeście – wymaga zmian poza obszarem `ekran` i pamiętania przy każdym PNG.

## Konsekwencje

- Wąskie ozdoby nad dachem (dym, komin, flaga) mogą być przykryte paskiem – to zamierzone.
- e2e „pasek nad kotłownią …” (1920×1080, 1280×720) wyznacza bryłę kotłowni z pikseli (plansza z budynkiem i bez)
  i sprawdza: środek paska w zakresie x budynku, dół paska nad dachem w odstępie ≤ 4 u, pasek poniżej czubka dymu.
