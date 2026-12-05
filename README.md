# bithack-2026 · NORMA

Gra imprezowa w przeglądarce na temat **„Wszystko ma swoją cenę”**: wspólny ekran (TV/rzutnik) i telefony jako kontrolery
(kod QR, działa z dowolnej sieci). Elfy Mikołaja razem wykonują plan prezentów… i po cichu chowają je do własnych dacz,
kiedy inni kopią węgiel na telefonach.

**Zasady pracy: [AGENTS.md](AGENTS.md)**, przeczytaj przed pierwszą zmianą. **Czym jest gra: [GAME.md](GAME.md).**

## Wymagania

- [Node.js](https://nodejs.org/) **≥ 20**.
- Do gry z dowolnej sieci: [`cloudflared`](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/)
  (macOS: `brew install cloudflared`, bez konta). Bez niego działa tryb sieci lokalnej (`npm run lan`).
- Bash do `tools/verify.sh` (na Windowsie Git Bash).
- Telefony: dowolna przeglądarka, nic nie instalujemy.

## Uruchomienie

```bash
npm install
npm start        # serwer + tunel: telefony z dowolnej sieci
npm run lan      # tylko ta sama sieć Wi-Fi
```

| Adres | Co |
|---|---|
| `http://localhost:8788/host` | ekran gry (TV): plansza, HUD, kod QR |
| `http://localhost:8788/admin` | panel admina (tylko z tego komputera) |
| kod QR z ekranu gry | telefony graczy |

Ekran gry: `S` start / nowa partia, `P` pauza, `D` nakładka debug, `F` pełny ekran, `K` usuń rozłączonych, `R` reset.

## Struktura

| Folder | Co tam jest | Kto edytuje |
|---|---|---|
| `server/` | serwer: `index.js` (HTTP, QR), `hub.js` (WebSocket, protokół), `tunnel.js`, `log.js`, `matchlog.js`, `config.js` | lider |
| `server/game/` | logika gry bez sieci: `game.js` (rdzeń), `balance.js` (wszystkie liczby), `bots.js` | lider + właściciel obszaru |
| `server/game/stations/` | stacje (kopalnia, kotłownia, pakowalnia…), jedna stacja = jeden plik | właściciel obszaru |
| `server/game/phases/` | fazy dnia (lobby, dzień, wieczór…), jedna faza = jeden plik | właściciel obszaru |
| `public/` | ekran gry (`host.html`, `js/host.js`, `js/render.js`), telefon (`join.html`, `js/phone.js`), panel `admin.html` | właściciel obszaru |
| `public/assets/` | grafiki PNG + `manifest.json` | grafik |
| `content/` | dane bez kodu (mapa zapasowa) | każdy |
| `test/` | `game.test.js` (logika), `smoke.js` (cała gra przez sieć) | każdy |
| `tools/` | `verify.sh`, `sim.js` (symulacja botów), `make-placeholders.js` | lider |
| `docs/` | zasady gry, technika, plan pracy, protokół, grafiki | każdy |
| `docs/decisions/` | zapis decyzji: dlaczego coś działa tak, a nie inaczej | każdy (nowe pliki) |

## Dokumentacja

| Plik | Co |
|---|---|
| [`docs/KONCEPCJA.md`](docs/KONCEPCJA.md) | gra w 2 minuty |
| [`docs/PROJEKT.md`](docs/PROJEKT.md) | pełne zasady gry (GDD) |
| [`docs/TECH.md`](docs/TECH.md) | architektura, zmiany w kodzie, generator mapy, testy |
| [`docs/PLAN-PRACY.md`](docs/PLAN-PRACY.md) | zadania dla zespołu |
| [`docs/protocol.md`](docs/protocol.md) | wiadomości WebSocket i API `/admin` |
| [`docs/rozbudowa.md`](docs/rozbudowa.md) | jak dodać stację, fazę, zdarzenie |
| [`docs/assets.md`](docs/assets.md) | jak podmienić grafiki |
| [`docs/DODATKI.md`](docs/DODATKI.md) | rozszerzenia na później |

## Weryfikacja (przed każdym commitem)

```bash
tools/verify.sh      # składnia JS + testy logiki + smoke test całej gry przez sieć
npm run sim -- 200   # balans: 200 partii samych botów
```

## Debugowanie

| Narzędzie | Do czego |
|---|---|
| konsola serwera + `logs/game-RRRR-MM-DD.log` | wszystkie logi: serwer, ekran TV i telefony (błędy JS, rozłączenia, odrzucone wiadomości) |
| `logs/match-<id>.jsonl` / `logs/summary-<id>.json` | dziennik partii (każde zdarzenie + pozycje co sekundę) / podsumowanie graczy |
| `/admin` | podgląd na żywo + pomiń fazę, pauza, boty, przedmioty, teleport, ciepło, prędkość, zrzut ekranu |
| `D` na ekranie gry | pola zablokowane, strefy stacji, współrzędne, stan elfów |
| `/join?debug` | logi na ekranie telefonu |
| `SEED=123 npm start` / `SPEED=10 npm start` | powtarzalne losowanie / szybszy czas gry |

## Playtest (checklista)

1. `tools/verify.sh` zielone. `npm start`, ekran gry na TV (`F`), obok `/admin` na laptopie.
2. Gracze skanują QR, wybierają nick i kolor (mniej niż 4 osoby: boty z `/admin`).
3. `S` = start. Nie tłumaczymy zasad, obserwator notuje pytania.
4. Po partii ankieta na telefonach; wyniki w `logs/summary-*.json` i w logu serwera.

## Zadania i skille agentów

- Zadania: GitHub Issues + board [SPRINT 0](https://github.com/users/H4wk507/projects/4).
  Zasady (etykiety, zależności, przekazanie pracy): `AGENTS.md`, sekcja „GitHub: issues i board”.
- Skille: `.claude/skills/` – opis w [.claude/skills/README.md](.claude/skills/README.md).
  `.agents/skills` to symlink do tego folderu, więc te same skille działają w Claude Code,
  Codexie, Gemini CLI, Copilocie i Cursorze.
