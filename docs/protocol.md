# Protokół: telefon / ekran gry ↔ serwer

**Źródło prawdy: `src/shared/protocol.ts` i `src/shared/screens.ts`** (schematy zod → typy TypeScript).
Serwer waliduje każdą wiadomość od klienta (`parseClientMessage`); klienci walidują wiadomości od serwera. Niezgodność trafia do logów.
Nowa wiadomość: schemat w `protocol.ts` + obsługa w `src/server/hub.ts` + wiersz w tej tabeli (zmiana protokołu = obszar `rdzen`, po decyzji człowieka).

## Telefon → serwer

| `t` | Pola | Znaczenie |
|---|---|---|
| `hello` | `role: 'player'`, `token`, `ua` | po każdym połączeniu (token z `sessionStorage`) |
| `profile` | `nick`, `color`, `role: 'elf' \| 'lud'` | dołączenie albo zmiana profilu (elf tylko w lobby) |
| `move` | `dir: 'up' \| 'down' \| 'left' \| 'right'` | krok |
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
| `error` · `full` · `reset` · `ping` | | jak nazwa |

## Ekran gry ↔ serwer

Ekran gry: `hello` z `role: 'host'` (spoza tego komputera także `key`), `host_cmd` (`next`, `pause`, `resume`, `kick_disconnected`, `reset`, `kick` + `pid`), `shot`.

| `t` od serwera | Kiedy | Zawartość |
|---|---|---|
| `world` | połączenie, start partii, zmiana mapy | `map`, `maxElves`, `seed` |
| `state` | 20×/s | `phase`, `hud`, `panel`, `players` (bez punktów), `spectators`, `overlays`, `dynamicTiles`, `toasts`, `weatherFx`, `stats` |
| `qr` | zmiana adresu | `url`, `svg`, `lanUrl`, `tunnel` |
| `problem(s)` | ostrzeżenia i błędy | panel debug |
| `snap` | `GET /debug/snapshot` | ekran gry odsyła `shot` |

## Panel admina (HTTP, tylko z tego komputera)

`GET /admin/state` – pełny stan (punkty, zmienne, statystyki), sieć, ostatnie zdarzenia, problemy.
`POST /admin/cmd` (wymagany `Content-Type: application/json`, Origin tylko localhost), schemat `AdminCmdSchema`:
`start`, `skip`, `pause`, `resume`, `lobby`, `reset`, `kick_disconnected`, `kick {pid}` (tylko lobby; telefon dostaje `error` `kicked` + `lobby`), `add_bot`, `remove_bots`, `new_map {seed?}`,
`teleport {pid, x, y}`, `score {pid, delta}`, `speed {value}`.
