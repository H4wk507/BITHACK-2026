# Mniejsze, szersze komunikaty radia na TV

Data: 2026-12-07
Status: przyjęta (szerokość przy krawędzi planszy zastąpiona przez design/2026-12-07-komunikaty-kokarda-bez-zawijania.md)
Autor: @jaqbp
Dotyczy: `public/host.html` (`#toasts`, `.toast`), `src/client/host/main.ts` (`TOAST_MIN_EM`), `e2e/ekran.spec.ts`

## Kontekst

Komunikaty radia (`--fs-md`, 24 px przy 1280×720) były za duże: wąskie, wysokie i zasłaniały lewą część planszy.

## Decyzja

Na prośbę człowieka tekst komunikatu to `--fs-sm` (20 px przy 1280, 32 px przy 1920), a najmniejsza szerokość
przy krawędzi planszy rośnie z 10 do 14 em. Komunikat ma mniej linii i sięga dalej w poziomie.
Zastępuje punkt o tekście komunikatu z `2026-12-06-skala-hud.md` (≥ 24 px przy 1280×720); reszta tamtej decyzji obowiązuje.

## Dlaczego

Mniej linii = niższy komunikat i mniej zasłoniętej planszy; 20 px na siatce 4 px dalej czyta się z kanapy.

## Konsekwencje

- Test e2e pilnuje ≥ 20 px (`MIN_TOAST_PX`) dla komunikatów; HUD i panele dalej ≥ 24 px.
