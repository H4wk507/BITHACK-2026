# Jak dodać mechanikę (TypeScript)

Gra = **stacje** (co robi AKCJA przy budynku), **fazy** (etapy dnia) i **minigierki** (telefon). Sieć, ekrany, logi i testy działają same.
API rdzenia: [`TECH.md`](TECH.md) §3–4. Po każdej zmianie: `tools/verify.sh`.

## Nowa stacja (np. `kotlownia`)

1. `src/server/game/ids.ts`: dopisz `'kotlownia'` do `STATION_TYPES`.
2. Skopiuj `src/server/game/stations/_template.ts` jako `kotlownia.ts`, zmień eksport na `export const kotlownia = { type: 'kotlownia', … } satisfies StationDef`.
3. `stations/index.ts`: import + wpis w `STATIONS` (kompilator przypomni, jeśli zapomnisz).
4. Stan w `vars.ts` (np. `GameVars.heat` + wartość domyślna), liczby w `balance.ts`, zdarzenia w `events.ts`.
5. Postaw obiekt na mapie (`content/map.json`): `{ "id": "kotlownia", "type": "kotlownia", "x": 6, "y": 0, "w": 2, "h": 2 }`.
6. Grafika: `public/assets/objects/kotlownia.png` + wpis w `manifest.json` (`"label": "KOTŁOWNIA"` = podpis na mapie).
7. Test w `test/<obszar>.test.ts` (np. `test/stacja-kopalnia.test.ts`) – pomocnik `scenario()` z `test/helpers.ts`:
   `const s = scenario(2); s.at(0, 'kopalnia'); s.act(0); s.finishMinigame(0); assert.equal(s.p(0).carry, 'coal');`
   Kontrakty (`test/kontrakty.test.ts`) i niezmienniki (`test/niezmienniki.test.ts`) obejmą stację same – nie zastępują tego testu.

```ts
export const kotlownia = {
  type: 'kotlownia',
  label: (_g, p) => (p.carry === 'coal' ? 'DORZUĆ WĘGIEL' : null),
  action(g, p) {
    if (p.carry !== 'coal') return g.emit('blocked', { pid: p.id, reason: 'brak węgla' });
    p.carry = null;
    g.vars.heat = Math.min(g.balance.heatMax, g.vars.heat + g.balance.heatPerCoal);
    g.emit('coal_delivered', { pid: p.id, heat: g.vars.heat });
  },
  tick(g, _obj, dtMs) { g.vars.heat = Math.max(0, g.vars.heat - (g.balance.heatDecayPerSec * dtMs) / 1000); },
  overlay: (g) => ({ bar: { value: g.vars.heat, max: g.balance.heatMax, color: '#ffb347' } }),
} satisfies StationDef;
```

## Stacja z minigierką

W `action` wołasz `g.startMinigame(p, obj, '<id minigierki>', poziom)`. Telefon pokazuje minigierkę, serwer weryfikuje wynik
(czas, odległość, faza) i woła `minigameDone(g, p, obj)` w Twojej stacji. Wzór: `stations/kopalnia.ts`.

## Nowa minigierka (telefon)

1. Skopiuj `src/client/phone/minigames/_template.ts` jako `<id>.ts` (`id`, `title`, `mount(root, ctx)`).
2. Dopisz w `minigames/index.ts`.
3. Testuj na telefonie: `npm run dev` (przebudowa przy zmianie), w `/admin` dodaj bota i wystartuj, podejdź do stacji, która ją uruchamia.
   Automatycznie: `npm run e2e` – `e2e/minigierki.spec.ts` sprawdza każdą minigierkę z rejestru (błędy, chaos tapnięć, rozmiar
   przycisków, sprzątanie timerów); zrzut: `test-results/zrzuty/minigierka-<id>-poziom1.png`.

Zasady: 3–5 s, jeden gest, duże elementy (≥ 64 px, tekst ≥ 14 px, mieści się od 320×568 w pionie i w poziomie), Pointer Events,
losowość tylko z `ctx.rng()`, sprzątanie timerów w funkcji zwrotnej. Wygląd pikselowy: tokeny z `public/assets/ui/pixel.css`
(z wartościami zapasowymi), bez emoji – ikona to `<i class="px-ico px-ico--<id>">` (wzór: `minigames/szyb.ts`).

## Nowa faza (np. `wieczor`)

1. `ids.ts`: dopisz do `PHASE_IDS`. 2. Skopiuj `phases/_template.ts`. 3. Wpis w `phases/index.ts`. 4. Ustaw `next` fazy poprzedniej.
- Telefon: `phone(g, p)` zwraca `{ kind: 'dpad' | 'choice' | 'card', … }`; widzowie: `ludPhone`; wybory trafiają do `choose(g, p, id)`.
- TV: `hud(g)` (paski z kreskami) i `panel(g)` (tytuł, linie, wiersze tabeli) – bez zmian w kodzie ekranu gry.

## Losowe zdarzenia i pogoda

Moduł w `src/server/game/` (np. `weather.ts`) z funkcjami wołanymi z fazy (`enter`/`tick`). Losuj przez `g.rng` (seed partii = powtarzalność),
efekty zapisuj w `g.vars`, komunikat przez `g.toast(…)`, zdarzenie przez `g.emit(…)`.
Wzory: `weather.ts` (pogoda, wołana z `dzien.enter`) i `hazards.ts` (utrudnienia na szynie zdarzeń, `installHazards(g)`).

## Teksty z ikonami

Emoji są zakazane (`test/bez-emoji.test.ts`). W tekstach z serwera ikona to token: `` `${icon('kilof')} KOP` `` (`src/shared/icons.ts`),
klient rysuje ją jako pikselowy obrazek. Nowa ikona: id w `ICON_IDS` (obszar `rdzen`) + `public/assets/icons/<id>.png` 16×16.
