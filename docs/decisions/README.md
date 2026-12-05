# docs/decisions/ – zapis decyzji

Tu zapisujemy, **dlaczego** coś działa tak, a nie inaczej. Kod pokazuje *co*, ten folder – *czemu*.
Czytaj go, zanim coś zmienisz albo „naprawisz” – często dziwne rozwiązanie ma swój powód.

## Zasady

- Jeden plik = jedna decyzja. Nazwa: `RRRR-MM-DD-krotki-opis.md` (np. `2026-12-05-modular-structure.md`).
  Bez numerów i bez wspólnego spisu treści – przy pracy równoległej powodowałyby konflikty.
- Nowy plik tworzysz z `_template.md`.
- Decyzji nie przepisujemy. Gdy się zmienia: dodaj nowy plik, a w starym zmień tylko
  linię `Status` na `zastąpiona przez <plik>`.
- Pole `Dotyczy` ułatwia wyszukiwanie: `grep -ril "<moduł albo temat>" docs/decisions`.

## Kiedy pisać

Gdy decyzji nie widać z samego kodu, a ktoś (człowiek albo agent) mógłby ją później cofnąć
w dobrej wierze, np.: wybór podejścia z kilku możliwych, obejście błędu Godota, kontrakt
między modułami, świadome „nie robimy X”. Drobiazgów implementacyjnych nie zapisuj.
