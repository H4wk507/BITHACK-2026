# NORMA: technika (rdzeń w TypeScript)

Zasady gry: [`PROJEKT.md`](PROJEKT.md) · zadania: [`PLAN-PRACY.md`](PLAN-PRACY.md) · protokół: [`protocol.md`](protocol.md) · jak dodać mechanikę: [`rozbudowa.md`](rozbudowa.md).

Repo zawiera **rdzeń** (silnik, sieć, telefon, ekran gry, panel admina, logi, testy) i mechaniki NORMY zbudowane na nim według `PLAN-PRACY.md`.
Partia: lobby → dzien → wieczor → werdykt → … ×4 → wigilia → lobby (`PROJEKT.md` §3; przykład „skrzynka/klik/runda/koniec” usunięty w R6).

## 1. Stack

| Warstwa | Technologia |
|---|---|
| Język | **TypeScript** (tryb `strict`, `noUncheckedIndexedAccess`), moduły ES, importy z rozszerzeniem `.ts` |
| Walidacja danych | **zod**: każda wiadomość od klienta, wiadomości od serwera (w klientach), mapa, manifest grafik, komendy admina |
| Serwer | Node.js ≥ 20.6 uruchamiany przez **tsx** (bez kompilacji), `ws`, `qrcode` |
| Klienci | **esbuild** buduje `src/client/*` → `public/build/*.js`; `<canvas>` (plansza) + HTML/CSS (HUD, telefon) |
| Sprawdzanie typów | `tsc` (TypeScript 7), osobno serwer (`tsconfig.server.json`, typy Node) i klient (`tsconfig.client.json`, typy DOM) |
| Testy | `node:test` przez tsx (logika, kontrakty rejestrów, niezmienniki partii botów), smoke test przez sieć, e2e w przeglądarce (**Playwright**), symulator botów; strażnik zasad `tools/check-rules.ts`; CI: GitHub Actions |
| Dostęp z dowolnej sieci | `cloudflared` (tunel trycloudflare, HTTP/2 po TCP, IPv4) |

## 2. Struktura plików

```
src/
  shared/                 kod wspólny serwera i klientów (TYLKO typy, stałe, schematy zod)
    constants.ts          kolory, kierunki, role, poziomy logów
    protocol.ts           wszystkie wiadomości WebSocket + komendy admina (schematy zod → typy)
    screens.ts            ekrany telefonu (dpad = joystick + AKCJA / choice / card / minigame), HUD, panel, nakładki, komunikaty
    map.ts                format mapy (schemat zod)
    icons.ts              pikselowe ikony w tekstach: ICON_IDS, token `[[id]]`, icon(), splitIcons(), stripIcons()
  server/
    main.ts               start: gra + HTTP + WebSocket + tunel + QR
    http.ts               strony, /health, /log, /admin (tylko lokalnie), /debug
    hub.ts                WebSocket: walidacja, routing, rozsyłanie stanu i ekranów, komendy
    config.ts log.ts tunnel.ts matchlog.ts
    game/
      game.ts             RDZEŃ: klasa Game (gracze, ruch, AKCJA, minigierki, fazy, widoki)
      types.ts            kontrakty: Player, PhaseDef, StationDef
      ids.ts              listy id: PHASE_IDS, STATION_TYPES, ITEM_IDS (kompilator pilnuje rejestrów)
      vars.ts             stan gry z typami: PlayerVars, GameVars + wartości domyślne
      events.ts           mapa zdarzeń gry z typami (wszystkie trafiają do dziennika meczu)
      balance.ts          WSZYSTKIE liczby
      map.ts              wczytanie mapy, checkReachability, generateMap(seed, fallback) (do 50 prób, potem mapa zapasowa)
      mapgen.ts           generator losowej mapy 14×14 (jedna próba: tryGenerateMap)
      weather.ts          pogoda dnia: mróz / zamieć / odwilż (karty, mnożniki g.modifiers, przerębel, weatherFx)
      hazards.ts          utrudnienia dnia: zaspa, awaria, zawał, ślizgawica (installHazards, plan dnia, takt z szyny zdarzeń)
      bots.ts             boty + BFS (nextStep)
      util.ts             RNG z seedem, szyna zdarzeń, plural()
      phases/             fazy: lobby, dzien, wieczor, werdykt, wigilia + _template.ts + index.ts (rejestr)
      stations/           stacje: kopalnia, kotlownia, pakowalnia, stos, dacza, zaspa + _template.ts + index.ts (rejestr)
  client/
    common/net.ts         połączenie z powrotem, walidacja wiadomości, przechwytywanie błędów, token, przeładowanie po nowej budowie (version.json)
    common/icons.ts       tokeny `[[id]]` → <i class="px-ico"> w HTML (iconEl, appendIconText, setIconText)
    host/                 ekran gry: main.ts (HUD, panel, komunikaty, klawisze, debug, wyrzucanie z lobby), render.ts (plansza), assets.ts,
                          widgets.ts (pasek z kreskami, kolor ciepła, tabele paneli), weatherfx.ts (efekty pogody),
                          sound.ts (muzyka bg.wav + syntezowane efekty Web Audio, M = wycisz)
    phone/                telefon: main.ts (profil, routing ekranów, układ poziomy), screens/* (dpad.ts = joystick + AKCJA,
                          stick.ts = logika 8 sektorów joysticka, choice, card, minigame), minigames/* (+ _template.ts, index.ts)
    admin/main.ts         panel admina
public/                   host.html, join.html, admin.html, assets/ (PNG + manifest.json, icons/, music/bg.wav),
                          assets/ui/ (pixel.css – wspólny styl pikselowy, fonts/, STYL.md), build/ (generowane, z version.json)
content/map.json          mapa zapasowa
test/                     <obszar>.test.ts (stacje, fazy, pogoda, mapa, boty, telefon, rdzeń), kontrakty, niezmienniki, bez-emoji,
                          smoke.ts, helpers.ts (setup, scenario), wzorzec.ts / mutacje.ts (golden master, testy mutacyjne)
e2e/                      gra, minigierki, minigierka-szyb, telefon, ekran, admin, rdzen (*.spec.ts), harness/ (Playwright: playwright.config.ts)
tools/                    build-client.ts, dev.ts, sim.ts, sim-diff.ts, check-rules.ts, make-placeholders.ts, verify.sh, hooks/
.github/workflows/ci.yml  CI na każdy PR (reguły, typy, testy, smoke, e2e, porównanie balansu)
```

## 3. Rdzeń: najważniejsze API (`src/server/game/game.ts`)

Stacje i fazy dostają obiekt `g: Game`. Używaj tylko tego, co poniżej.

| Co | API |
|---|---|
| czas, losowanie, liczby | `g.now()`, `g.rng.int(n)` / `.chance(p)` / `.pick(arr)` / `.shuffle(arr)`, `g.balance.<klucz>` |
| stan gry (z typami) | `g.vars.<pole>` (GameVars), `p.vars.<pole>` (PlayerVars), `g.round` (numer dnia) |
| mnożniki dnia (pogoda) | `g.modifiers.moveCooldownMult` (odstęp między krokami elfów i spowolnienie ruchu ciągłego; 1 = normalnie, zamieć 1,4), `.heatDecayMult` (spadek ciepła; mróz 1,5, odwilż 0,6), `.weatherFx` (efekt na TV); ustawia `weather.ts`, zerowane na starcie partii i w lobby |
| pogoda (`weather.ts`) | `startDayWeather(g)` (faza „dzien”, `enter`), `drawWeatherCards(g)`, `pickRandomWeather(g, karty)`, `weatherCard(g, id)` (faza „wieczor”), `setWeather(g, id)` |
| utrudnienia (`hazards.ts`) | `installHazards(g)` (faza „dzien”, `enter`; raz na grę, dalej przez szynę: `phase`, `positions`, `moved`, `object_removed`), `startHazard(g, id)`, `clearHazards(g, ogłoś)`; skutki w `g.vars` (`pakBrokenUntil`, `mineClosedUntil`, zaspy, `slizgawica`) |
| ikony w tekstach | `icon('kilof')` z `src/shared/icons.ts` → token `[[kilof]]` w `toast`, `hud`, `panel`, ekranach telefonu; bez emoji (test `bez-emoji`) |
| gracze | `g.elves()`, `g.spectators()`, `g.byId(id)`, `g.get(token)`; pola: `p.carry`, `p.score`, `p.slot`, `p.x/y`, `p.progress`, `p.role` |
| punkty i statystyki | `g.addScore(p, delta, powód)`, `g.stat(p, 'klucz', ile)` (trafiają do podsumowania partii) |
| zdarzenia | `g.emit('nazwa', dane)` (typ z `events.ts`), `g.bus.on('nazwa', fn)` |
| mapa | `g.objectById(id)`, `g.objectsOfType(typ)`, `g.objectAt(x, y)`, `g.isFree(x, y)`, `g.isAdjacent(p, obj)`, `g.blockTile(x, y, sprite)`, `g.unblockTile(x, y)` |
| ruch ciągły | `g.stick(token, x, y)` (joystick, wektor w osiach mapy); takt liczy pozycję `p.px/p.py` (ułamki, koło `elfRadius` z kolizją i ślizgiem po ścianach, 1 pole na `moveStepMs` × `moveCooldownMult`), a `p.x/p.y` = pole pod środkiem elfa (floor) – na nim działa cała logika. Ustawienie `p.x/p.y` wprost (teleport, poślizg, `move`) = elf dojeżdża do środka pola. Decyzja: `docs/decisions/tech/2026-12-06-swobodny-ruch.md` |
| ruch i poślizg | po każdym udanym kroku elfa zdarzenie `moved` `{ pid, x, y }` (tylko szyna, nie trafia do dziennika meczu); `g.slide(p, dir, pola)` → liczba przejechanych pól: elf jedzie do `pola` pól w `dir` i staje przed przeszkodą / obiektem / elfem, `moved` po każdym polu, przerywa minigierkę; nic nie robi w pauzie i w fazie bez ruchu. Wywołanie w trakcie poślizgu (np. z nasłuchiwacza `moved`) jest ignorowane (0), więc ślizgawica nie zapętla się |
| obiekty w trakcie gry | `g.addObject(obj)` → `false` przy zajętym id / polu / wyjściu poza mapę; `g.removeObject(id)` (przerywa minigierki przy obiekcie). TV dostaje nową mapę; obiekty znikają na starcie partii i w lobby |
| minigierka | `g.startMinigame(p, obj, 'id', poziom)` → po weryfikacji serwera `station.minigameDone(g, p, obj)` |
| komunikat na TV | `g.toast('tekst', 'info' \| 'warn' \| 'good')` |
| fazy | `g.go('id')`, `g.skip()`, `g.currentPhase()`, `g.phase.id` |
| ekran telefonu | `g.defaultDpad(p, podpowiedź)` (joystick + AKCJA z podpisem ze stacji obok) |

**Weryfikacja minigierki przez serwer:** zgodny `attempt`, faza z akcją, brak pauzy, czas ≥ `balance.minigameMinMs`, gracz nadal obok stacji.
Ruch (joystick), poślizg, zniknięcie stacji i koniec fazy przerywają minigierkę.

## 4. Kontrakty

**Faza** (`PhaseDef`, szablon `phases/_template.ts`): `id`, `title`, `allowMove`, `allowAction`, `durationMs(g)`, `next(g)`,
opcjonalnie `enter`, `tick(g, dtMs)`, `exit`, `choose(g, p, id)`, `phone(g, p)` (ekran elfa), `ludPhone(g, p)` (ekran widza),
`phoneInfo(g, p)` (druga linia nagłówka telefonu), `hud(g)` (paski na TV), `panel(g)` (panel na środku TV).

**Stacja** (`StationDef`, szablon `stations/_template.ts`): `type`, `label(g, p, obj)` (podpis AKCJI albo `null`), `action(g, p, obj)`,
opcjonalnie `minigameDone`, `tick(g, obj, dtMs)` (w fazach z akcją), `overlay(g, obj)` (pasek, plakietka, kupka, inny sprite na TV).

**Minigierka** (telefon, `MinigameDef`, szablon `client/phone/minigames/_template.ts`): `id`, `title`, `mount(root, ctx)` → funkcja sprzątająca.
`ctx.level`, `ctx.rng()` (seed od serwera), `ctx.done()`, `ctx.buzz(ms)`.

**Ekrany sterowane przez serwer:** telefon dostaje `PhoneScreen` (`header` + `body`), ekran gry `HostState` (`hud`, `panel`, `overlays`,
`dynamicTiles`, `toasts`, `weatherFx`, `players`). Nowa mechanika zwykle zmienia tylko serwer.

## 5. Jak NORMA (PROJEKT.md) mapuje się na rdzeń

| Element gry | Gdzie w kodzie |
|---|---|
| Kopalnia (minigierka), Kotłownia (ciepło), Pakowalnia (automat), Stos (też kradzież ze stosu), Domek (w kodzie: `dacza`), Zaspa | `stations/*.ts` |
| Dzień, Wieczór, Werdykt, Wigilia | `phases/*.ts` |
| Cel dnia z kreskami NORMA i PONAD NORMĘ | `phases/dzien.ts` → `hud()` (`marks: [{at: plan}, {at: górna}]`), ocena w `phases/wieczor.ts` |
| Ciepło, stos, kupka, ulepszenia, pogoda | `GameVars` w `vars.ts` |
| Schowane prezenty (`sack`), wykopany węgiel, głos | `PlayerVars` w `vars.ts` (punkty = `p.score`) |
| Minigierki lampy / szyb / wagonik / skała | `client/phone/minigames/*.ts` |
| Losowa mapa | `map.ts` → `generateMap(seed, fallback)`, generator w `mapgen.ts` |
| Pogoda, utrudnienia | `src/server/game/weather.ts`, `src/server/game/hazards.ts` (obszar `pogoda`), wpięte w `phases/dzien.ts` → `enter` |
| Efekty pogody na TV | `HostState.weatherFx` → `client/host/weatherfx.ts` |
| Joystick w 8 kierunkach | `client/phone/screens/stick.ts` (sektory → kierunki serwera), `dpad.ts` (dotyk, powtarzanie) |
| Dźwięk i muzyka | `client/host/sound.ts` (efekty z różnicy kolejnych `HostState`) |
| Widzowie wybierają pogodę | `phases/wieczor.ts` → `ludPhone()` + `choose()` z `p.role === 'lud'` |
| Grafiki i podpisy budynków | `public/assets/` + `manifest.json` (`label`) |

## 6. Zasady techniczne

- Każde wejście z zewnątrz (WebSocket, HTTP, plik mapy, manifest) przechodzi przez schemat zod. Nie ma `any`.
- Liczby w `balance.ts`, stan w `vars.ts`, zdarzenia w `events.ts`, id w `ids.ts`. Kompilator wymusza spójność rejestrów.
- Logika gry tylko na serwerze; telefon i TV rysują to, co dostaną.
- Rdzeń (`game.ts`, `types.ts`, `hub.ts`, `shared/*`) to obszar `rdzen`; pozostałe obszary dodają pliki stacji, faz i minigierek,
  a zmiany kontraktu proponują człowiekowi (AGENTS.md, zasada 5).
- Każda zmiana zachowania ma test (AGENTS.md, „Testy”); `npm run rules` i CI to sprawdzają.
- Teksty dla gracza tylko w `content/teksty/*.json` (opis: `content/teksty/README.md`): w kodzie `t('klucz', { zmienne })` / `tl` / `tDynamic`
  z `src/shared/teksty.ts`, w HTML `data-t="klucz"` + `applyTexts()`. Zgodność kluczy i zmiennych: `test/rdzen-teksty.test.ts`.

## 7. Interfejs: styl pikselowy, ikony, przeładowanie

- **`public/assets/ui/pixel.css`** – wspólny styl TV, telefonu i admina: tokeny kolorów (`--bg`, `--ink`, `--amber`…) z palety grafik,
  fonty pikselowe (Pixelify Sans, Jersey 10; SIL OFL), komponenty `.px-btn`, `.px-panel`, `.px-ico` itd., tryb bazowy `body.px-ui`.
  Opis i zasady: `public/assets/ui/STYL.md`. Minigierki nie importują spoza `types.ts` i `src/shared`, więc czytają tokeny z wartościami zapasowymi.
- **Ikony zamiast emoji:** `public/assets/icons/*.png` (16×16), lista w `src/shared/icons.ts`. Teksty z serwera niosą tokeny `[[id]]`
  (`docs/protocol.md`). `test/bez-emoji.test.ts` pilnuje, żeby emoji nie wróciły do kodu i stron.
- **Przeładowanie po nowej budowie:** `public/build/version.json` + `net.ts` (`docs/protocol.md`, „Nowa wersja klientów”).

## 8. Debugowanie

Logi: konsola + `logs/game-*.log` (serwer, TV, telefony; wiadomości niezgodne z protokołem też). Dziennik partii: `logs/match-*.jsonl`,
podsumowanie: `logs/summary-*.json`. `/admin`: stan na żywo, boty, pomijanie faz, teleport, punkty, wyrzucenie gracza z lobby, prędkość, nowa mapa, zrzut ekranu.
`D` na TV: współrzędne i zablokowane pola. `SEED=123`, `SPEED=10`, `DEBUG=1`, `/join?debug`.
Domyślnie każda partia gra na mapie wzorcowej `content/pokaz.json`; pole „losowa mapa (test)” w poczekalni na TV (albo `MAP=losowa`)
włącza nową losową mapę na każdą partię. `MAP=fallback` = mapa wzorcowa `content/map.json` (smoke, e2e, CI).
