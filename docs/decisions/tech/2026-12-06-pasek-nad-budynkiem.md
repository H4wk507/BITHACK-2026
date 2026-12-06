# Paski nad budynkami na planszy: pikselowa ramka z cieniem, płomyk i puls niskiego ciepła

Data: 2026-12-06
Status: przyjęta
Autor: @jaqbp
Dotyczy: `src/client/host/render.ts` (`drawObjBar`, `drawFlame`, `__normaBars`), `e2e/ekran.spec.ts`

## Kontekst

Pasek ciepła nad kotłownią (i postępu odśnieżania nad zaspą – `ObjectOverlay.bar` z serwera) był płaskim prostokątem
z obrysem 2 px. Na tle śniegu i nocy wyglądał „płasko” i nie pasował do ramek HUD-u (ciemny obrys + twardy cień,
`docs/decisions/tech/2026-12-06-skala-hud.md`).

## Decyzja

- Wszystko w pikselach planszy `u = max(2, floor(k))` (jak plakietka kilofa), wyrównane do całych pikseli urządzenia.
  Pasek 40×5 u: obrys `#140D06` 1 u, twardy cień `rgba(0,0,0,.45)` przesunięty o 1 u w prawo-dół, ciemny tor z wklęsłym
  górnym rzędem, wypełnienie z pasami (górny rząd jaśniejszy o 45% ku bieli, dolny ciemniejszy o 35% ku czerni,
  jasne czoło), kreski co 25%.
- Kolor wypełnienia nadal przysyła serwer (kotłownia: czerwony > 60%, pomarańczowy, niebieski ≤ 25%). Odcienie liczone
  raz na kolor (mapa w pamięci), paski w puli obiektów – bez alokacji na klatkę.
- Kotłownia (typ obiektu `kotlownia`) dostaje płomyk 5×7 u z lewej strony w kolorze paska (niebieski = zimno).
- Ciepło ≤ 25%: poświata wokół paska w jego kolorze, krycie 0,15–0,45, okres 1,2 s. Przy `prefers-reduced-motion`
  poświata jest stała (0,3) – sygnał zostaje, ruch znika.
- Pasek postępu nad elfem dostał ten sam twardy cień.

## Dlaczego

- Ten sam język co HUD (obrys + twardy cień bez rozmycia) – plansza i ramki wyglądają jak jedna gra.
- Rozważono kolor wg poziomu liczony na kliencie – odrzucone: ekran nie zna zasad (AGENTS.md, zasada 4), progi ma serwer.
- Puls zamiast migania całego paska: niskie ciepło ma przyciągać wzrok, ale nie męczyć przez całą noc.

## Konsekwencje

- Nowa stacja z `bar` dostaje ten styl automatycznie; płomyk tylko dla kotłowni.
- e2e „pasek ciepła nad kotłownią …” (1920×1080 i 1280×720) sprawdza obrys, cień, pasy, płomyk i szerokość wypełnienia
  dla ciepła 100/50/10 przez `window.__normaBars()` i piksele canvasu.
