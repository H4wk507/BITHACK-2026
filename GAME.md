# GAME.md – opis gry

> Jedno źródło prawdy o tym, **jaka to gra**. Opisuje stan aktualny – gdy wizja się zmienia,
> popraw ten plik, a powód zapisz w `docs/decisions/design/`.
> Edytuje: lider (po uzgodnieniu z zespołem). Agenci AI: tylko do odczytu.
> Pełne zasady z liczbami: `docs/PROJEKT.md`. Czego jeszcze nie wiemy – wpisane `?`.

## W jednym zdaniu

Elfy razem zrzucają prezenty na stos, żeby wykonać dzienną normę Mikołaja, ale każdy po cichu chowa prezenty
do własnego domku, a przeszkadza mu to, że inni patrzą (i że za dużo kradzieży = wszyscy przegrywają).

- Tytuł roboczy: **NORMA**
- Temat hackathonu: „Wszystko ma swoją cenę” – nasza interpretacja: każda decyzja ma koszt. Kopanie węgla (bonus)
  kosztuje uwagę, bo patrzysz w telefon, a nie na wspólny ekran; kradzież kosztuje ryzyko i normę; nadwyżka na stosie
  to ulepszenie dla wszystkich zamiast punktów dla siebie; oskarżenie niewinnego kosztuje ciebie.
- Gatunek: kooperacyjno-rywalizacyjna gra imprezowa (party game, jak Jackbox) z ruchem po mapie, 3–4 graczy + publiczność.

## Główna pętla gry

1. **Dzień (90 s):** chodzisz elfem po mapie; w kopalni grasz minigierkę na telefonie → węgiel → kotłownia (ciepło)
   → pakowalnia sama robi prezenty → niesiesz prezent na **stos** (norma) albo do **swojego domku** (punkty);
   z pustymi rękami możesz też podkraść prezent ze stosu (AKCJA ×3).
2. **Cel dnia:** pasek z kreskami **NORMA** (poniżej = wszyscy przegrywają) i **PONAD NORMĘ** (nadwyżka = lepsza fabryka jutro).
3. **Wieczór (15 s):** głosujesz na telefonie, kogo wydać (albo nikogo); widzowie wybierają pogodę na jutro.
4. Powtórz 4 dni → **Wigilia**: wynik.

Długość jednej rozgrywki: ok. 8–10 min.

## Sterowanie

Ekran gry na TV/laptopie, gracze na telefonach (przeglądarka, kod QR).

| Akcja | Telefon | Klawiatura (test na laptopie) |
| --- | --- | --- |
| Ruch | krzyżak (przytrzymanie = kolejne kroki) | strzałki |
| Akcja przy budynku | przycisk AKCJA (podpis zmienia się z kontekstem) | spacja |
| Minigierka w kopalni | dotyk: przeciąganie / tapnięcia | – |
| Głosowanie, pogoda | przyciski na ekranie | 1–9 |
| Start / nowa partia (prowadzący) | – | `S` na ekranie gry |
| Pauza (prowadzący) | – | `P` na ekranie gry |
| Restart (prowadzący) | – | `R` na ekranie gry |

## Wygrana, przegrana, wynik

- Wygrana: po 4 dniach z wykonaną normą wygrywa najwięcej punktów.
- Przegrana: którykolwiek dzień poniżej normy = **Lista niegrzecznych**, przegrywają wszyscy.
- Po przegranej / wygranej: ekran z wynikiem i ujawnieniem schowanych prezentów, ankieta na telefonach, `S` = nowa partia (domyślnie ta sama mapa wzorcowa; nowa mapa co partię z polem „losowa mapa (test)” w poczekalni).
- Wynik / punkty: prezenty schowane w domku + **Przodownik Pracy +5** (najwięcej węgla) + **Premia +2** (ostatni dzień ponad normę);
  wydany na wieczornym głosowaniu traci wszystkie schowane prezenty, głos na niewinnego −1.

## Ekrany

- [ ] Ekran startowy / lobby (kod QR, lista graczy i widzów, 3 zdania zasad, „Enter = start”)
- [ ] Gra + HUD – HUD pokazuje: dzień X/4 (z ikoną pogody) i pod nim budzik z czasem, pasek celu z prezentem (klocek na prezent) i medalami progów NORMA i PONAD NORMĘ, pierścień ciepła, komunikaty
- [ ] Pauza
- [ ] Wieczór (głosy x/n, karty pogody), werdykt
- [ ] Wigilia (tabela punktów, ujawnienie schowanych prezentów) / Lista niegrzecznych
- [ ] Telefon: profil, krzyżak + AKCJA, minigierka, głosowanie, wynik, ankieta
- [ ] Telefon widza: wybór pogody

## Styl

- Grafika: pixel art w izometrii (kafel 32×16), elfy 16×24, magenta = kolor gracza; dziś placeholdery do podmiany.
- Paleta: `#140D06` (tło), `#F3E6C8` (tekst), `#FFB000` (akcent), `#C8372D` (czerwień Partii), `#E8F0F7` (śnieg), `#46A758` (zieleń).
- Font: systemowy monospace (`ui-monospace`, Menlo, Consolas) – bez licencji; docelowy pixel font: ?
- Muzyka: ? (nastrój: zimowa, lekko radziecka, humorystyczna)
- Dźwięki: ? (krótkie, retro)
- Inspiracje: Jackbox (telefony jako piloty, publiczność), Among Us (proste minigierki, uwaga zabrana przez zadanie),
  Overcooked (chaos przy wspólnej pracy), Darkest Dungeon (każdy dzień trudniejszy).

## Zakres

### Musi być (MVP – grywalne od początku do końca na ~6. godzinę)

- [ ] Ruch po mapie z telefonów, kod QR, dowolna sieć (jest)
- [ ] Kopalnia z 3 minigierkami na telefonie, kotłownia z ciepłem, automatyczna pakowalnia, stos, domki
- [ ] Cel dnia z dwiema kreskami, porażka poniżej normy, kolejka ulepszeń
- [ ] Wieczorne głosowanie (większość, kary), Wigilia z punktami
- [ ] 4 dni, ekran końca, restart

### Fajnie, jeśli zdążymy (w tej kolejności)

1. Losowa mapa co partię
2. Pogoda (mróz, zamieć, odwilż) wybierana przez widzów
3. Mini-utrudnienia (zaspa, awaria, zawał, ślizgawica)
4. Muzyka i dźwięki, własne grafiki
5. Rozszerzenia z `docs/DODATKI.md`

### NIE robimy

- poszlaki i podpowiedzi na ekranie gry (kradzież widać tylko wzrokiem)
- dym z komina domku, mgła
- nerwy / stres, wyprawy, tajni zdrajcy
- zapis gry, konta, ranking online
- aplikacja na telefon (tylko przeglądarka), Godot

## Wymagania hackathonu

- Na czym grają jurorzy: przeglądarka – ekran gry na laptopie prowadzącego + telefony (kod QR); jurorzy mogą być widzami
- Gdzie oddajemy: publiczne repo GitHub + prezentacja (formularz)
- Termin oddania: 6.12.2026, 11:15 (formularz); prezentacja 11:45, maks. 7 min
- Gotowe assety / assety z AI: dozwolone na licencji pozwalającej na użycie; źródła w README
- Kryteria oceny: grywalność 25, oryginalność 25, łatwość opanowania 15, audiowizualność 10, spójność 10, zgodność z tematem 10, potencjał rozwoju 5

## Obszary

Podział pracy (lista obszarów i plików: `AGENTS.md`, zadania: `docs/PLAN-PRACY.md`).

| Obszar | Właściciel | Odpowiada za |
| --- | --- | --- |
| rdzen, faza-* (A) | ? | logika gry, cel dnia, głosowanie, Wigilia |
| mapa, pogoda, boty (B) | ? | generator mapy, pogoda, utrudnienia, symulacja balansu |
| telefon, minigierka-* (C) | ? | kontroler, minigierki, ekran widza |
| ekran, grafika (D) | ? | plansza, HUD, efekty, ekrany faz, grafiki |
