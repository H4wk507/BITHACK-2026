# Słownictwo dla graczy: widzowie zamiast „Lud”

Data: 2026-12-07
Status: przyjęta
Autor: @jaqbp
Dotyczy: `content/teksty/*.json`, `public/host.html`, `public/join.html`, dokumentacja (`GAME.md`, `README.md`, `docs/`)

## Kontekst

Osoby z telefonem bez postaci na mapie (wybierają pogodę na jutro) nazywały się w grze „Lud”.

## Decyzja

Decyzja człowieka (2026-12-07): „Lud” → **widzowie**, z odmianą:

- grupa: „WIDZOWIE” (nagłówek w pasku bocznym TV), „widzowie wybierają pogodę na jutro”, „dołącza do widzów”,
  „brak widzów”, „głosy widzów”,
- jedna osoba: „DOŁĄCZ JAKO WIDZ”, „Dołącz jako widz”, „Jesteś widzem”, nagłówek telefonu „Widz”, „zostaje widzem”.

## Dlaczego

Słowo zrozumiałe bez tłumaczenia.

## Konsekwencje

Jak przy „plan → norma”: w kodzie zostają dawne nazwy (`role: 'lud'`, `ludPhone`, `HostState.lud`, `#lud`, `#goLud`,
klucze tekstów `lud`, `infoLud`), a także komentarze w kodzie. Zmieniają się tylko teksty dla graczy i opisy
w aktualnej dokumentacji. Archiwum (`docs/archiwum/`) i dawne decyzje zostają bez zmian.
