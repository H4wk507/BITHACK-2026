# Domyślnie mapa wzorcowa, losowa mapa jako pole „losowa mapa (test)” w poczekalni

Data: 2026-12-07
Status: przyjęta
Autor: @jaqbp
Dotyczy: `src/server/config.ts`, `src/server/main.ts`, `src/server/game/game.ts` (`randomMap`, `setRandomMap`), `src/server/hub.ts`,
`src/server/game/phases/lobby.ts`, `src/shared/protocol.ts` (`LobbyView.randomMap`, `host_cmd` `random_map_on/off`, admin `random_map`),
`src/client/host/main.ts`, `public/host.html`

## Kontekst

Od B2 każda partia losowała nową mapę z generatora. Generator jest jeszcze testowy, a do grania i pokazu
chcemy sprawdzonej, ręcznie dopracowanej mapy.

## Decyzja

Decyzja człowieka (2026-12-07): „dodaj w poczekalni checkbox z możliwością losowej generacji mapy (testowe),
a domyślnie ustaw wzorcową mapę już wygenerowaną”.

- Domyślnie każda partia gra na mapie wzorcowej `content/pokaz.json` (dopracowana mapa pokazowa).
- W poczekalni na TV, pod START, jest pole „losowa mapa (test)”, domyślnie puste.
  - Zaznaczenie od razu losuje nową mapę: widać ją w poczekalni, a elfy stają na jej startach. Najbliższa partia
    gra na niej, każda kolejna losuje własną.
  - Odznaczenie wraca do mapy wzorcowej.
  - Pole działa tylko w poczekalni i nie ma go w trakcie partii.
- `MAP=losowa` włącza losowanie od startu serwera. `MAP=fallback` (smoke, e2e, CI) = mapa wzorcowa `content/map.json`.
- Mapa zapasowa generatora (gdy nie wylosuje grywalnej mapy) to zawsze `content/map.json`.

## Dlaczego

Stała mapa daje przewidywalną partię i ładny obraz na TV, a losowanie zostaje pod ręką do testów generatora.
Pole na TV zamiast zmiennej środowiskowej, bo prowadzący przełącza je bez restartu serwera.

## Konsekwencje

- Ustawienie żyje w pamięci serwera: reset gry go nie zmienia, restart serwera wraca do `MAP` (domyślnie wzorcowa).
- Testy z prawdziwym serwerem (`MAP=fallback`) mają generator, więc pole jest widoczne. Test, który je zaznacza, musi je odznaczyć.
