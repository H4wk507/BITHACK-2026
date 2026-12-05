# Podział na moduły z twardymi granicami

Data: 2026-12-05
Status: zastąpiona przez tech/2026-12-05-struktura-obszarow.md
Autor: lider
Dotyczy: core/, shared/, modules/, main/, tools/

## Kontekst

Hackathon: kilka osób, każda z agentem AI, wszyscy dodają kod jednocześnie. Główne ryzyka
to konflikty przy merge'u i to, że agent przy okazji zmienia cudzy kod.

## Decyzja

- Każda funkcja gry to moduł w `modules/<nazwa>/` z jednym właścicielem.
- Moduły nie odwołują się do siebie (`res://modules/<inny>/`). Komunikują się wyłącznie przez
  `EventBus` (sygnały), stałe z `Groups` (nazwy grup) i `shared/`.
- `core/`, `shared/` i `main/` należą do lidera. Nowy sygnał czy grupę lider dodaje po ogłoszeniu.
- Każdy moduł ma scenę testową działającą bez reszty gry.
- Moduł powstaje tylko przez `tools/new_module.sh`, granice pilnuje `tools/check_module_boundaries.sh`.

## Dlaczego

- Osobne foldery = praktycznie zero konfliktów; wspólne pliki (`core/`) zmieniają się rzadko
  i przez jedną osobę.
- Sygnały zamiast bezpośrednich referencji: moduł da się uruchomić i przetestować sam,
  a brak innego modułu nie wywraca gry.
- Na start `EventBus` i `Groups` są puste – nie wiemy jeszcze, jaka to gra, a sygnały „na zapas”
  trzeba by potem zmieniać we wszystkich modułach.

## Konsekwencje

- Więcej ceremonii przy rzeczach wspólnych (propozycja sygnału → decyzja lidera).
- `class_name` tylko w `core/` i `shared/` (nazwy klas są globalne – kolizje między modułami).
- Coś używanego przez ≥2 moduły przenosi się do `shared/` osobnym PR-em.
