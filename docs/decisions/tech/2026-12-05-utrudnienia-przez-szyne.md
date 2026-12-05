# Utrudnienia dnia na szynie zdarzeń, ślizgawica jako przechodni obiekt

Data: 2026-12-05
Status: przyjęta
Autor: @jaqbp
Dotyczy: src/server/game/hazards.ts, test/pogoda-utrudnienia.test.ts

## Kontekst

Utrudnienia (PROJEKT.md §7.2) działają w trakcie dnia, ale faza „dzien” to cudzy obszar (`faza-dzien`), a rdzeń nie ma
osobnego „taktu modułu”. Ślizgawica ma być widoczna na TV, ale przechodnia – a `g.blockTile` (jedyne „dynamiczne pola”
w `HostState`) blokuje ruch.

## Decyzja

- `installHazards(g)` (raz na grę, idempotentne) podpina się pod szynę: `phase` (start dnia = plan, każda inna faza =
  sprzątanie), `positions` (takt co `balance.positionsEveryMs` w fazach z akcją), `moved` (poślizg), `object_removed`
  (koniec zaspy). Stan w `g.vars` (`hazardPlan`, `hazardActive`, `hazardZaspy`, `slizgawica`).
- Ślizgawica = obiekty `g.addObject({ type: 'ground.slizgawica', blocking: false })`: TV rysuje je spritem kafla lodu
  (nazwa typu = nazwa sprite'a), elf po nich chodzi, boty też (`blocking: false`). Bez zmiany protokołu.
- Chwila utrudnienia liczona w czasie gry od startu dnia (z `phase.endsAt`, więc pauza i prędkość się zgadzają);
  takt ma rozdzielczość `positionsEveryMs` (1 s) – wystarcza przy oknie 20–70 s.

## Dlaczego

Bez edycji fazy „dzien” i rdzenia. Alternatywa „wołanie z `dzien.enter/tick`” wymaga zmian w cudzym obszarze;
nowe pole w `HostState` dla przechodnich kafli – zmiany protokołu.

## Konsekwencje

- Ktoś musi raz wywołać `installHazards(g)` (np. jedna linia w `phases/dzien.ts` → `enter`, przed emisją `phase`).
- Nie zmieniaj `blocking` ślizgawicy na `true` ani nie zamieniaj jej na `g.blockTile` – zablokuje ruch.
- Pole ze ślizgawicą ma obiekt, więc nie stanie na nim zaspa (i odwrotnie).
