# Decyzje zapisujemy w docs/decisions/{tech,design}/

Data: 2026-12-05
Status: przyjęta
Autor: lider
Dotyczy: docs/decisions/, AGENTS.md

## Kontekst

Kod piszą równolegle ludzie i agenci AI. Agent startuje bez pamięci poprzednich rozmów
i widzi tylko kod, więc nietypowe rozwiązanie łatwo uzna za błąd i je „poprawi”.
Dotyczy to zarówno kodu, jak i designu gry (balans, zakres, „feel”).

## Decyzja

Każda decyzja ma osobny plik markdown nazwany `RRRR-MM-DD-opis.md`, według `_template.md`:

- `docs/decisions/tech/` – decyzje techniczne; agent może je zapisywać sam,
- `docs/decisions/design/` – decyzje o grze; podejmuje je człowiek, agent może je tylko zapisać.

Każdy (także agent pracujący w swoim module) może dodać nowy plik.

## Dlaczego

- Nazwa z datą zamiast numeru (`0007-...`) i brak wspólnego indeksu: kilka osób dodaje
  decyzje równolegle, numeracja i spis treści dawałyby konflikty przy merge'u.
- Jeden wspólny folder zamiast decyzji w folderach modułów: agent szuka w jednym miejscu,
  a wiele decyzji dotyczy kilku modułów naraz.
- Podział tech/design: inne osoby decydują (design – człowiek), inne osoby czytają
  (design przyda się też osobom nietechnicznym w zespole). Dwa podfoldery zamiast więcej:
  zakres w hackathonie to w praktyce decyzja designowa, a więcej kategorii = więcej wahania,
  gdzie coś wrzucić.

## Konsekwencje

- `AGENTS.md` pozwala agentom dodawać nowe pliki w `docs/decisions/` poza swoim modułem.
- Istniejących decyzji się nie przepisuje – zastępuje się je nowymi.
