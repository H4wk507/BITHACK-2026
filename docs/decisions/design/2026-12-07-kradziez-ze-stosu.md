# Kradzież ze stosu: AKCJA ×3 z pustymi rękami

Data: 2026-12-07
Status: przyjęta
Autor: @jaqbp
Dotyczy: `src/server/game/stations/stos.ts`, `balance.ts` (`stealTaps`, `stealTapWindowMs`), `vars.ts` (`stealTaps`, `stealTapAt`),
`events.ts` (`gift_stolen`), `content/teksty/stacje.json` (`przyciskUkradnij`)

## Kontekst

Kradzież była tylko „po drodze”: prezent z pakowalni zamiast na stos szedł do własnego domku. Ze stosu nie dało się
nic zabrać, więc nadwyżka ponad normę nie kusiła.

## Decyzja

Decyzja człowieka (2026-12-07): „dodaj opcję kradnięcia ze stosu (ukraść można po potrójnym kliknięciu przy stosie Mikołaja)”.

- W dzień elf z pustymi rękami przy stosie, na którym jest co najmniej 1 prezent, naciska AKCJĘ 3 razy.
  Każde kolejne naciśnięcie musi przyjść najwyżej 1,5 s po poprzednim, inaczej liczenie zaczyna się od nowa.
- Na telefonie przycisk pokazuje postęp: „UKRADNIJ 0/3”, „1/3”, „2/3”. Trzecie naciśnięcie zdejmuje prezent:
  stos −1, prezent w rękach elfa. Dalej jak z każdym prezentem: do swojego domku (punkty) albo z powrotem na stos.
- TV nie pokazuje kradzieży: bez komunikatu, bez dźwięku, bez znacznika (zasada „kradzież widać tylko wzrokiem”).
  Widać tylko elfa odchodzącego od stosu z prezentem i mniejszy stos.
- Zdarzenie `gift_stolen` trafia do dziennika meczu; boty nie kradną ze stosu.

## Dlaczego

Trzy szybkie naciśnięcia to chwila stania przy stosie: inni mają szansę to zauważyć, a przypadkowe kliknięcie nie kradnie.

## Konsekwencje

- Pusty stos albo coś w rękach = AKCJA przy stosie nic nie robi (telefon wibruje).
- Kreska „ponad normę” ogłaszana jest raz na dzień (`vars.dayUpperReached`): kradzież i ponowne dołożenie nie odpala fanfary drugi raz.
