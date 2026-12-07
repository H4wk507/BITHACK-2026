# Komunikaty radia: wstęga z kokardą, ikona po prawej, bez zawijania

Data: 2026-12-07
Status: przyjęta
Autor: @jaqbp
Dotyczy: `public/host.html` (`#toasts`, `.toast`), `src/client/host/main.ts` (`renderToasts`, `layoutToasts`), `e2e/ekran.spec.ts`

## Kontekst

Komunikaty miały z lewej kolorowy pasek typu (bursztyn / zielony / czerwony) i ikonę zaraz za nim. Żeby nie zasłaniać
planszy, były zwężane „schodkami” wzdłuż jej lewej krawędzi (najmniej 14 em), więc krótkie teksty łamały się na 2 linie.

## Decyzja

Decyzja człowieka (2026-12-07):

- komunikat jest „przewiązany kokardką”: jednolita ramka (bez kolorowego paska), po lewej pionowa czerwona wstęga
  przez całą wysokość, a na niej, na środku, kokarda (`icons/kokarda.png`, ×2 przy 1280, ×3 przy 1920),
- kwadracik z ikoną typu (kolor typu) jest po prawej, za tekstem, żeby nie zlewał się z kokardą,
- komunikat jest tak szeroki jak tekst i zawija się dopiero, gdy nie mieści się na ekranie (przed podpowiedzią dźwięku).
  Koniec „schodków” wzdłuż planszy i limitu 860 px.

## Dlaczego

Czytelność z kanapy ważniejsza niż odsłonięty lewy dół planszy; kokarda pasuje do logo i nagłówków paneli.

## Konsekwencje

- Komunikaty zasłaniają więcej lewego dołu planszy; łagodzi to półprzezroczyste tło (bez zmian).
- Zastępuje część `docs/decisions/tech/2026-12-07-mniejsze-komunikaty.md` o najmniejszej szerokości 14 em przy krawędzi planszy;
  rozmiar tekstu (`--fs-sm`) z tamtej decyzji obowiązuje.
