# HUD ekranu gry: dzień i budzik po lewej, cel dnia z prezentem, pierścień ciepła

Data: 2026-12-07
Status: przyjęta; podpisy kresek celu zastąpione przez `2026-12-07-cel-dnia-medale.md`
Autor: @jaqbp
Dotyczy: `public/host.html` (HUD), `src/client/host/main.ts` (`renderHud`, `tickClock`), `src/client/host/widgets.ts`
(`buildMeter`, `drawHeatRing`, `layoutMarks`), `content/teksty/fazy.json` (`fazy.dzien.hud.stanCelu`), ikony `budzik` i `prezent`

## Kontekst

Wcześniej dzień, pogoda i czas siedziały w jednej ramce, ciepło było drugim paskiem z liczbą „70/100”, a podpisy kresek
stały raz na środku kreski, raz przy jej końcu. Człowiek: „źle to wygląda”.

## Decyzja

Wybór człowieka (2026-12-07) z kolejnych makiet (termometr B, prezent wariant 1, układ 1, zegar Z1):

- **Po lewej dwie osobne ramki jedna pod drugą**, tej samej szerokości i wysokości, razem tak wysokie jak mierniki obok:
  „DZIEŃ 2/4” z ikoną pogody (samą ikoną, słowo w podpowiedzi) oraz **budzik + czas** („1:30”, bez napisu „czas”).
  Ramka czasu wyróżniona bursztynowym wnętrzem; w ostatnich 10 s budzik się trzęsie, a czas miga na czerwono.
- **Na środku cel dnia:** „CEL DNIA” większym pismem, nagroda „ponad normę: …” mniejszym pod spodem; po prawej „9/12”
  i **pikselowy prezent po prawej od ułamka** (serwer wysyła `9/12 [[prezent]]`). Podpisy NORMA i PONAD NORMĘ
  **kończą się równo na swoich kreskach**; gdy się nie mieszczą obok siebie, późniejszy schodzi pod pasek.
- **Po prawej ciepło jako pierścień** („pierścień ognia”): wypełnia się zgodnie z ruchem wskazówek od góry, kolor
  od niebieskiego do czerwieni, w środku płomień rosnący z ciepłem, przy mrozie (≤ 15%) śnieżynka. Napis CIEPŁO pod
  pierścieniem. **Bez paska, kresek i liczb.**

## Dlaczego

Każda informacja w osobnym, czytelnym z 3 m miejscu; ciepło to stan „dobrze / źle”, a nie liczba do czytania.

## Konsekwencje

- Ekran rozpoznaje miernik ciepła po tonie `warm` / `cold` (jak dotąd) – protokół się nie zmienia; `text` ciepła zostaje
  w podpowiedzi ramki.
- Pierścień i ikony w skali całkowitej (pierścień 32 px × 2 / × 3, ikony 16 px × 2 / × 3), żeby piksele były ostre.
- Wspólne linie bazowe wszystkich ramek z `tech/2026-12-06-skala-hud.md` dotyczą już tylko miernika celu; skala pisma i siatka 4 px – bez zmian.
