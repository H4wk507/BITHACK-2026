# Testy e2e na trzech silnikach: Chromium, Firefox, WebKit (Safari)

Data: 2026-12-06
Status: przyjęta
Autor: Piotr Skowroński
Dotyczy: playwright.config.ts, e2e/przegladarki*.ts, .github/workflows/ci.yml, tools/verify.sh

## Kontekst

Gracze przychodzą z własnymi telefonami: iPhone (Safari = WebKit, na iOS każda przeglądarka to WebKit), Android (Chrome),
czasem Firefox. Ekran gry też bywa otwarty w Safari na Macu. E2E działały tylko w Chromium (decyzja
`2026-12-05-testy-i-ci.md`), więc różnice silników (Pointer Events i `setPointerCapture` w joysticku, CSS układu telefonu,
`<canvas>`, ładowanie zasobów) wychodziły dopiero przy graniu.

## Decyzja

- `playwright.config.ts` ma trzy projekty: `chromium` (wszystkie testy, jak dotąd), `firefox` i `webkit`
  (tylko `e2e/przegladarki.spec.ts` – `testMatch`).
- `e2e/przegladarki.spec.ts`: ścieżka gracza z tymi samymi asercjami na każdym silniku – ekran gry (QR, plansza na canvasie,
  klawisze S/P), telefon (dołączenie palcem, joystick rusza elfem, AKCJA → minigierka z serwera, ankieta),
  układ telefonu w pionie i poziomie, każda minigierka z rejestru (chaos dotyku, sprzątanie), panel admina.
- `e2e/przegladarki-porownanie.spec.ts` (tylko projekt `chromium`): jeden test otwiera trzy silniki obok siebie,
  mierzy prostokąty ważnych elementów (TV w poczekalni, profil i ekran gry telefonu) i porównuje z Chromium
  (tolerancja 6 px CSS). Zrzuty `test-results/zrzuty/porownanie-<silnik>-*.png`.
- Telefon na każdym silniku ma ten sam ekran CSS (390×664, DPR 3, dotyk). Chromium udaje Androida, WebKit iPhone'a,
  Firefox – Firefoksa na Androidzie bez `isMobile` (Playwright nie obsługuje go w Firefoksie).

## Dlaczego

- Projekty Playwrighta zamiast osobnej konfiguracji: jeden `npm run e2e`, jeden serwer gry, raport z nazwą silnika przy teście.
- Nie cały zestaw na trzech silnikach: istniejące testy używają CDP (dotyk wieloma palcami – tylko Chromium) i `isMobile`
  (nie działa w Firefoksie), a potrojenie czasu e2e spowolniłoby każdą weryfikację. Testy silników pokrywają ścieżkę gracza;
  szczegóły jednego obszaru dalej sprawdza Chromium.
- Joystick testujemy przeciągnięciem myszą (Pointer Events), bo wielodotyk w Playwright jest tylko przez CDP (Chromium).
- Porównanie układu z tolerancją, a nie porównanie pikseli zrzutów: silniki inaczej wygładzają tekst i obraz,
  więc zrzuty nigdy nie są identyczne, a prostokąty elementów pokazują prawdziwe różnice CSS.

## Konsekwencje

- Pierwsze uruchomienie e2e lokalnie: `npx playwright install chromium firefox webkit`. Bez Firefoksa/WebKitu e2e pada
  z komunikatem „Executable doesn't exist” – to nie błąd gry.
- E2E trwa dłużej (o ok. 1,5–2 min). Same testy silników: `npx playwright test przegladarki`, jeden silnik: `--project=webkit`.
- Nowa funkcja na ścieżce gracza (nowy ekran telefonu, nowe sterowanie) = rozszerz `e2e/przegladarki.spec.ts`,
  a ważne elementy nowego ekranu dopisz do `SCREENS` w porównaniu.
- WebKit w Playwright to nie prawdziwe Safari na iOS (brak np. paska adresu i klawiatury ekranowej), ale ten sam silnik
  układu, JS i zdarzeń – łapie większość różnic. Na koniec i tak zagraj na prawdziwym iPhonie.
