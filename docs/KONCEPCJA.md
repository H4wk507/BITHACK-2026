# NORMA: koncepcja w 2 minuty

**BIT Festiwal 2026**, game jam 24 h, temat: **„Wszystko ma swoją cenę”**.
Oddanie: publiczne repo + prezentacja (formularz do 6.12.2026, 11:15), pokaz przed jury 7 min.

## O co chodzi

Elfy Mikołaja codziennie zrzucają prezenty na wspólny stos, żeby wykonać plan. Każdy może po cichu chować prezenty
do własnej daczy, a najłatwiej kraść wtedy, gdy inni patrzą w telefony, bo kopią węgiel. Za dużo kradzieży = plan pada i przegrywają wszyscy.

## Jak się gra

- **Wspólny ekran (TV)** pokazuje losowo generowaną wioskę. **Telefony** to piloty: joystick, przycisk AKCJA, w kopalni minigierka.
- **Kopalnia** (minigierka na telefonie) → węgiel → **kotłownia** (ciepło) → **pakowalnia** sama wyrzuca prezenty → **stos** (plan) albo **twoja dacza** (twoje punkty).
- **Cel dnia:** jeden pasek z dwiema kreskami: **plan** (poniżej = wszyscy przegrywają) i **ulepszenie** (nadwyżka = lepsza fabryka jutro).
- **Wieczór:** głosowanie, kogo wydać. Wydany oddaje schowane prezenty, głos na niewinnego kosztuje punkt.
- **Losowość:** nowa mapa co partię, pogoda co dzień (mróz, zamieć, odwilż; wybierają **widzowie** z telefonami), mini-utrudnienia (zaspa, awaria, zawał, ślizgawica).
- **Wigilia (po 4 dniach):** schowane prezenty + **Przodownik Pracy** (+5 za najwięcej węgla) + **Premia** (+2, jeśli ostatni dzień przebił górną kreskę).

## Dlaczego to pasuje do tematu

Kopiesz (bonus) = nie widzisz, kto kradnie. Pilnujesz = nie pracujesz. Kradniesz = ryzyko i zagrożenie planu.
Zostawiasz nadwyżkę = ulepszenie dla wszystkich zamiast punktów dla siebie. Oskarżasz = płacisz za pomyłkę.

## Dokumenty

| Plik | Co |
|---|---|
| [`PROJEKT.md`](PROJEKT.md) | pełne zasady (GDD): liczby, minigierki, pogoda, utrudnienia, ekrany, przypadki brzegowe |
| [`TECH.md`](TECH.md) | technologia, architektura, zmiany w kodzie, protokół, generator mapy, logi, testy |
| [`PLAN-PRACY.md`](PLAN-PRACY.md) | zadania dla 4 osób, kamienie milowe, playtest |
| [`DODATKI.md`](DODATKI.md) | rozszerzenia po zbudowaniu rdzenia |
| [`archiwum/`](archiwum/) | wcześniejsze warianty (historia decyzji) |

**Odrzucone po drodze:** Godot (przeglądarka = zero instalacji na telefonach), rury ciepłownicze, poszlaki na TV, nerwy i wyprawy (za dużo zasad),
licytacje „Czarny rynek” (odłożone).
