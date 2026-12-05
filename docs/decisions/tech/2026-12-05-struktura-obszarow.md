# Obszary zamiast modułów Godota: stacje, fazy, minigierki jako osobne pliki

Data: 2026-12-05
Status: przyjęta; ścieżki plików wg tech/2026-12-05-typescript-core.md i AGENTS.md (sekcja „Obszary”); rola lidera zniesiona – tech/2026-12-05-bez-roli-lidera.md
Autor: zespół (decyzja człowieka, zapisana przez agenta)
Dotyczy: server/game/, public/js/, AGENTS.md (sekcja „Obszary”), etykiety mod:<obszar>

## Kontekst

Poprzednia decyzja (`2026-12-05-modular-structure.md`) dzieliła grę na moduły Godota z EventBusem.
Po przejściu na webówkę (`2026-12-05-web-stack.md`) potrzebujemy tej samej idei – kilka osób i agentów pracuje równolegle bez konfliktów –
w strukturze JavaScriptu.

## Decyzja

- Jednostka pracy to **obszar** (lista w `AGENTS.md`): `stacja-<nazwa>`, `faza-<nazwa>`, `minigierka-<nazwa>`, `mapa`, `pogoda`, `boty`,
  `telefon`, `ekran`, `admin`, `grafika` i `rdzen` (lider).
- Stacja / faza / minigierka = jeden plik ze wspólnym interfejsem (szablony `_template.js`), dopisany jedną linią do rejestru `index.js`.
- Stacje i fazy nie importują się nawzajem: komunikują się przez API rdzenia (`g`), zdarzenia `g.emit` / `g.bus.on` i `balance.js`.
- Rdzeń (`server/game/game.js`) i protokół (`server/hub.js`, `docs/protocol.md`) należą do lidera; zmiany kontraktu po uzgodnieniu.
- Etykiety GitHub `mod:<obszar>` (zostaje format z `2026-12-05-github-workflow.md`, „moduł” = obszar).

## Dlaczego

- Zachowuje zalety poprzedniej decyzji (właściciel, małe konflikty, testy w izolacji), ale w kodzie, który już mamy.
- Szablony i rejestry już istnieją w prototypie, więc nowa mechanika to jeden plik + test.

## Konsekwencje

- Test obszaru: test jednostkowy w `test/game.test.js` (logika na udawanym zegarze) zamiast sceny testowej Godota.
- Granic nie pilnuje skrypt (jak `check_module_boundaries.sh`) – pilnuje review (`AGENTS.md`, sekcja „Code review”).
