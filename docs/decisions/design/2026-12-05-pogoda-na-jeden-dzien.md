# Pogoda trwa jeden dzień: przerębel z odwilży zamarza rano

Data: 2026-12-05
Status: przyjęta
Autor: @H4wk507
Dotyczy: src/server/game/weather.ts, GameVars.crackedIce, g.modifiers

## Kontekst

Odwilż (docs/PROJEKT.md §7) zamienia 3–5 pól jeziora w przerębel. GDD mówi „pogoda na cały dzień”, ale nie mówi,
co z przeręblem następnego dnia. Do tego mnożniki pogody (ciepło, ruch) i efekt na TV muszą trafić do kotłowni, ruchu i ekranu.

## Decyzja

- Pogoda działa tylko przez jeden dzień. Na starcie następnego dnia przerębel zamarza (pola znów przechodnie), a potem działa nowa pogoda.
  Pęknięte pola są zapisane w `g.vars.crackedIce`.
- Mnożniki pogody siedzą w `g.modifiers` (rdzeń): `moveCooldownMult` (zamieć), `heatDecayMult` (mróz, odwilż), `weatherFx` (efekt na TV).
  Kotłownia mnoży swój spadek ciepła przez `g.modifiers.heatDecayMult`, zamiast sama sprawdzać pogodę.
- Odwilż nie zamienia w przerębel pola, które odcięłoby elfa od któregoś budynku.

## Dlaczego

Decyzja człowieka (zadanie B3). Kumulowanie przerębli przez kilka odwilży mogłoby zablokować mapę, a „pogoda na dzień”
jest prostsza do wytłumaczenia. Mnożniki w `g.modifiers` są zerowane przez rdzeń na starcie partii i w lobby, więc pogoda nie „przecieka” do nowej partii.

## Konsekwencje

- Faza „dzien” woła `startDayWeather(g)` w `enter()` po zwiększeniu `g.round`. Faza „wieczor” zapisuje wybór Ludu w `g.vars.nextWeather`.
- Ulepszenie „piec” mnoży się z `heatDecayMult` w kotłowni (np. mróz + piec = 1,5 × 0,75).
