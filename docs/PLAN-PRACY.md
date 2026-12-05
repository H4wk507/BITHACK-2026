# NORMA: plan pracy

Zasady: [`PROJEKT.md`](PROJEKT.md) · technika: [`TECH.md`](TECH.md). Kod: katalog główny repo (`server/`, `public/`, `content/`, `test/`, `tools/`).

## Role

| Osoba | Obszar | Pliki |
|---|---|---|
| **A** | logika gry: stacje, fazy, cel dnia, głosowanie | `server/game/game.js`, `stations/`, `phases/`, `balance.js` |
| **B** | losowość i boty: generator mapy, pogoda, utrudnienia, symulacja | `server/game/mapgen.js`, `weather.js`, `hazards.js`, `bots.js`, `tools/sim.js` |
| **C** | telefon: minigierki, ekrany, Lud | `public/js/phone.js`, `public/js/minigames/`, `public/join.html` |
| **D** | ekran gry i grafika: HUD, mapa, efekty, ekrany faz, grafiki | `public/js/render.js`, `public/js/host.js`, `public/host.html`, `public/assets/` |

Każdy edytuje swoje pliki. Wspólne: `server/hub.js` (protokół) i `docs/protocol.md` (zmiany ustalamy na głos).

## Zadania

Każde zadanie: **gotowe, gdy** test lub widoczny efekt działa, a `npm run check` jest zielony.

### Etap 1: rdzeń (cel: grywalna partia na mapie z PoC)

| ID | Kto | Zadanie | Gotowe, gdy | Zależy | Czas |
|---|---|---|---|---|---|
| Z1 | A | Pakowalnia jako automat (`tick` + kupka + AKCJA podnieś), `magazyn` → `stos`, stały cel na razie | test: bez ciepła nie ma prezentów, kupka maks. 6 | – | 1 h |
| Z2 | A | Kopalnia → minigierka: `startMinigame`, `minigame_done` / `minigame_cancel`, walidacja (czas, odległość, faza), ruch przerywa; ⛏️ w stanie gracza | test: za szybki wynik odrzucony, węgiel po ukończeniu | – | 1,5 h |
| Z3 | A | Cel dnia z dwiema kreskami (`goals`, `goalScale`), porażka → `koniec`, kolejka ulepszeń (piec, taśma, kilof), Premia w dniu 4 | test: każdy próg i porażka | Z1 | 1,5 h |
| Z4 | A | Fazy: `dzien` (koniec dnia: ręce przepadają), `wieczor` (głosowanie elfów), `werdykt`, `koniec` (Przodownik, Premia, ujawnienie worków); usunięcie `clues.js` i inspekcji | test: pełna partia 4 dni na udawanym zegarze | Z3 | 1,5 h |
| Z9 | C | Minigierki: `lampy`, `szyb`, `wagonik` + `skala` (interfejs z TECH 3.3), poziomy trudności, ✕ przerwij | każda działa na telefonie jedną ręką w 3–5 s | – | 3 h |
| Z9b | C | `phone.js`: ekran `minigame`, po ukończeniu `minigame_done`, powrót do krzyżaka | węgiel w rękach po minigierce | Z2, Z9 | 0,5 h |
| Z11a | D | HUD: pasek celu z kreskami, ciepło, dzień, timer; ⛏️ nad kopiącymi; kupka przy pakowalni; stos rośnie | czytelne z 3 m | Z1, Z3 | 1,5 h |
| Z12 | D | Panele: wieczór (głosy x/n), werdykt, Wigilia (tabela + worki), Lista niegrzecznych | jury rozumie bez komentarza | Z4 | 1,5 h |
| Z8a | B | Boty: kopanie z odczekaniem, kupka → stos, złodziej → dacza; smoke test na nowe zasady | `npm run smoke` zielony | Z1–Z4 | 1,5 h |

**Kamień milowy M1 (ok. 3–4 h przy 4 osobach): playtest rdzenia w 4 osoby.**

### Etap 2: losowość

| ID | Kto | Zadanie | Gotowe, gdy | Zależy | Czas |
|---|---|---|---|---|---|
| Z5 | B | `mapgen.js` (TECH 4) + `world` wysyłany po starcie + przycisk „nowa mapa” w `/admin` | 200 seedów = 200 poprawnych map | – | 2 h |
| Z6 | B | `weather.js`: mróz, zamieć, odwilż (pęknięte pola); dzień 1 spokojny | test mnożników | Z4 | 1 h |
| Z6b | C | Lud: „DOŁĄCZ JAKO LUD”, ekran 2 kart pogody w wieczór, wynik do serwera | 3 telefony Ludu wybierają pogodę | Z6 | 1 h |
| Z7 | B | `hazards.js` + `stations/zaspa.js`: zaspa, awaria, zawał, ślizgawica; liczba wg dnia | test każdego | Z4 | 2 h |
| Z11b | D | Efekty: śnieżyca (zamieć), pęknięty lód, zaspa, ślizgawica, zepsute budynki, komunikaty radia | widać i rozumiesz bez czytania | Z6, Z7 | 1,5 h |
| Z13 | D | Grafiki zastępcze: stos (4 etapy), kupka prezentów, zaspa, lód, ulepszone budynki, ikony pogody; `manifest.json` | smoke: wszystkie pliki istnieją | – | 1,5 h |

**M2: playtest z losową mapą, pogodą i utrudnieniami.**

### Etap 3: szlif i pokaz

| ID | Kto | Zadanie | Gotowe, gdy | Czas |
|---|---|---|---|---|
| Z8b | B | `npm run sim`: strojenie `goals` i ciepła (cel: plan w 50–75% partii) | raport z symulacji | 1 h |
| Z10 | C | Nagłówek telefonu z celem dnia, podpisy AKCJI, wibracje, ankieta | czytelne jedną ręką | 1 h |
| Z14 | wszyscy | Playtest, poprawki, nagranie mp4 (zapas na pokaz), slajdy, README | gotowe do oddania | 2 h |
| Z15 | D (+ grafik) | Podmiana grafik zastępczych na własne | gra wygląda spójnie | wg czasu |

## Kamienie milowe

| Kiedy | Co | Kryterium |
|---|---|---|
| **M1** | rdzeń | 4 osoby grają pełną partię; minigierki działają na telefonach; `npm run check` zielony |
| **M2** | losowość | każda partia ma inną mapę i pogodę; utrudnienia nie psują gry |
| **M3** | zamrożenie funkcji | tylko poprawki, grafiki, balans |
| **Oddanie** | repo publiczne + prezentacja | formularz do 6.12.2026, 11:15 (wysyłamy do 10:30) |

## Zasady pracy

- Gałąź na zadanie (`z2-kopalnia-minigierka`), merge do `main` po zielonym `npm run check`.
- Liczby tylko w `balance.js`; zmiana balansu = `npm run sim` przed i po.
- Nowe zdarzenie gry = `g.emit(...)` (trafia do dziennika) + test.
- Grafiki: podmiana pliku PNG pod tą samą nazwą ([`assets.md`](assets.md)).
- Problem dłużej niż 30 min = mówisz zespołowi.

## Playtest: co obserwujemy

| Pytanie | Jak mierzymy |
|---|---|
| czy minigierka naprawdę odciąga wzrok i daje okazję do kradzieży? | dziennik: kradzieże w czasie, gdy ktoś kopał |
| czy nadwyżka kusi? | dzienna nadwyżka nad planem i liczba kradzieży przy stosie blisko kreski |
| czy głosowanie ma sens bez poszlak? | trafne wydania / wszystkie wydania |
| czy pogoda i utrudnienia są odczuwalne? | ankieta + obserwacja |
| czy plan jest osiągalny? | symulacja + partie: 50–75% wykonanych |
| zabawa i chęć rewanżu | ankieta ≥ 4/5, czy proszą o drugą partię |
