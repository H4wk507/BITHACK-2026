# NORMA: koncepcja gry

**BITHACK 2026**, game jam 24 h, temat: **„Wszystko ma swoją cenę”**.
Oddanie: publiczne repo + prezentacja (formularz do 6.12.2026, 11:15), pokaz przed jury 7 min.

## Jednym zdaniem

Elfy Mikołaja muszą razem wykonać plan prezentów na Wigilię, ale każdy może po cichu kraść do własnego worka;
jeśli brygada ukradnie za dużo, przegrywają wszyscy.

## Świat

Biegun Północny jako kołchoz „Czerwona Gwiazdka”. Mikołaj zasiada w zarządzie Partii i ogłasza plan, Komisarz Partii robi inspekcje.
Gracze to elfy-brygadziści. Klimat: zima, PRL-owska gospodarka planowa, humor, pixel art w izometrii.

## Format

- **Wspólny ekran** (TV, rzutnik, laptop) pokazuje wioskę i wszystko, co się dzieje.
- **Telefony graczy to piloty**: skanują kod QR (działa z dowolnej sieci), wybierają nick i kolor.
  Sterowanie: krzyżak (ruch) + przycisk AKCJA, a przy głosowaniach ekran z przyciskami.
- 3–4 graczy (brakujących uzupełniają boty), partia ok. 8–10 minut. Inspiracja formatem: Jackbox.

## Zasady (PoC „Stacje na mapie”, wersja do testów)

1. **Kopalnia:** stukasz AKCJA → węgiel do rąk.
2. **Kotłownia:** wrzucasz węgiel → ciepło. Ciepło ciągle spada; bez ciepła pakowalnia zamarza.
3. **Pakowalnia:** AKCJA, gdy wskaźnik jest na zielonym polu → prezent do rąk.
4. **Magazyn:** prezent tutaj = +1 do planu Mikołaja (wspólny cel).
5. **Twoja dacza:** prezent tutaj = +1 do twojego worka (przekręt).
6. **Inspekcja** po każdym dniu: TV pokazuje poszlaki („spakowano 10, w magazynie 7”, „ktoś widział Olę przy daczy”),
   gracze głosują na telefonach. Wydany złodziej traci połowę worka, trafni donosiciele zyskują, fałszywi tracą.
7. **Wigilia** (po 3 dniach): plan wykonany → wygrywa największy worek. Plan niewykonany → przegrywają wszyscy.

## Gdzie jest temat „Wszystko ma swoją cenę”

| Decyzja | Cena |
|---|---|
| schować prezent do worka | prezent mniej dla planu i ryzyko wpadki |
| ogrzewać kotłownię | czas w kopalni zamiast pakowania |
| oskarżyć kogoś | jeśli to niewinny, tracisz ty |
| być uczciwym | bezpieczny, ale z pustym workiem nie wygrasz |

Każdy gracz cały czas wycenia, ile może ukraść, żeby plan się jeszcze udał.

## Status i decyzje

| Co | Stan |
|---|---|
| Silnik, telefony przez QR, tunel, logi, panel admina | gotowe (`poc-mapa/`) |
| PoC „Stacje na mapie” | gotowy, czeka na playtest w 4 osoby (`docs/POC-MAPA.md`) |
| PoC „Czarny rynek” (licytacje w ciemno) | zaplanowany, niezakodowany (`docs/POC-RYNEK.md`) |
| Wybór kierunku | po playteście obu PoC |
| Grafiki | placeholdery, do podmiany przez zespół (`poc-mapa/docs/assets.md`) |

Odrzucone po drodze: Godot (zostajemy przy przeglądarce: zero instalacji na telefonach), sieć ciepłownicza z rurami (za trudna do czytelnego pokazania),
4 surowce i suwaki budżetu z pierwszej wersji „Mikołaja w Partii” (za dużo symulacji na 24 h).

Pomysły na rozbudowę i inne warianty: `docs/POMYSLY.md`.
