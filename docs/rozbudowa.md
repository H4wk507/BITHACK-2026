# Jak dodać własną mechanikę

Gra składa się z **stacji** (co robi AKCJA przy budynku) i **faz** (etapy dnia). Wszystko inne (sieć, telefon, logi) działa samo.

## Nowa stacja (np. Sortownia listów)

1. Skopiuj `server/game/stations/_template.js` jako `sortownia.js`, ustaw `type: 'sortownia'`.
2. Napisz `label` (podpis przycisku AKCJA na telefonie) i `action` (co się dzieje). Liczby dopisz do `balance.js`.
3. Dopisz import w `server/game/stations/index.js`.
4. Postaw budynek w `content/map.json`: `{ "id": "sortownia", "type": "sortownia", "x": 9, "y": 10, "w": 2, "h": 2 }`.
5. Grafika: `public/assets/objects/sortownia.png` + wpis w `manifest.json` (na start może być kopia innej).
6. Test w `test/game.test.js` (wzór: test kopalni). `npm run check`.

W `action` masz do dyspozycji:

| Co | Jak |
|---|---|
| gracz | `p.carry`, `p.sack`, `p.x`, `p.y`, `p.slot`, `p.stats` |
| wspólne zasoby | `g.eco` (`heat`, `stored`, `produced`…) |
| liczby | `g.balance.mojaLiczba` |
| statystyka gracza | `g.stat(p, 'sortowane')` (trafia do podsumowania partii) |
| zdarzenie | `g.emit('sorted', { pid: p.id })` (trafia do dziennika meczu, wibracja: dopisz w `hub.js`) |
| odmowa | `g.emit('blocked', { pid: p.id, reason: '…' })` (telefon drga) |

## Nowa faza (np. Zdarzenie dnia)

1. Skopiuj `server/game/phases/_template.js`, ustaw `id`, `title`, `durationMs`, `next`.
2. Dopisz w `server/game/phases/index.js`, a w fazie przed nią zmień `next`, żeby prowadziła do nowej.
3. Telefon: `phone()` zwraca `{ kind: 'card' | 'choice' | 'dpad', … }`. Wybór z telefonu trafia do `choose()`.
4. TV: `hostView()` zwraca dane, a w `public/js/host.js` w `renderCenter` dopisz, jak je pokazać.

## Losowe zdarzenia

Najprościej: faza `zdarzenie` przed `praca`, która losuje z listy (`g.rng.pick`) i ustawia flagę w `g.eco`,
np. `g.eco.zamiec = true`, a kotłownia w `tick` mnoży spadek ciepła, gdy flaga jest ustawiona. Seed partii daje powtarzalność.
