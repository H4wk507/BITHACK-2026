# Kilof nad kopiącym elfem: sam sprite, dwie pozy, bez latania

Data: 2026-12-06
Status: przyjęta
Autor: @jaqbp (prośba właściciela gry)
Dotyczy: `src/client/host/render.ts` (`drawBusyBadge`, `badgeBox`), `e2e/ekran.spec.ts` (test kopiącego elfa)

## Kontekst

Nad elfem, który gra w minigierkę na telefonie, TV rysuje plakietkę z kilofem. Wcześniej był to bursztynowy kwadrat,
który pulsował i podskakiwał, a kilof machał po sinusoidzie co 0,45 s. Właściciel uznał to za zbyt ruchliwe („kilof lata”).

## Decyzja

- Bez tła: nad głową elfa rysujemy tylko sprite `icon.kilof` w całkowitej skali (16×16 ×2 albo więcej, ≥ 32 px).
- Animacja to dwie stałe pozy, uniesiony (≈ -17°) i uderzenie (≈ +7°), obrócone wokół chwytu trzonka. Pozy zmieniają się
  co 0,4 s, czyli spokojnie, 2,5 zmiany na sekundę.
- Nie ma podskoków, poświaty ani przesuwania. Kilof stoi w stałym miejscu względem elfa.
- Animacja działa też przy `prefers-reduced-motion`, bo to sygnał w grze
  (`docs/decisions/tech/2026-12-05-efekty-pogody-na-tv.md`).

## Dlaczego

Gracze mają z daleka widzieć, kto nie patrzy na TV, a plakietka nie może przyciągać wzroku bardziej niż sama gra.
Dwie pozy wystarczą, żeby było widać, że elf „kopie”. Kwadrat z tłem i płynny zamach rozpraszały.

## Konsekwencje

- Nie wracaj do tła za kilofem ani do płynnego machania bez pytania właściciela.
- Test e2e sprawdza, że w kolejnych klatkach plakietka ma dokładnie dwa wyglądy, a każda zmiana mieści się w prostokącie
  zarezerwowanym dla plakietki (`__normaLabels`).
