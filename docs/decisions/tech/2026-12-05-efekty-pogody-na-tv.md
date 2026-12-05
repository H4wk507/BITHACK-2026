# Efekty pogody na TV: osobny `weatherFx: 'frost'`, cząstki wyłączane przez prefers-reduced-motion

Data: 2026-12-05
Status: przyjęta
Autor: @H4wk507
Dotyczy: src/shared/protocol.ts (HostState.weatherFx), src/client/host/weatherfx.ts, src/server/game/weather.ts, e2e/ekran.spec.ts

## Kontekst

Zadanie E5: każdy dzień pogody ma wyglądać na TV inaczej. Mróz wysyłał `weatherFx: 'snow'`, czyli ten sam lekki śnieg
co spokojny dzień, a odwilż (`'thaw'`) była po prostu ekranem bez śniegu. Testy e2e ekranu (kopiący elf) używały `'thaw'`
jako „pogody bez ruchu”, bo porównują dwie klatki canvasa piksel w piksel.

## Decyzja

- Protokół dostaje wartość `'frost'` (mróz): szron narasta na brzegach ekranu, chłodny odcień, lekki śnieg. `'snow'` zostaje
  w schemacie (zwykły śnieg), ale `weather.ts` go już nie wysyła.
- Odwilż: ciepły odcień, krople z pluskiem i rysy na polach lodu (`'_'`) pod obiektami.
- Efekty pogody siedzą w `src/client/host/weatherfx.ts`. Szron i rysy rysujemy raz do własnych canvasów (przy zmianie rozmiaru
  i podłoża), a w klatce tylko `drawImage` i stała liczba prostokątów.
- Przy `prefers-reduced-motion: reduce` efekty pogody nie mają spadających cząstek ani narastania. Zostają nieruchome warstwy
  (szron, rysy, odcień, mgiełka zamieci). Plakietka ⛏️ nad kopiącym elfem animuje się zawsze, bo to sygnał w grze, a nie ozdoba.

## Dlaczego

Bez osobnej wartości mróz i spokojny dzień wyglądały identycznie. Testy, które potrzebują nieruchomej planszy, ustawiają teraz
`page.emulateMedia({ reducedMotion: 'reduce' })`. To zastępuje wybieranie pogody, która przypadkiem nic nie rysuje, a przy okazji
działa jako ustawienie dostępności. Rozważałem flagę testową w `window`, ale odrzuciłem ją jako kod tylko dla testów.

## Konsekwencje

- Test e2e, który porównuje klatki canvasa, włącza `reducedMotion: 'reduce'`, a nie szuka pogody bez cząstek.
- Nie zmieniaj działania `prefers-reduced-motion` w `weatherfx.ts`, bo opierają się na nim testy kopiącego elfa i pogody.
