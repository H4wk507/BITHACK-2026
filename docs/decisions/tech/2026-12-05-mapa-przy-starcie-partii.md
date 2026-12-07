# Nowa mapa przy starcie partii, MAP=fallback dla testów

Data: 2026-12-05
Status: przyjęta; domyślne losowanie zastąpione przez design/2026-12-07-mapa-wzorcowa-domyslnie.md
Autor: @jaqbp
Dotyczy: src/server/game/game.ts (`start`, `mapForMatch`, `chooseMap`), src/server/config.ts (`randomMap`), src/server/main.ts, src/server/hub.ts, test/smoke.ts, playwright.config.ts

## Kontekst

B2: każda partia ma grać na innej mapie, a ten sam seed ma dawać tę samą mapę. Smoke, e2e i testy jednostkowe
polegają na stałej mapie zapasowej `content/map.json` (skrzynie w stałych miejscach, teleporty obok stacji).

## Decyzja

- `Game` dostaje opcję `mapForMatch(seed)`. `start()` liczy seed partii, potem bierze mapę z `mapForMatch(seed)`
  i dopiero wtedy rozstawia elfy na jej punktach startu. Bez opcji (testy, `MAP=fallback`) mapa się nie zmienia.
- Serwer (`main.ts`) podaje `mapForMatch = seed => generateMap(seed, content/map.json)`, chyba że `MAP=fallback`.
- `SEED` NIE wyłącza losowej mapy: seed partii = `SEED + numer partii - 1`, więc ten sam `SEED` = te same mapy.
- Smoke (`test/smoke.ts`) i e2e (`playwright.config.ts`, webServer) ustawiają `MAP=fallback` – CI zostaje na stałej mapie.
- Admin `new_map` w lobby (`Game.chooseMap`) wygrywa z losowaniem: najbliższa partia gra na wybranej mapie, kolejne znów losują.
- Mapa z generatora z mniejszą liczbą startów niż elfów w lobby jest odrzucana (zostaje obecna, błąd w logu).
- Hub wysyła `world` na TV przy zdarzeniu `match_start`, czyli przed pierwszym stanem nowej partii.

## Dlaczego

Generowanie w `Game.start()` łapie każdą drogę startu (ekran gry, /admin, skip w lobby, boty) i daje gwarancję,
że rozstawienie elfów idzie po zmianie mapy. Przełącznik przez env zamiast przez `SEED`, bo „powtarzalnie” ≠ „stała mapa”:
powtarzalną losową mapę też chcemy móc odtworzyć.

## Konsekwencje

Nowy test e2e / smoke na stałej mapie musi mieć `MAP=fallback`. Póki generator (B1, PR #100) nie jest w main,
`generateMap` zwraca mapę zapasową, więc w grze mapa jeszcze się nie zmienia.
