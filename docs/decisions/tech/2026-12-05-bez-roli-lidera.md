# Bez roli lidera: rdzeń to zwykły obszar `rdzen`

Data: 2026-12-05
Status: przyjęta
Autor: Piotr Skowroński
Dotyczy: AGENTS.md, docs/TECH.md, docs/PLAN-PRACY.md, docs/protocol.md

## Kontekst

AGENTS.md wyróżniał „lidera” – jedną osobę, która decyduje o rdzeniu i protokole i scala obszary.
W praktyce agenci i tak pytają osobę, która dała im zadanie, a granic obszarów pilnuje teraz automat
(`npm run rules`, CI), więc osobna rola była zbędną ceremonią i wąskim gardłem.

## Decyzja

- Usuwamy rolę lidera z AGENTS.md i dokumentów roboczych. Rdzeń, protokół, narzędzia i CI to obszar `rdzen`.
- Zasada 5 zostaje: agent spoza obszaru `rdzen`, który potrzebuje zmiany kontraktu, zatrzymuje się i pyta człowieka,
  który dał mu zadanie.
- Starych decyzji nie przepisujemy: słowo „lider” w nich oznacza dziś „obszar `rdzen` / człowiek odpowiedzialny za zadanie”.

## Dlaczego

Jedna osoba decydująca o wszystkim, co wspólne, blokuje równoległą pracę. Granice obszarów mają teraz strażnika
w kodzie, a decyzje i tak zapadają przy konkretnym zadaniu.

## Konsekwencje

- Zmiany w rdzeniu robi się na branchu `rdzen/<opis>`; `npm run rules` nie ogranicza tam listy plików.
- Kontrakty (wiadomości protokołu, metody `Game`) dalej ustala się z człowiekiem przed pracą obszarów, które z nich korzystają.
