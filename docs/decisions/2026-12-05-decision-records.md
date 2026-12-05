# Decyzje zapisujemy w docs/decisions/

Data: 2026-12-05
Status: przyjęta
Autor: lider
Dotyczy: docs/decisions/, AGENTS.md

## Kontekst

Kod piszą równolegle ludzie i agenci AI. Agent startuje bez pamięci poprzednich rozmów
i widzi tylko kod, więc nietypowe rozwiązanie łatwo uzna za błąd i je „poprawi”.

## Decyzja

Każda decyzja ma osobny plik markdown w `docs/decisions/`, nazwany `RRRR-MM-DD-opis.md`,
według `_template.md`. Każdy (także agent pracujący w swoim module) może dodać nowy plik.

## Dlaczego

- Nazwa z datą zamiast numeru (`0007-...`) i brak wspólnego indeksu: kilka osób dodaje
  decyzje równolegle, numeracja i spis treści dawałyby konflikty przy merge'u.
- Jeden wspólny folder zamiast decyzji w folderach modułów: agent szuka w jednym miejscu,
  a wiele decyzji dotyczy kilku modułów naraz.

## Konsekwencje

- `AGENTS.md` pozwala agentom dodawać nowe pliki w `docs/decisions/` poza swoim modułem.
- Istniejących decyzji się nie przepisuje – zastępuje się je nowymi.
