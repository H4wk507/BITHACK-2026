Closes #31

## Co działa
- Stacja `kotlownia` dodaje ciepło za węgiel: `heat += heatPerCoal` (max `maxHeat`), odbiera węgiel od elfa, statystyka `coalDelivered`, zdarzenie `coal_delivered`.
- `tick`: spadek ciepła × pogoda × piec (tu: `heatDecayPerTick`, ×2 w mrozie).
- `overlay`: pasek ciepła na TV.
- `label`: „DORZUĆ WĘGIEL” / null.

## Testy
- `test/stacja-kotlownia.test.ts`: dodawanie ciepła, blokada bez węgla, spadek w czasie, overlay.
- `npm test` i `tools/verify.sh --quick` przechodzą.

Zadanie `S1` z `docs/PLAN-PRACY.md`.

**Zmiany w `src/server/game/vars.ts`:**

### PlayerVars (stan gracza)
- `sack: number` – worek elfa (prezenty w daczy)
- `coalMined: number` – wykopany węgiel (dla Przodownika Pracy +5)
- `vote: string | null` – głos na wieczornym zebraniu
- `survey: Record<string, number>` – ankieta po grze (zostawiona z przykładu)
- `lastMinigame: string | null` – id ostatniej minigierki (żeby nie powtarzać)

### GameVars (stan wspólny)
- `heat: number` – ciepło w kotłowni (start 70)
- `stack: number` – prezenty na stosie (plan)
- `pile: number` – kupka przy pakowalni
- `upgrades: Record<string, number>` – aktywne ulepszenia
- `upgradeQueue: string[]` – kolejka ulepszeń
- `weather: string | null` – aktualna pogoda
- `nextWeather: string | null` – pogoda na jutro (wybiera Lud)
- `pakBrokenUntil: number | null` – timestamp awarii pakowalni
- `mineClosedUntil: number | null` – timestamp zawału kopalni
- `dayResult: string | null` – wynik dnia

**Weryfikacja:**
- `npm run typecheck` ✅
- `npm test` (20/20) ✅

Closes #10