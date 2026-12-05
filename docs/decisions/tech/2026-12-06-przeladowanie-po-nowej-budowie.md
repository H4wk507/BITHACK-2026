# Strona przeładowuje się po powrocie połączenia, gdy serwer ma nową budowę klientów

Data: 2026-12-06
Status: przyjęta
Autor: @jaqbp
Dotyczy: tools/build-client.ts, src/client/common/net.ts

## Kontekst

Połączenie WebSocket wraca samo, bez przeładowania strony. Po restarcie serwera z nowym kodem (`npm run dev`, `npm start` po pull)
TV i telefony otwarte wcześniej grały dalej starym JS-em. Na playteście gracze widzieli przez to emoji, które były już usunięte z kodu.

## Decyzja

`tools/build-client.ts` po każdej udanej budowie zapisuje `public/build/version.json` (`{ "id": "<czas budowy>" }`).
`net.ts` pobiera id przy starcie strony i przy każdym powrocie połączenia; gdy id się zmieniło – `location.reload()`.

## Dlaczego

Bez zmian w protokole i na serwerze (plik statyczny, serwowany z `no-store`). Przeładowanie tylko po powrocie połączenia,
więc nie przerywa gry w trakcie; telefon wraca do partii sam (token urządzenia w `localStorage`).
Brak pliku albo sieci = brak przeładowania (bez pętli).

## Konsekwencje

Nie usuwaj `version.json` z budowy i nie przeładowuj strony przy każdym zerwaniu połączenia – tylko przy zmianie id.
