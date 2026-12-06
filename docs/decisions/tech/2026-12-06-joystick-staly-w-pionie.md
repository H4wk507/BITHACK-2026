# Joystick telefonu: w pionie podstawa stoi w miejscu, w poziomie zostaje „pływająca”

Data: 2026-12-06
Status: przyjęta
Autor: @jaqbp
Dotyczy: src/client/phone/screens/dpad.ts, e2e/telefon.spec.ts

Uzupełnia `2026-12-06-joystick-8-kierunkow.md` (sektory i czasy bez zmian) – zmienia tylko punkt „dotyk poza podstawą”
ze starszej `2026-12-05-joystick-telefonu.md`.

## Kontekst

Playtest (#183): w pionie podstawa joysticka przeskakiwała pod palec, co przeszkadzało. W pionie pole joysticka to
wysoka lewa kolumna nad podstawą – kciuk często ląduje nad podstawą, a podstawa skacząca w górę ekranu myli gracza
(nie wie, gdzie jest „środek”) i zasłania podpowiedź.

## Decyzja

- **Pion** (`innerWidth <= innerHeight`): podstawa ZAWSZE w tym samym miejscu. Dotyk gdziekolwiek w polu joysticka
  (także poza podstawą) zaczyna przeciąganie od stałego środka: gałka od razu wychyla się w stronę palca
  (na brzeg zasięgu, gdy palec jest dalej), a ruch elfa idzie w ten kierunek. Dalej gałka idzie za palcem jak zwykle.
- **Poziom**: bez zmian – dotyk poza podstawą przenosi ją pod palec (w granicach pola), po puszczeniu wraca na miejsce.

## Dlaczego

- Ignorowanie dotyku poza podstawą odrzuciliśmy: kciuk, który chybi o kilka pikseli, nie robi nic, a gracz nie patrzy
  na telefon (patrzy na TV) – „martwy” dotyk jest gorszy niż przewidywalny ruch w stronę palca.
- Wychylenie od stałego środka jest przewidywalne: kierunek = gdzie jest palec względem widocznej podstawy, a podstawa
  nie skacze, więc kciuk szybko „uczy się” jej miejsca.
- W poziomie pole joysticka jest szerokie i niskie, kciuk spoczywa w różnych miejscach zależnie od chwytu, a na
  „pływający” joystick nie było skarg – zostawiamy, aby nie psuć tego, co działa.

## Konsekwencje

- Nie przywracajcie przenoszenia podstawy w pionie – e2e (`e2e/telefon.spec.ts`, krok 4b) sprawdza stałą pozycję
  podstawy przy dotyku w kilku miejscach i kierunek gałki od stałego środka; krok 6 sprawdza „pływanie” w poziomie.
- Ujednolicenie poziomu (też stała podstawa) = nowa decyzja po playteście.
