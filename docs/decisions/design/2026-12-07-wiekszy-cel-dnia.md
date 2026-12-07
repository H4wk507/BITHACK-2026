# Większy napis „CEL DNIA” i prezent przy liczbie; HUD do 24% wysokości planszy

Data: 2026-12-07
Status: przyjęta
Autor: @jaqbp
Dotyczy: `public/host.html` (`--fs-goal`, `--ico-gift`, `--row-val`, `.meter .lbl`), `e2e/ekran.spec.ts`

## Kontekst

Napis „CEL DNIA” (`--fs-sm`) i prezent obok ułamka (`--ico-hud`) były za małe.

## Decyzja

Decyzja człowieka (2026-12-07):

- „CEL DNIA” = 1,5 × `--fs-sm`, zaokrąglone do siatki 4 px (`--fs-goal`: 1280 → 32 px, 1920 → 48 px),
- prezent przy ułamku o jeden stopień skali większy od innych ikon HUD-u (`--ico-gift` = `--ico-hud` + 16 px: 1280 → 48, 1920 → 64),
- pierwszy wiersz miernika rośnie razem z napisem, więc HUD na 1280×720 jest o ok. 8 px wyższy.
  Limit wysokości HUD-u: 24% wysokości planszy zamiast 22% (punkt z `docs/decisions/tech/2026-12-06-skala-hud.md`).

## Dlaczego

Cel dnia ma być czytelny z kanapy; kilka pikseli więcej zasłoniętej góry planszy jest do przyjęcia.

## Konsekwencje

Test „HUD czytelny z 3 m” pilnuje 24% i sprawdza rozmiar napisu oraz prezentu.
