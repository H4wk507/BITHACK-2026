# Rozbij skałę: czytelniej i mniej tapnięć na poziomie 3

Data: 2026-12-05
Status: zastąpiona przez 2026-12-06-skala-male-ekrany.md (liczba uderzeń)
Autor: @jaqbp
Dotyczy: `src/client/phone/minigames/skala.ts`, `docs/PROJEKT.md` §6, zmienia część o skale w `2026-12-05-minigierki-z-decyzja.md`

## Kontekst

Playtest na prawdziwych telefonach: „Minigierki fajne, ale poprawić UI i wygląd ogólnie; popraw czytelność;
niech nie będą aż takie trudne na koniec”. Skała (zapasowa) wymagała 8/10/12 tapnięć, a licznik był mały i szary.

## Decyzja

Decyzja człowieka (właściciela zadania) po playteście:

- Liczba uderzeń na poziomach 1/2/3: **8 / 9 / 10** (było 8/10/12).
- Duży licznik uderzeń i pasek postępu, jedna linia instrukcji („Tapnij skałę, aż pęknie”).
- Pikselowa skała (kształt losowany z `ctx.rng`), rysy rosną z każdym uderzeniem, okruchy i wstrząs przy tapnięciu,
  na końcu skała rozpada się na dwie połówki.

## Dlaczego

Na końcu gry minigierka ma zostać w 3–5 s; 12 tapnięć z przerwą na patrzenie w TV wychodziło dłużej.

## Konsekwencje

- `docs/PROJEKT.md` §6 (8 / 10 / 12) jest nieaktualny dla skały – do poprawienia przez właściciela dokumentu.
