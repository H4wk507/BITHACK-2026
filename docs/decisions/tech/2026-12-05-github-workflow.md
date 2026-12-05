# Zadania w GitHub Issues + board, zależności natywne, przekazanie pracy w issue

Data: 2026-12-05
Status: przyjęta; „moduł” = obszar wg tech/2026-12-05-struktura-obszarow.md; rola lidera zniesiona – tech/2026-12-05-bez-roli-lidera.md
Autor: lider
Dotyczy: GitHub Issues, board „SPRINT 0”, AGENTS.md, /to-tickets

## Kontekst

Kilka osób z agentami pracuje równolegle przez 24 h. Trzeba wiedzieć, kto co robi, co na co
czeka i jak przejąć cudzą niedokończoną pracę (zmiana osoby, sen, zapchany kontekst agenta).

## Decyzja

- Zadania to GitHub Issues, widoczne na boardzie „SPRINT 0” (automatyzacje: dodanie → `TODO`,
  zamknięcie / merge PR → `Done`).
- Jedno issue = jeden obszar (moduł albo obszar lidera). Funkcja między modułami = issue na
  kontrakt w `core/` + issues modułów zablokowane przez kontrakt.
- Zależności: natywne relacje GitHuba „blocked by” (`gh issue edit --add-blocked-by`).
- Niedokończona praca: komentarz w issue (zrobione / zostało / ślepe uliczki / następny krok / branch).
- Etykiety: `mod:<moduł>`, `tech`, `design`.

## Dlaczego

- Issues zamiast `TODO.md`: wspólny plik edytowany równolegle = ciągłe konflikty.
- Natywne zależności zamiast tekstu „Zależy od: #1”: widać je w UI, `gh` i API umieją je
  odczytać, a `/to-tickets` tworzy je sam.
- Jedno issue = jeden moduł, bo agent pracuje tylko w jednym module (AGENTS.md, zasada 1).
  Dzięki architekturze (EventBus + sceny testowe z atrapami) moduły rzadko blokują się nawzajem –
  prawdziwe blokady to decyzje (`GAME.md`) i kontrakty (`core/`).
- Przekazanie pracy w issue, nie w `docs/`: to stan przejściowy, który przestaje mieć znaczenie
  po zamknięciu zadania. `docs/decisions/` jest na rzeczy trwałe.

## Konsekwencje

- Lider odblokowuje kontrakty jako pierwszy – inaczej moduły czekają.
- Filtry wyszukiwania `is:blocked` / `blocked-by:` nie działały przez API w dniu decyzji –
  stan blokad sprawdzamy przez `issue_dependencies_summary` albo w UI.
