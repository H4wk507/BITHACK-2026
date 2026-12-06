# Odłamki skały przy kopaniu: liczone z czasu, bez przy reduced motion

Data: 2026-12-06
Status: przyjęta
Autor: @jaqbp (prośba właściciela gry)
Dotyczy: `src/client/host/render.ts` (`drawChips`, `drawBusyBadge`), `e2e/ekran.spec.ts` (test odłamków)

## Kontekst

Właściciel chciał, żeby przy kopaniu sypały się okruchy skały. Kilof nad głową kopiącego elfa ma dwie pozy: uniesiony i uderzenie. Pozy zmieniają się co 0,4 s (`docs/decisions/design/2026-12-06-kilof-nad-kopiacym-elfem.md`).

## Decyzja

- Przy każdej pozie „uderzenie” odpryskuje 3–6 pikselowych okruchów w kolorach skały i kryształu z kopalni. Mają po 1–2 piksele w skali planszy, lecą łukiem z grawitacją i znikają po 0,25–0,35 s, czyli przed kolejną pozą „uniesiony”.
- Okruchy pojawiają się przy grocie kilofa nad głową elfa. Gdy elf stoi przy kopalni (na polu sąsiadującym z jej podstawą 2×2), pojawiają się też przy wejściu do sztolni, bo tam „naprawdę” kopie.
- Okruchy nie mają stanu ani puli. Położenie każdego jest funkcją czasu od początku uderzenia i ziarna, czyli numeru uderzenia i pozycji elfa. Ta sama klatka daje zawsze ten sam obraz i nic nie jest alokowane w pętli rysowania.
- Przy `prefers-reduced-motion` okruchów nie ma. Kilof dalej przełącza pozy, bo to sygnał w grze. Okruchy są tylko ozdobą tego sygnału, tak jak cząstki pogody (`docs/decisions/tech/2026-12-05-efekty-pogody-na-tv.md`).

## Dlaczego

Funkcja czasu zamiast puli cząstek jest prostsza i deterministyczna. Nie ma czego sprzątać, gdy elf kończy minigierkę albo znika z planszy, a test e2e może sprawdzać konkretne klatki.

## Konsekwencje

- Nie dodawaj okruchów przy reduced motion bez pytania. Test „kopiący elf” sprawdza, że przy reduced motion zmienia się tylko prostokąt plakietki.
- `window.__normaChips` (liczba okruchów i ich ramka z ostatniej klatki) jest tylko dla testów e2e.
