# Protokół: telefon / ekran gry ↔ serwer

**Źródło prawdy: `src/shared/protocol.ts` i `src/shared/screens.ts`** (schematy zod → typy TypeScript).
Serwer waliduje każdą wiadomość od klienta (`parseClientMessage`); klienci walidują wiadomości od serwera. Niezgodność trafia do logów.
Nowa wiadomość: schemat w `protocol.ts` + obsługa w `src/server/hub.ts` + wiersz w tej tabeli (zmiana protokołu = obszar `rdzen`, po decyzji człowieka).

## Telefon → serwer

| `t` | Pola | Znaczenie |
|---|---|---|
| `hello` | `role: 'player'`, `token`, `ua` | po każdym połączeniu (token z `sessionStorage`) |
| `profile` | `nick`, `color`, `role: 'elf' \| 'lud'` | dołączenie albo zmiana profilu (elf tylko w lobby) |
| `move` | `dir: 'up' \| 'down' \| 'left' \| 'right'` | krok o pole (boty, starszy telefon); pozycja ciągła dojeżdża do środka pola |
| `stick` | `x`, `y` (liczby w [-1, 1], osie mapy) | joystick: ruch ciągły z kolizją; ponawiany co ~100 ms, `(0, 0)` = puszczony, brak wiadomości > `stickTimeoutMs` = stop |
| `action` | | AKCJA |
| `choose` | `id` | wybór na ekranie `choice` |
| `minigame_done` / `minigame_cancel` | `attempt` | wynik / przerwanie minigierki |
| `pong` | `ts` | odpowiedź na `ping` |
| `log` | `level`, `msg`, `data?` | błędy przeglądarki do logów serwera |

## Serwer → telefon

| `t` | Pola | Znaczenie |
|---|---|---|
| `lobby` | `colors`, `taken`, `elves`, `maxElves`, `phase`, `canJoinAsElf` | ekran profilu (serwer nie zna tego urządzenia) |
| `joined` | `nick`, `color`, `role` | profil przyjęty |
| `screen` | `screen: { header, body }` | co pokazać; `body.kind`: `dpad` · `choice` · `card` · `minigame` (wysyłane tylko przy zmianie) |
| `bump` / `buzz` | `reason` / `ms` | wibracja |
| `error` · `full` · `reset` · `ping` | | jak nazwa; `error` z `code: 'kicked'` = prowadzący wyrzucił gracza z lobby (zaraz po nim `lobby`, telefon wraca do profilu) |

## Ekran gry ↔ serwer

Ekran gry: `hello` z `role: 'host'` (spoza tego komputera także `key`), `host_cmd` (`next`, `pause`, `resume`, `kick_disconnected`, `reset`, `kick` + `pid`, `random_map_on` / `random_map_off`, `add_bot`, `set` + `setting` (`daySec` · `days`) + `value` – ustawienie partii w poczekalni), `shot`.
`random_map_on` / `_off` wysyła pole „losowa mapa (test)” w poczekalni (= `random_map {on}` z `/admin`).
`kick` wysyła TV po kliknięciu gracza na liście w lobby i potwierdzeniu „Wyrzucić NICK?”; działa tylko w lobby (tak samo jak `kick` z `/admin`).

| `t` od serwera | Kiedy | Zawartość |
|---|---|---|
| `world` | połączenie, start partii, zmiana mapy | `map`, `maxElves`, `seed` |
| `state` | 20×/s | `phase`, `hud` (`subtitle`, `progress?` – np. „1/4” obok nazwy fazy, `meters` z kreskami `marks` – `reached?` = stos doszedł dziś do kreski, TV gra fanfarę przy zmianie), `panel`, `players` (bez punktów; `x`/`y` = pole, `fx`/`fy` = pozycja ciągła, liczba całkowita = środek pola), `spectators`, `lud?` (widzowie z imionami: `id`, `nick`, `connected`), `lobby?` (tylko poczekalnia: `maxElves`, `canStart`, `startHint`, `randomMap` – pole „losowa mapa”, `null` = brak generatora, `settings` – ustawienia partii: `id`, `label`, `value`, `choices` z `value` i `label`; inaczej `null`), `overlays`, `dynamicTiles`, `toasts`, `weatherFx` (`none` · `snow` · `frost` · `blizzard` · `thaw`), `stats` |
| `qr` | zmiana adresu | `url`, `svg`, `lanUrl`, `tunnel` |
| `problem(s)` | ostrzeżenia i błędy | panel debug |
| `snap` | `GET /debug/snapshot` | ekran gry odsyła `shot` |

## Panel admina (HTTP, tylko z tego komputera)

`GET /admin/state` – pełny stan (punkty, zmienne, statystyki), sieć, ostatnie zdarzenia, problemy.
`POST /admin/cmd` (wymagany `Content-Type: application/json`, Origin tylko localhost), schemat `AdminCmdSchema`:
`start`, `skip`, `pause`, `resume`, `lobby`, `reset`, `kick_disconnected`, `kick {pid}` (tylko lobby; telefon dostaje `error` `kicked` + `lobby`), `add_bot`, `remove_bots`, `new_map {seed?}`,
`random_map {on}` (tylko lobby: włączone = od razu losowa mapa i losowanie co partię, wyłączone = mapa wzorcowa),
`teleport {pid, x, y}`, `score {pid, delta}`, `speed {value}`.

## Ikony w tekstach: tokeny `[[id]]`

Gra nie używa emoji. Każdy tekst od serwera (nagłówek i ekrany telefonu, HUD, panele, komunikaty radia, plakietki, `badge` nad elfem)
może zawierać token ikony `[[id]]`, np. `[[pogoda_mroz]] MRÓZ`. Lista id, `icon(id)` do składania tekstów i `splitIcons` / `stripIcons`:
`src/shared/icons.ts`. Klient zamienia token na pikselową ikonę: w HTML `appendIconText` / `setIconText` z `src/client/common/icons.ts`
(`<i class="px-ico px-ico--<id>">`, styl w `public/assets/ui/pixel.css`, nigdy `innerHTML`), na canvasie sprite `icon.<id>` z `manifest.json`.
Nieznany token zostaje zwykłym tekstem. Nowa ikona: id w `ICON_IDS` (obszar `rdzen`) + `public/assets/icons/<id>.png` (16×16).

## Nowa wersja klientów: `version.json`

`tools/build-client.ts` po każdej budowie zapisuje `public/build/version.json` (`{ "id": "<czas budowy>" }`). `src/client/common/net.ts`
pobiera id przy starcie strony i przy każdym powrocie połączenia; inne id = `location.reload()` (TV i telefony dostają nowy JS
po restarcie serwera, telefon wraca do partii dzięki tokenowi w `sessionStorage`). Brak pliku albo sieci = brak przeładowania.
Decyzja: `docs/decisions/tech/2026-12-06-przeladowanie-po-nowej-budowie.md`.
