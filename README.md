# bithack-2026 · NORMA

Gra imprezowa w przeglądarce na temat **„Wszystko ma swoją cenę”**: wspólny ekran (TV/rzutnik) i telefony jako kontrolery
(kod QR, działa z dowolnej sieci). Elfy Mikołaja razem wykonują plan prezentów… i po cichu chowają je do własnych dacz,
kiedy inni kopią węgiel na telefonach.

**Zasady pracy: [AGENTS.md](AGENTS.md)**, przeczytaj przed pierwszą zmianą. **Czym jest gra: [GAME.md](GAME.md).**

## Wymagania

- [Node.js](https://nodejs.org/) **≥ 20.6**. Reszta (TypeScript, esbuild, tsx, zod) instaluje się przez `npm install`.
- Do gry z dowolnej sieci: [`cloudflared`](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/)
  (macOS: `brew install cloudflared`, bez konta). Bez niego działa tryb sieci lokalnej (`npm run lan`).
- Bash do `tools/verify.sh` (na Windowsie Git Bash).
- Telefony: dowolna współczesna przeglądarka (Safari 15+, Chrome 90+), nic nie instalujemy.

## Uruchomienie

```bash
npm install
npm start        # buduje klientów + serwer z tunelem: telefony z dowolnej sieci
npm run lan      # tylko ta sama sieć Wi-Fi
npm run dev      # praca nad kodem: przebudowa klientów i restart serwera przy zmianie (bez tunelu)
```

| Adres | Co |
|---|---|
| `http://localhost:8788/host` | ekran gry (TV): plansza, HUD, kod QR |
| `http://localhost:8788/admin` | panel admina (tylko z tego komputera) |
| kod QR z ekranu gry | telefony graczy (elf albo Lud) |

Ekran gry: `S` start / nowa partia, `P` pauza, `D` nakładka debug, `F` pełny ekran, `K` usuń rozłączonych, `R` reset.

## Struktura

```
src/shared/          typy, stałe i schematy zod wspólne dla serwera i klientów (protokół, ekrany, mapa)
src/server/          serwer: HTTP, WebSocket, tunel, logi, dziennik meczu
src/server/game/     rdzeń gry (game.ts) + stacje/ + fazy/ + vars/events/balance/ids + boty + mapa
src/client/phone/    telefon: profil, ekrany, minigierki/
src/client/host/     ekran gry: HUD, panele, plansza
src/client/admin/    panel admina
public/              strony HTML, grafiki (assets/), zbudowany JS (build/, generowany)
content/             mapa zapasowa
test/                testy logiki, protokołu, mapy + smoke test przez sieć
tools/               verify.sh, build-client.ts, dev.ts, sim.ts, make-placeholders.ts
```

Szczegóły i API rdzenia: [`docs/TECH.md`](docs/TECH.md). Kto co edytuje: [`AGENTS.md`](AGENTS.md), sekcja „Obszary”.

## Dokumentacja

| Plik | Co |
|---|---|
| [`docs/KONCEPCJA.md`](docs/KONCEPCJA.md) | gra w 2 minuty |
| [`docs/PROJEKT.md`](docs/PROJEKT.md) | pełne zasady gry (GDD) |
| [`docs/TECH.md`](docs/TECH.md) | stack, struktura, API rdzenia, mapowanie gry na kod |
| [`docs/PLAN-PRACY.md`](docs/PLAN-PRACY.md) | granularne zadania dla zespołu (etapy, kamienie milowe) |
| [`docs/protocol.md`](docs/protocol.md) | wiadomości WebSocket i API `/admin` |
| [`docs/rozbudowa.md`](docs/rozbudowa.md) | jak dodać stację, fazę, minigierkę, zdarzenie |
| [`docs/assets.md`](docs/assets.md) | jak podmienić grafiki |
| [`docs/DODATKI.md`](docs/DODATKI.md) | rozszerzenia na później |

## Weryfikacja (przed każdym commitem)

```bash
tools/verify.sh      # typy (serwer i klient) + testy logiki + smoke test całej gry przez sieć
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
