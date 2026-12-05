# Obiekty dodawane w trakcie gry nie zmieniają mapy bazowej

Data: 2026-12-05
Status: przyjęta
Autor: @kriskros341
Dotyczy: `src/server/game/game.ts` (`addObject`, `removeObject`, `clearMatchState`), `src/server/hub.ts`, `src/server/game/events.ts`

## Kontekst

Zaspy (R7, S6, B5) to obiekty z AKCJĄ, które pojawiają się i znikają w trakcie dnia. Mapa partii bywa wspólnym obiektem
(mapa zapasowa z `content/map.json` wczytana raz i przekazywana do `generateMap` jako fallback).

## Decyzja

- `addObject` / `removeObject` podmieniają `g.map` na kopię z nową tablicą `objects` – nigdy nie mutują tablicy mapy.
- Gra pamięta mapę bazową (`setMap`); `clearMatchState` (start partii, lobby) wraca do niej.
- Zdarzenia `object_added` / `object_removed` (dziennik meczu); hub na nie wysyła TV pełną mapę (`world`).
- Odmowa (`false`) przy zajętym id, wyjściu poza mapę i nakładaniu na inny obiekt. Elf stojący na polu nowego obiektu nie jest przesuwany.

## Dlaczego

Mutacja `map.objects` zostawiłaby zaspę w mapie zapasowej na następne partie (a także w testach, które dzielą `MAP`).
Pełne `world` zamiast nowej wiadomości w protokole: zero zmian w `src/shared/*` i w kliencie TV (`setWorld` już przelicza mapę);
zaspy są rzadkie (0–2 na dzień), więc koszt wysłania mapy jest pomijalny.

## Konsekwencje

- Nie trzymaj referencji do `g.map.objects` dłużej niż na jeden takt – po `addObject` / `removeObject` to inna tablica.
- Obiekty nie przetrwają końca partii; jeśli coś ma zostać na stałe, musi trafić do mapy (`setMap`).
