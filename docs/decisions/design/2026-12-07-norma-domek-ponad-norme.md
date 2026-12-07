# Słownictwo dla graczy: norma, ponad normę, domek

Data: 2026-12-07
Status: przyjęta
Autor: @jaqbp
Dotyczy: `content/teksty/*.json`, HUD na TV (`fazy.dzien.hud`), `src/client/host/sound.ts`, dokumentacja (`GAME.md`, `docs/`)

## Kontekst

Teksty mówiły „PLAN”, „górna kreska” i „dacza”. Gra nazywa się NORMA, a słowa były mieszane i mniej czytelne dla graczy.

## Decyzja

Decyzja człowieka (2026-12-07):

- „plan” (minimalny cel dnia) → **norma** („NORMA NIEWYKONANA”, „poniżej NORMY”, kreska NORMA),
- „górna kreska” → **ponad normę**: kreska na pasku nazywa się „PONAD NORMĘ”, nagroda (ulepszenie albo Premia Mikołaja)
  jest w nazwie miernika („CEL DNIA · ponad normę: lepszy piec”),
- „dacza” → **domek** („DO DOMKU”, „swojego domku”),
- gdy stos dojdzie do kreski „ponad normę”, ekran gry gra fanfarę. Sygnał daje serwer (`marks[].reached`, raz na dzień),
  ekran nie liczy tego sam,
- HUD: jedna ramka po lewej, „DZIEŃ 1/4” w wierszu wartości (`hud.progress`), pod spodem „czas: 1:55”.

## Dlaczego

Jedno słowo na jedną rzecz, w klimacie gry. Sygnał z serwera zamiast wyliczania na TV: ekran nie zna zasad (AGENTS.md).

## Konsekwencje

W kodzie zostają dawne nazwy (`dacza`, `dayPlan`, `dayUpper`, klucze tekstów); zmieniają się tylko teksty dla graczy i opisy w dokumentacji.
