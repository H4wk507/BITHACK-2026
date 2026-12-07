# USTAWIENIA na dole paska bocznego ekranu gry

Data: 2026-12-07
Status: przyjęta
Autor: @jaqbp
Dotyczy: `public/host.html` (`#settings`), `src/client/host/settings.ts`, `motion.ts`, `sound.ts` (`setSfxVolume`),
`src/shared/protocol.ts` (`host_cmd` `set` / `add_bot`, `LobbyView.settings`), `src/server/game/game.ts` (`setSetting`),
`phases/lobby.ts`, `balance.ts` (`daysChoices`, `daySecChoices`)

## Kontekst

Prowadzący nie miał na TV żadnych ustawień poza suwakiem muzyki i polem „losowa mapa (test)”.

## Decyzja

Wybór człowieka (2026-12-07) z zaproponowanej listy – wszystkie pozycje:

- Zwijana sekcja **USTAWIENIA** (zębatka) na dole paska bocznego; domyślnie zwinięta, stan zapamiętany w przeglądarce.
- **PARTIA** (widoczna tylko w poczekalni, zmienia serwer): losowa mapa (test), **długość dnia** 60 / 90 / 120 s,
  **liczba dni** 3 / 4 / 5, przycisk **„+ dodaj bota”**. Wartości i dozwolone wybory przysyła serwer (`lobby.settings`),
  ekran tylko je rysuje. Nowa partia (S po Wigilii) je zachowuje, pełny reset (R) wraca do 90 s i 4 dni.
- **EKRAN** (zapamiętane w localStorage tej przeglądarki): suwaki **Muzyka** i **Efekty** osobno, **animacje planszy**
  (śnieg, migotanie sprite'ów, odłamki – działa jak systemowe „ogranicz ruch”), **legenda klawiszy** (pokaż / schowaj),
  przycisk **pełny ekran** (jak klawisz F).

## Dlaczego

Krótsza partia na pokaz, bot do gry we dwoje lub testu bez telefonów, cichsze efekty przy prowadzącym mówiącym do sali,
lżejsza plansza na słabszym laptopie lub rzutniku.

## Konsekwencje

- Dzień 5 używa liczb dnia 4 (tablice dzienne w `balance.ts` są przycinane do ostatniego elementu).
- Ustawienia partii nie trafiają do `npm run sim` (symulacja gra na wartościach z `balance.ts`).
