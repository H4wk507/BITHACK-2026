# Kontekst: webowa wersja NORMY (`poc-mapa/`)

> Ten plik dotyczy tylko folderu `poc-mapa/` (gra w przeglądarce: Node.js + telefony przez QR).
> Zasady całego repo (Godot, moduły): `../AGENTS.md`. Wybór między wersją webową a Godotem: do decyzji zespołu.


Gra na BITHACK 2026 (game jam 24 h, temat „Wszystko ma swoją cenę”). Najpierw przeczytaj `../docs/KONCEPCJA.md` (2 minuty),
potem `../docs/PROJEKT.md` (zasady) i `../docs/TECH.md` (technika).

## Mapa repo

| Ścieżka | Co |
|---|---|
| `../docs/KONCEPCJA.md` | gra w skrócie i spis dokumentów |
| `../docs/PROJEKT.md` | **obowiązujące zasady gry** (GDD): liczby, minigierki, pogoda, utrudnienia, ekrany |
| `../docs/TECH.md` | technologia, architektura, co zmienić w kodzie, protokół, generator mapy, testy |
| `../docs/PLAN-PRACY.md` | zadania Z1–Z15 dla 4 osób (A logika, B losowość i boty, C telefon, D ekran i grafika) |
| `../docs/DODATKI.md` | rozszerzenia na później |
| `../docs/archiwum/` | stare warianty, nieaktualne |
| `./` (ten folder) | kod gry (Node.js + przeglądarka). **Działa jeszcze według zasad pierwszego PoC**; przebudowa według `PLAN-PRACY.md` |
| `README.md` | start, playtest, debugowanie, testy, struktura |
| `docs/rozbudowa.md` | jak dodać stację, fazę, zdarzenie |
| `docs/protocol.md` | wiadomości WebSocket i API `/admin` |
| `docs/assets.md` | jak podmienić grafiki |

## Komendy (w tym folderze)

```bash
npm install
npm start          # serwer + tunel Cloudflare; TV: localhost:8788/host, admin: localhost:8788/admin
npm run check      # testy logiki + smoke test całej gry przez sieć (MUSI być zielone przed merge)
npm run sim -- 200 # symulacja botów do strojenia balansu
```

## Zasady pracy

- **Technologia stała:** Node.js + `ws` + `qrcode`, czysty JS w przeglądarce, canvas, bez frameworków i bundlerów.
- **Logika gry bez sieci** w `server/game/`. Stacje i fazy to osobne moduły z szablonami `_template.js`.
- **Wszystkie liczby** w `server/game/balance.js`. Balans = zmiana liczb, sprawdzona `npm run sim`.
- **Grafiki** w `public/assets/` + `manifest.json` (magenta `#FF00FF` = kolor gracza).
- **Telefon nie zna zasad**: serwer wysyła ekran (`dpad` / `choice` / `card` / `minigame`).
- Teksty w grze i komentarze po polsku. Odmiana liczebników: pomocnik `prezenty(n)`.
- Każda nowa mechanika: test w `test/game.test.js` + zdarzenie `g.emit(...)` (trafia do dziennika meczu).
- Gałąź na zadanie, merge po zielonym `npm run check`. Nie commitujemy `node_modules/` ani `logs/`.

## Debugowanie

Logi serwera, ekranu TV i telefonów: konsola + `logs/`. Dziennik każdej partii: `logs/match-*.jsonl`,
podsumowanie: `logs/summary-*.json`. Panel `/admin`: stan na żywo, boty, pomijanie faz, teleport, zrzut ekranu.
`SEED=123` = powtarzalne losowanie, `SPEED=10` = szybszy czas gry. Więcej: `README.md`.
