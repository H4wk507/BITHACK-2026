# NORMA: plan prezentacji dla jury (7 min)

Pokaz: 6.12.2026, 11:45, **maks. 7 minut**. Formularz z repo do 11:15.
Kryteria oceny (GAME.md): grywalność 25, oryginalność 25, łatwość opanowania 15, audiowizualność 10, spójność 10,
zgodność z tematem 10, potencjał rozwoju 5. Plan pod nie: najwięcej czasu na żywą grę, temat pokazany w grze, a nie na slajdzie.

> Pokazujemy tylko to, co jest w `main` w dniu oddania. Rzeczy oznaczone w README jako „w trakcie” albo pomijamy,
> albo mówimy o nich w części „Co dalej”. Przed pokazem zaktualizuj tabelę „Stan prac” w README.

**Teaser: http://localhost:8788/teaser (z dźwiękiem)** – 55 s na wejście albo w przerwie: kliknąć w stronę (gest = dźwięk), `F11` pełny ekran,
`R` = od nowa. Nagranie bez dźwięku (zapas, gdy laptop nie gra):
[`docs/media/teaser.webm`](media/teaser.webm), plakat [`docs/media/teaser.png`](media/teaser.png).

## Harmonogram

| Czas | Część | Kto | Co |
|---|---|---|---|
| 0:00–0:30 | **Hook** | prowadzący | „Ilu z was w pracy zespołowej zrobiło mniej, licząc, że nikt nie zauważy? W NORMIE to jest cała gra.” Jedno zdanie: elfy razem robią plan Mikołaja, ale każdy po cichu chowa prezenty do własnej daczy. Na ekranie już stoi lobby z kodem QR. |
| 0:30–3:30 | **Demo na żywo** | prowadzący + 2–3 ochotników z jury + boty | patrz „Przebieg demo” niżej |
| 3:30–4:30 | **Temat** | osoba od designu | „Wszystko ma swoją cenę”: tabela decyzji i kosztów (README, sekcja o temacie). Odwołanie do tego, co jury przed chwilą widziało: „kiedy kopałeś węgiel, X schował dwa prezenty”. |
| 4:30–6:00 | **Technika** | osoba od rdzenia | serwer jako jedyne źródło prawdy (TS + zod), telefony przez QR i tunel bez instalacji, minigierki weryfikowane przez serwer, losowe mapy z seeda, boty + symulator balansu, testy (logika, smoke, e2e w przeglądarce) + CI + strażnik zasad. 1 slajd z diagramem: telefon → WebSocket → serwer → TV. |
| 6:00–6:30 | **Co dalej** | dowolna osoba | to, czego nie zdążyliśmy (README, „Stan prac”, wiersze „w trakcie”), pomysły z `docs/DODATKI.md`, więcej widzów. |
| 6:30–7:00 | **Bufor / pytania** | wszyscy | zapas na opóźnienia demo; jeśli zostanie czas – pytania. |

## Przebieg demo (3:00)

1. **Dołączenie (0:30).** Ochotnicy skanują QR, wybierają nick i kolor. Pokazać: nic nie instalują, działa z ich sieci komórkowej (tunel).
   Reszta sali może dołączyć jako **widzowie**. Telefon najlepiej poziomo: joystick lewym kciukiem, AKCJA prawym. Brakujące miejsca elfów: boty z `/admin` (dodać ZANIM wejdą ochotnicy albo zaraz po).
2. **Dzień (1:30).** `Enter` = start. Komentować na bieżąco:
   - ktoś wchodzi do kopalni → minigierka na telefonie, **nad jego elfem kilof**: „teraz nie patrzy na TV”,
   - węgiel → kotłownia → prezenty z pakowalni → stos rośnie, pasek z kreskami PLAN i ULEPSZENIE,
   - zachęcić jednego ochotnika szeptem, żeby schował prezent do daczy, kiedy inni kopią.
   - Jeśli dzień jest za długi: `/admin` → pomiń fazę albo prędkość ×2.
3. **Wieczór i werdykt (0:40).** Głosowanie na telefonach, TV pokazuje tylko, kto już głosował; widzowie w tym czasie wybierają pogodę na jutro
   (od dnia 2 widać ją na TV: szron, śnieżyca albo pękający lód, a radio ogłasza utrudnienia). Werdykt: większość → wydany traci schowane prezenty,
   zły głos −1. To jest moment „aha” dla tematu.
4. **Wigilia (0:20).** Jeśli czasu brak: z `/admin` pominąć fazy do końca i pokazać ekran wyniku z ujawnieniem schowanych prezentów i ankietę na telefonach.

**Plan B – Wi-Fi albo tunel padnie:** natychmiast przełączyć się na nagranie `docs/media/partia.mp4`
(lokalnie na laptopie, otwarte w drugiej karcie / odtwarzaczu przed pokazem) i komentować na nim te same punkty.
Plan C: `npm run lan` z hotspotu telefonu prowadzącego. Nie debugujemy na scenie dłużej niż 20 s.

## Checklista przed pokazem

- [ ] `git pull` na `main`, `npm install`, `tools/verify.sh` zielone (rano, nie 5 minut przed).
- [ ] `cloudflared` zainstalowany; `npm start` → w konsoli adres tunelu i kod QR działa z telefonu na danych komórkowych.
- [ ] Ładna mapa: przejrzeć kilka seedów (`SEED=<n> npm start`, ewentualnie `/admin` → nowa mapa) i zapisać tu wybrany: `SEED=…` <!-- TODO -->.
- [ ] Ekran gry `http://localhost:8788/host` na TV/rzutniku, `F` = pełny ekran, sprawdzić czytelność z końca sali.
- [ ] `/admin` otwarte na laptopie (drugi monitor albo druga karta): boty dodane, gotowe „pomiń fazę” i prędkość.
- [ ] 2–3 telefony zapasowe zespołu, naładowane, już na stronie dołączenia (gdyby ochotnicy mieli problem ze skanem).
- [ ] Nagranie `docs/media/partia.mp4` (cała partia, 1080p, z napisami albo komentarzem) na dysku laptopa, nie tylko w sieci.
- [ ] Slajdy (temat + technika + co dalej) otwarte w drugiej karcie; link do repo na ostatnim slajdzie.
- [ ] Dźwięk laptopa: gra ma muzykę i efekty – kliknąć raz w ekran gry (przeglądarka wymaga gestu), ustawić suwak muzyki i głośność sali; `M` = wycisz.
- [ ] Stoper: ktoś z zespołu pokazuje prowadzącemu 1:00 i 0:30 do końca.

## Zrzuty i GIF-y do zrobienia

Pliki w `docs/media/` (README już ma na nie odnośniki). Nagrywać na mapie z wybranym seedem, z 4 elfami (boty + ludzie).

| Gotowe | Plik | Co pokazuje | Gdzie użyć |
|---|---|---|---|
| [x] | `docs/media/ekran-gry.png` | TV w trakcie dnia: mapa, 4 elfy, HUD z paskiem PLAN/ULEPSZENIE | README (góra), slajd tytułowy |
| [x] | `docs/media/telefon.png` | telefon poziomo: joystick + AKCJA obok jednej minigierki | README „Jak grać”, slajd techniki |
| [x] | `docs/media/lobby.png` | lobby z kodem QR i zasadami w 3 zdaniach | slajd „jak dołączyć” |
| [x] | `docs/media/kradziez.gif` | elf z prezentem skręca do swojej daczy, podczas gdy inny kopie (kilof nad głową) | slajd tematu, README |
| [x] | `docs/media/minigierki.gif` | 3 minigierki kopalni po kolei (lampy, szyb, wagonik) | slajd, README |
| [x] | `docs/media/werdykt.png` | wynik głosowania na TV + telefon głosującego | slajd tematu |
| [x] | `docs/media/wigilia.png` | ekran końca: ranking i ujawnione schowane prezenty | slajd, README |
| [x] | `docs/media/teaser.webm`, `teaser.png` | 55 s zwiastun (nagranie bez dźwięku, `npx tsx tools/teaser-video.ts`) + plakat; z dźwiękiem: `/teaser` | przed pokazem, README |
| [x] | `docs/media/mapy.png` | 3–4 losowe mapy z różnych seedów obok siebie | slajd techniki |
| [ ] | `docs/media/partia.mp4` | cała partia (plan B na pokaz) | lokalnie na laptopie + link w README |
| [x] | `docs/media/wieczor.png` | TV wieczorem: wynik dnia, karty pogody, licznik głosów | slajd tematu, README |
| [x] | `docs/media/telefon-glosowanie.png`, `telefon-pogoda.png` | telefon elfa („Kogo wydajesz?”) i widza (karty pogody) | slajd tematu, README |
| [x] | `docs/media/minigierka-lampy.png`, `minigierka-szyb.png`, `minigierka-wagonik.png` | każda minigierka kopalni na telefonie | slajd, README |
| [x] | `docs/media/telefon-krzyzak.png`, `telefon-poziomo.png`, `telefon-wigilia.png` | joystick w pionie i w poziomie, ankieta po Wigilii | slajd techniki, README |

Wszystkie zrzuty naraz, automatycznie: `npm run build && npx tsx tools/media.ts` (serwer + ekran gry 1920×1080 + telefony
w Playwright, mapa `--seed 11`); potem OBEJRZEĆ pliki w `docs/media/`. Szybkie pojedyncze zrzuty ekranu gry: `/admin` → zrzut ekranu; zrzuty telefonów i minigierek: `npm run e2e` → `test-results/zrzuty/`.
