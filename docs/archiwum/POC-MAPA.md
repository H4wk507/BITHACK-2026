# PoC „Stacje na mapie”: plan do akceptacji

**Cel PoC:** grywalna partia na 4 osoby (8–10 minut), która odpowie na pytanie:
**czy chodzenie po wiosce, praca przy stacjach i kradzież do własnej daczy są zabawne i czytelne na wspólnym ekranie?**
Kod: `poc-mapa/` (port 8788). Rynek powstanie później w `poc-rynek/`.

---

## 1. Zasady PoC

| Element | Zasada |
|---|---|
| Gracze | 3–4 elfy, krzyżak = ruch, AKCJA = praca przy stacji obok |
| Ręce | elf niesie najwyżej 1 rzecz (węgiel albo prezent), widać ją nad głową |
| **Kopalnia** | 6 × AKCJA = 1 węgiel do rąk (pasek postępu nad elfem) |
| **Kotłownia** | oddajesz węgiel → +25% ciepła. Ciepło spada co sekundę; przy 0 pakowalnia zamarza |
| **Pakowalnia** | wskaźnik jeździ na TV; AKCJA w zielonym polu = prezent do rąk (działa tylko przy cieple > 0) |
| **Magazyn** | oddajesz prezent → +1 do planu |
| **Dacza (twoja)** | oddajesz prezent → +1 do worka. To przekręt |
| Dzień | PRACA 90 s → INSPEKCJA 30 s → ROZLICZENIE 5 s; PoC ma 3 dni |
| Inspekcja | TV pokazuje poszlaki („wyprodukowano 14, w magazynie 10”, „ktoś 3 razy był przy daczy Oli”); głosowanie na telefonie |
| Kara | wydany elf traci połowę worka; trafny głos daje +1 do worka |
| Koniec | plan (np. 20 prezentów) wykonany → wygrywa największy worek; nie → wszyscy na liście niegrzecznych |

Liczby są startowe. Stroimy je symulacją botów i playtestem, wyłącznie w `BALANCE`.

---

## 2. Architektura: łatwe dobudowywanie

1. **Stacje jako moduły** `server/stations/*.js`: `{ type, canUse(player), onAction(player, ctx), tick(ctx) }`.
   Nowa stacja (np. Sortownia listów) to nowy plik i wpis na mapie.
2. **Fazy jako moduły** `server/phases/*.js` (lobby, praca, inspekcja, rozliczenie, koniec). Ten sam silnik trafi potem do PoC rynku.
3. **Mapa w danych** `content/map.json`: podłoże, stacje, dacze, drzewa, punkty startowe. Mapę zmienia się bez kodu.
4. **Telefon sterowany przez serwer**: komponenty `dpad` (z podpisem AKCJI: „KOP 3/6”, „ODŁÓŻ”, „PAKUJ”), `choice`, `card`, `wait`.
5. **Szyna zdarzeń** (`bus.emit('delivered', …)`): poszlaki, statystyki i przyszłe zdarzenia losowe słuchają, zamiast grzebać w stacjach.
6. **Szablony** `stations/_template.js` i `phases/_template.js` z opisem „własna mechanika w 30 minut”.

---

## 3. Logowanie, monitorowanie, debugowanie

| Narzędzie | Co daje |
|---|---|
| **Dziennik meczu** `logs/match-<id>.jsonl` | każde zdarzenie: ruch, podniesienie, oddanie, kradzież, głos; do analizy i odtworzenia |
| **Seed** | numer losowania w logu i na `/admin`; ten sam seed = te same zdarzenia |
| **Panel `/admin`** (tylko lokalnie, na żywo) | faza i timer, gracze (pozycja, ręce, worek, RTT, ostatnia akcja), zasoby, ostatnie błędy; przyciski: pomiń fazę, pauza, daj przedmiot, teleport, dodaj bota, reset, zrzut ekranu |
| **Nakładka debug na TV** (`D`) | współrzędne pól, pola zablokowane, strefy stacji, stan każdego elfa |
| **Boty z zadaniami** | górnik, pakowacz, tragarz, złodziej; uzupełniają brakujących graczy i grają całe partie |
| **Symulator** `npm run sim -- 200` | partie samych botów bez UI: % wykonanych planów, kradzieże, przestoje |
| **Smoke test** `npm run smoke` | ~20 s: serwer wstaje, strony i `/admin` odpowiadają, 4 boty dołączają, przechodzi pełna partia 3 dni (przyspieszony czas), brak błędów w logach |
| **Testy jednostkowe** `npm test` | noszenie, stacje, ciepło, poszlaki, głosowanie, koniec gry |
| **Podsumowanie partii** | czas przy każdej stacji, bezczynność, kradzieże i wpadki, wynik planu |
| **Ankieta po grze** na telefonie | 3 oceny 1–5 + 1 zdanie, trafia do logów |
| Już działa | logi serwera i przeglądarek, `/join?debug`, zrzuty planszy, test e2e |

---

## 4. Kolejność budowy (robię sam, z punktami kontrolnymi)

| Krok | Co | Sprawdzenie |
|---|---|---|
| 1 | Przeniesienie `game/` → `poc-mapa/`, port 8788, szyna zdarzeń, dziennik meczu, seed | testy jak dziś przechodzą |
| 2 | Silnik faz + lobby ze START (`S` na TV) + podstawa `/admin` | partia z pustymi fazami przechodzi sama |
| 3 | `content/map.json` + stacje jako moduły + noszenie 1 rzeczy | testy jednostkowe stacji |
| 4 | Kopalnia, kotłownia z ciepłem, magazyn, dacze | bot przynosi węgiel i prezenty |
| 5 | Pakowalnia z wskaźnikiem (TV) i podpisem AKCJI na telefonie | gra się w 4 boty |
| 6 | Inspekcja: poszlaki z dziennika + głosowanie (`choice`) + kary | test jednostkowy i e2e |
| 7 | HUD na TV: dzień, timer, plan, ciepło, przedmioty nad głowami, paski stacji, ekran końca | zrzut planszy |
| 8 | Boty z zadaniami + `npm run sim` + `npm run smoke` | raport z symulacji, smoke zielony |
| 9 | Pełny `/admin`, nakładka debug, podsumowanie partii, ankieta | każdy przycisk działa |
| 10 | Grafiki zastępcze stacji, dacz i przedmiotów (podmienialne) + instrukcja w 3 planszach | zrzut planszy i telefonu |

**Pierwsza grywalna wersja po kroku 7.** Kroki 8–10 to narzędzia do testu i szlif.

---

## 5. Playtest (4 osoby, 2 partie)

| Pytanie | Jak mierzymy |
|---|---|
| Czy jest zabawnie? | ankieta „zabawa” ≥ 4, reakcje przy inspekcji |
| Czy widać, co się dzieje? | gracze bez pytań wiedzą, kto co niesie i gdzie; obserwator notuje pytania |
| Czy kradzież ma napięcie? | w dzienniku są kradzieże i wpadki; ktoś kogoś przyłapał wzrokiem |
| Czy plan jest osiągalny? | symulacja + partie: plan udaje się w 40–70% |
| Czy są przestoje? | podsumowanie: bezczynność < 20% czasu, żadna stacja nie jest korkiem |

---

## 6. Miejsce na wasze pomysły

Każdy z nich to jeden moduł stacji albo fazy:
- nowa stacja,
- zdarzenie dnia (zamieć: ciepło spada 2× szybciej),
- inna kara albo nagroda,
- własna postać (np. Komisarz chodzący po mapie, którego wzrok widzi kradzież).
