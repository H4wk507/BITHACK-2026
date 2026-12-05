# docs/decisions/ – zapis decyzji

Tu zapisujemy, **dlaczego** coś działa tak, a nie inaczej. Kod pokazuje *co*, ten folder – *czemu*.
Czytaj go, zanim coś zmienisz albo „naprawisz” – często dziwne rozwiązanie ma swój powód.

## Podfoldery

- `tech/` – decyzje techniczne: architektura, struktura repo, ustawienia serwera, narzędzia,
  obejścia błędów przeglądarki, kontrakty między modułami (np. „sygnały zamiast referencji”).
- `design/` – decyzje o grze: gameplay, balans, sterowanie i „feel”, zakres (co robimy, a czego
  świadomie nie), wymagania hackathonu/jury (np. „3 życia zamiast paska HP”, „bez multiplayera”).

Decyzję w `design/` podejmuje człowiek. Agent może ją zapisać, ale tylko jako zapis decyzji
człowieka – nie wymyśla jej sam. Decyzję w `tech/` agent może zapisać sam.
Nie wiesz, gdzie coś wrzucić? Pytanie „czy gracz by to zauważył?” – tak → `design/`, nie → `tech/`.

## Zasady

- Jeden plik = jedna decyzja. Nazwa: `RRRR-MM-DD-krotki-opis.md`
  (np. `tech/2026-12-05-modular-structure.md`).
  Bez numerów i bez wspólnego spisu treści – przy pracy równoległej powodowałyby konflikty.
- Nowy plik tworzysz z `_template.md` (wspólny dla obu podfolderów).
- Decyzji nie przepisujemy. Gdy się zmienia: dodaj nowy plik, a w starym zmień tylko
  linię `Status` na `zastąpiona przez <plik>`.
- Pole `Dotyczy` ułatwia wyszukiwanie: `grep -ril "<moduł albo temat>" docs/decisions`.

## Kiedy pisać

Gdy decyzji nie widać z samego kodu, a ktoś (człowiek albo agent) mógłby ją później cofnąć
w dobrej wierze, np.: wybór podejścia z kilku możliwych, obejście błędu przeglądarki, kontrakt
między modułami, wartość dobrana przez granie, świadome „nie robimy X”.
Drobiazgów implementacyjnych nie zapisuj.
