# Protokół: telefon / ekran TV ↔ serwer

Jedno połączenie WebSocket na `/ws`, wiadomości JSON z polem `t`. Serwer jest autorytatywny: telefon wysyła tylko intencje,
a **serwer decyduje, jaki ekran ma pokazać telefon**.

## Telefon → serwer

| `t` | Pola | Znaczenie |
|---|---|---|
| `hello` | `role:"player"`, `token`, `ua` | po każdym połączeniu (`token` z `sessionStorage`) |
| `profile` | `nick`, `color` | dołączenie (tylko w lobby) albo zmiana profilu |
| `move` | `dir`: `up` `down` `left` `right` | krok |
| `tap` | | AKCJA |
| `choose` | `id` | wybór na ekranie `choice` (głos, ankieta) |
| `pong` | `ts` | odpowiedź na `ping` |
| `log` | `level`, `msg`, `data` | błędy przeglądarki do logów serwera |

## Serwer → telefon

| `t` | Pola | Znaczenie |
|---|---|---|
| `lobby` | `colors`, `taken`, `count`, `maxPlayers`, `phase` | ekran profilu (gracz jeszcze nie dołączył) |
| `joined` | `you` | profil przyjęty |
| `screen` | `screen` | co pokazać (niżej); wysyłane tylko przy zmianie |
| `bump` | `reason` | odmowa / przeszkoda / pudło (wibracja) |
| `buzz` | `ms`, `event` | krótka wibracja (wydobycie, spakowanie, nowa faza) |
| `error` | `code`, `msg` | np. `color_taken`, `in_progress`, `not_joined`, `bad_msg` |
| `full`, `reset`, `ping` | | jak nazwa |

### Ekrany (`screen.kind`)

| `kind` | Pola | Użycie |
|---|---|---|
| `dpad` | `label` (podpis AKCJI), `hint` | lobby, praca |
| `choice` | `title`, `text`, `options:[{id,label,color?}]`, `selected`, `row?` | głosowanie, ankieta |
| `card` | `title`, `text` | werdykt, wynik |

Każdy ekran ma `header`: `title`, `day`, `days`, `remainingMs`, `carry`, `sack`, `nick`, `color`.

## Ekran TV ↔ serwer

Host: `hello` z `role:"host"` (spoza tego komputera także `key`), `host_cmd` z `cmd`: `next` (klawisz S), `pause`, `resume`, `kick_disconnected`, `reset`.

| `t` od serwera | Kiedy | Zawartość |
|---|---|---|
| `world` | po połączeniu | mapa (`ground`, `objects`), `colors`, `maxPlayers` |
| `state` | 20×/s | `phase`, `day`, `eco`, `pack` (wskaźnik pakowalni), `players` (bez worków), `view` (dane fazy), `stats` |
| `qr` | zmiana adresu | `url`, `svg`, `lanUrl`, `tunnel` |
| `problem(s)` | ostrzeżenia/błędy | panel debug |
| `snap` | `GET /debug/snapshot` | host odsyła `shot` |

## Panel admina (HTTP, tylko lokalnie)

`GET /admin/state` → pełny stan (z workami i statystykami), sieć, ostatnie zdarzenia, problemy.
`POST /admin/cmd` z `{ cmd, … }`: `start`, `skip`, `pause`, `resume`, `lobby`, `reset`, `add_bot {role}`, `remove_bots`,
`give {pid, item}`, `teleport {pid, x, y}`, `heat {value}`, `sack {pid, delta}`, `speed {value}`, `kick_disconnected`.
