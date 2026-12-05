# NORMA · PoC „Stacje na mapie”

Elfy (gracze z telefonami) chodzą po wiosce: kopią węgiel, grzeją kotłownię, pakują prezenty i zanoszą je do magazynu (plan Mikołaja)
albo po cichu do własnej daczy (worek). Po każdym dniu inspekcja z poszlakami i głosowaniem. 3 dni, potem Wigilia.
**Uwaga:** ten kod działa jeszcze według zasad pierwszego PoC (`../docs/archiwum/POC-MAPA.md`). Docelowe zasady: `../docs/PROJEKT.md`, plan przebudowy: `../docs/PLAN-PRACY.md`.

## Start

```bash
cd poc-mapa
npm install
npm start        # z tunelem: telefony z dowolnej sieci (wymaga: brew install cloudflared)
npm run lan      # tylko ta sama sieć Wi-Fi
```

| Adres | Co |
|---|---|
| `http://localhost:8788/host` | ekran gry (TV): plansza, HUD, kod QR |
| `http://localhost:8788/admin` | panel admina (tylko z tego komputera) |
| kod QR z ekranu gry | telefony graczy |

**Ekran gry:** `S` start / nowa partia, `P` pauza, `D` nakładka debug, `F` pełny ekran, `K` usuń rozłączonych, `R` reset.

## Playtest w 4 osoby (checklista)

1. `npm run check`: testy i smoke test muszą być zielone.
2. `npm start`, otwórz ekran gry na TV/rzutniku, `F` = pełny ekran. Obok otwórz `/admin` na laptopie.
3. Gracze skanują QR, wybierają nick i kolor, chodzą po wiosce (rozgrzewka). Mniej niż 4 osoby? Dodaj boty w `/admin`.
4. `S` na ekranie gry = start. **Nie tłumaczcie zasad**, obserwator notuje pytania i momenty zagubienia.
5. Po Wigilii telefony pokazują ankietę (3 pytania). Druga partia: `S`.
6. Wyniki: `logs/summary-*.json` (statystyki graczy), `logs/match-*.jsonl` (każde zdarzenie), ankiety w logu serwera.

## Debugowanie

| Narzędzie | Do czego |
|---|---|
| konsola serwera + `logs/game-RRRR-MM-DD.log` | wszystkie logi: serwer, ekran TV i telefony (błędy JS, rozłączenia, odrzucone wiadomości) |
| `logs/match-<id>.jsonl` | dziennik partii: każde zdarzenie gry + pozycje co sekundę |
| `logs/summary-<id>.json` | podsumowanie partii: worki, wydobycie, pakowanie, kradzieże, wpadki, bezczynność |
| `/admin` | podgląd na żywo (gracze, worki, głosy, zdarzenia, błędy) + pomiń fazę, pauza, boty, daj przedmiot, teleport, ciepło, prędkość, zrzut ekranu |
| `D` na ekranie gry | pola zablokowane (czerwone), strefy stacji (turkus), współrzędne, kierunek i ręce elfów, statystyki sieci |
| `/join?debug` | logi na ekranie telefonu |
| `curl localhost:8788/debug/snapshot` | zrzut planszy do `logs/` |
| `SEED=123 npm start` | powtarzalne losowanie (seed widać w `/admin` i w nazwie dziennika) |
| `SPEED=10 npm start` | czas gry 10× szybciej (sprawdzanie faz) |
| `DEBUG=1 npm start` | także logi poziomu debug w konsoli |

## Testy

```bash
npm test              # 11 testów logiki (stacje, ciepło, pakowanie, worki, głosowanie, pauza, pełna partia, powtarzalność)
npm run smoke         # ~20 s: serwer, strony, grafiki, TV + 2 telefony + 2 boty grają pełną partię przez sieć, dziennik, brak błędów
npm run check         # oba powyższe
npm run sim -- 200    # 200 partii samych botów: % wykonanych planów, kradzieże, wpadki (strojenie balance.js)
npm run sim -- 100 gornik,zlodziej,zlodziej,mieszany   # inny skład ról
```

## Struktura i rozbudowa

```
content/map.json                mapa: podłoże, stacje, dacze, drzewa, punkty startowe (bez kodu)
server/game/balance.js          WSZYSTKIE liczby gry
server/game/game.js             rdzeń: gracze, ruch, AKCJA, silnik faz, widoki dla TV/telefonu/admina
server/game/stations/*.js       stacje (kopalnia, kotłownia, pakowalnia, magazyn, dacza) + _template.js
server/game/phases/*.js         fazy (lobby, praca, inspekcja, wynik, koniec) + _template.js
server/game/clues.js            poszlaki na inspekcję
server/game/bots.js             boty z rolami (górnik, pakowacz, złodziej, mieszany)
server/hub.js                   sieć: WebSocket, ekrany telefonów, komendy TV i /admin
server/matchlog.js              dziennik i podsumowanie partii
public/js/render.js             plansza na TV
public/js/phone.js              telefon: profil + ekrany dpad / choice / card
public/assets/                  grafiki (podmieniamy na swoje: docs/assets.md)
```

**Nowa mechanika w 30 minut:** `docs/rozbudowa.md`. Protokół wiadomości: `docs/protocol.md`.
