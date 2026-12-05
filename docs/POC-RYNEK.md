# PoC „Czarny rynek”: plan do akceptacji

**Cel PoC:** w ~5 godzin mieć grę, w którą zagrają 4 osoby (10–12 minut na partię) i która odpowie na pytanie:
**czy licytacja w ciemno, w której płacą wszyscy, jest emocjonująca i zrozumiała bez tłumaczenia?**
Budujemy na obecnej bazie (`game/`: serwer, telefony przez QR, tunel, logi).

---

## 1. Zasady PoC (wersja minimalna)

| Element | Zasada |
|---|---|
| Gracze | 3–4, każdy ma **prywatny portfel** (start 20 rubli, pensja +5 na dzień) |
| Cel wspólny | **Plan Mikołaja**: 30 prezentów do Wigilii. Niewykonany plan = przegrywają wszyscy |
| Cel prywatny | przy wykonanym planie wygrywa najbogatszy |
| Przebieg | 3 dni × 3 kontrakty = 9 licytacji |
| Kontrakt | karta na TV, np. „Prezenty do Kijowa: +4 do planu, zwycięzca dostaje 10 rubli” |
| Licytacja | 15 s; na telefonie ▲▼ ustawiasz ofertę w tajemnicy, AKCJA blokuje (można odblokować do końca czasu) |
| Rozstrzygnięcie | odsłonięcie ofert po kolei; najwyższa wygrywa, remis = nikt. **Płacą wszyscy** |
| Gdzie idą pieniądze | do **Skarbca Partii**: co 5 rubli = +1 prezent do planu |
| Dylemat | wysokie oferty pomagają planowi, ale opróżniają portfel; zerowe oferty = gapowicz, ale plan stoi |

**Etapy:** PoC-1 to sam rdzeń (aukcje, skarbiec, plan). PoC-2 dodaje **giełdę węgla** (cena rośnie, gdy kupujecie) i **prywatne cynki** na telefonach. PoC-3 dodaje **zdarzenia dnia** i **łapówki**. Testujemy po PoC-1, a dalej tylko, jeśli rdzeń bawi.

---

## 2. Architektura: łatwe dobudowywanie mechanik

1. **Fazy jako moduły** (`server/phases/*.js`). Każda faza to obiekt z `enter`, `onInput`, `tick`, `exit`, `hostView`, `phoneView`.
   Silnik przełącza fazy według scenariusza dnia. Nowa mechanika to nowy plik, bez ruszania reszty.
2. **Telefon sterowany przez serwer.** Telefon ma kilka uniwersalnych komponentów: `number` (▲▼ + AKCJA), `choice` (lista przycisków),
   `card` (informacja albo cynk), `dpad`, `wait`. Faza mówi, co pokazać, a telefonu nie trzeba przepisywać pod każdą mechanikę.
3. **Treść w danych**: `content/contracts.json`, `events.json`, `tips.json`, `goods.json`. Efekty zapisane prosto, np. `{ "plan": 4, "reward": 10 }`.
   Nowe kontrakty i zdarzenia dopisuje się bez kodu.
4. **Szyna zdarzeń** (`bus.on('auction:resolved', …)`): zdarzenia losowe i modyfikatory podpinają się pod nią, nie pod kod faz.
5. **Szablon** `server/phases/_template.js` i opis „jak dodać własną mechanikę w 30 minut”. To miejsce na wasz własny pomysł.

---

## 3. Logowanie i debugowanie

| Narzędzie | Co daje |
|---|---|
| **Dziennik meczu** `logs/match-<id>.jsonl` | każde zdarzenie gry (dzień, faza, gracz, oferta, wynik), do analizy i odtworzenia |
| **Seed** | każda partia ma numer losowania; ten sam seed = te same kontrakty i zdarzenia (powtarzalne błędy) |
| **Panel admina** `/admin` (tylko lokalnie) | pomiń fazę, pauza, dodaj pieniądze, wywołaj zdarzenie, dodaj bota, podejrzyj ukryte oferty |
| **Boty** | uzupełniają brakujących graczy; strategie: ostrożny, agresywny, gapowicz, losowy |
| **Symulator** `npm run sim -- 1000` | 1000 partii bez UI: jak często plan się udaje, rozrzut majątków, średnie oferty. Balans liczbami, nie na oko |
| **Podsumowanie partii** | czas trwania, wynik planu, czas decyzji graczy, kto był bierny |
| **Ankieta po grze** na telefonie | 3 pytania 1–5 (zabawa, zrozumiałość, czy zagrałbyś znowu) + 1 zdanie, trafia do logów |
| Już jest | logi serwera i przeglądarek, panel debug na TV, zrzuty, `/join?debug` |

---

## 4. Podział pracy PoC (4 osoby, zadania 30–90 min)

### A · Silnik (fazy, losowanie, dziennik)
| ID | Zadanie | Gotowe, gdy | Czas |
|---|---|---|---|
| A1 | Silnik faz z timerem i scenariuszem dnia (moduły w `server/phases/`) | puste fazy przechodzą same, host widzi nazwę i czas | 1,5 h |
| A2 | Lobby → START (klawisz `S` na TV), blokada dołączania w trakcie partii | partia startuje od 3 graczy | 45 min |
| A3 | Seed RNG + dziennik meczu `match-<id>.jsonl` | ten sam seed daje te same kontrakty | 45 min |
| A4 | Protokół ekranów telefonu (`screen` z komponentem i danymi) | faza pokazuje dowolny komponent na telefonie | 1 h |
| A5 | Panel `/admin`: pomiń fazę, pauza, +ruble, podgląd ofert | wszystkie przyciski działają | 1 h |

### B · Mechanika (aukcja, ekonomia, boty)
| ID | Zadanie | Gotowe, gdy | Czas |
|---|---|---|---|
| B1 | Faza AUKCJA: oferty w tajemnicy, blokada i odblokowanie, timeout = ostatnia ustawiona oferta | test jednostkowy przechodzi | 1 h |
| B2 | Rozstrzygnięcie: zwycięzca, remis, płacą wszyscy, Skarbiec → plan | test jednostkowy przechodzi | 45 min |
| B3 | Portfele, pensja, koniec gry (plan, ranking) | partia kończy się wynikiem | 45 min |
| B4 | `content/contracts.json` (15 kontraktów, różne wartości) + losowanie | inne kontrakty w każdej partii | 30 min |
| B5 | Boty 4 strategii + `npm run sim` | raport z 1000 partii | 1,5 h |
| B6 | (PoC-2) Giełda węgla i cynki | cena reaguje na zakupy | 1,5 h |

### C · Telefon (komponenty, czytelność)
| ID | Zadanie | Gotowe, gdy | Czas |
|---|---|---|---|
| C1 | Komponent `number`: duża liczba, ▲▼ (przytrzymanie przyspiesza), AKCJA blokuje i odblokowuje | wygodne jedną ręką | 1 h |
| C2 | Nagłówek: portfel, kolor gracza, stan „ZABLOKOWANE” | widać bez czytania | 30 min |
| C3 | Komponenty `choice`, `card`, `wait` | każda faza może ich użyć | 1 h |
| C4 | Wibracje i dźwięki: blokada, ostatnie 3 s, wynik | czuć moment | 30 min |
| C5 | Ankieta po grze (3 suwaki 1–5 + pole tekstu) | odpowiedzi w logach | 45 min |

### D · Ekran TV (aukcja ma być widowiskiem)
| ID | Zadanie | Gotowe, gdy | Czas |
|---|---|---|---|
| D1 | Układ TV w HTML/CSS: karta kontraktu, timer, Skarbiec, pasek planu, dzień | czytelne z 3 m | 1,5 h |
| D2 | Gracze: kto już zablokował (ikonki, bez kwot) | widać presję czasu | 30 min |
| D3 | **Odsłonięcie ofert** po kolei, od najniższej, z dźwiękiem i trzęsieniem przy zwycięzcy | jest moment „ooo!” | 1,5 h |
| D4 | Ekran końca: plan wykonany albo nie, ranking, „zagraj jeszcze raz” | restart bez odświeżania | 45 min |
| D5 | Instrukcja w 3 planszach przed pierwszym dniem (15 s) | nowy gracz rozumie zasady | 45 min |

### Harmonogram PoC
| Godzina | Bramka |
|---|---|
| H0–0:30 | wspólnie: zasady PoC, nazwy faz i komponentów (ten dokument) |
| **H2** | jedna aukcja od początku do końca na 4 telefonach (bez grafiki) |
| **H4** | pełna partia 3 × 3 + koniec gry + boty i panel admina |
| **H5** | **playtest na 4 osobach**: 2 partie + ankieta, potem decyzja |
| H5–6 | zależnie od wyniku: PoC-2 (giełda i cynki) albo zmiana zasad |

---

## 5. Playtest: co sprawdzamy

| Pytanie | Jak mierzymy |
|---|---|
| Czy licytacja jest emocjonująca? | reakcje przy odsłonięciu (obserwator notuje), ankieta „zabawa” ≥ 4 |
| Czy zasady są jasne? | pierwsza partia bez tłumaczenia; ankieta „zrozumiałość”; ile pytań padło |
| Czy jest dylemat? | rozrzut ofert w dzienniku: nie wszyscy 0 i nie wszyscy maks |
| Czy plan jest osiągalny? | symulator + 2 partie: plan udaje się w 40–70% gier |
| Czy chce się grać znowu? | ankieta + czy gracze sami proszą o rewanż |

**Decyzja po playteście:** rdzeń bawi, to idziemy w PoC-2 i PoC-3. Bawi średnio, to zmieniamy jedną zasadę naraz (np. zwycięzca płaci podwójnie, cynki od startu). Nie bawi, to wracamy do „Taśmy i kamery”, a silnik faz i komponenty telefonu zostają.

---

## 6. Do przemyślenia przez was („coś naszego”)

- **Własny twist w aukcji**, np. jedna oferta na dzień może być „fałszywa” (blef), a Komisarz to sprawdza.
- **Postać, która zmienia reguły dnia**, np. pijany Dziadek Mróz, wymyślona przez zespół.
- **Nagroda dla Ludu**: publiczność głosuje na najbardziej bezczelnego gracza.

Każdy z tych pomysłów to jeden moduł fazy albo jedno zdarzenie w `events.json`.
