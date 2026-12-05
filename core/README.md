# core/ – kontrakty między modułami

Właściciel: lider. **Dla agentów i modułów: tylko do odczytu.**

- `event_bus.gd` – autoload `EventBus`: jedyne globalne sygnały między modułami.
  Zdarzenia w czasie przeszłym (`something_happened`), prośby jako `something_requested`.
  Każdy sygnał typowany i z komentarzem: kto emituje, kto słucha.
- `groups.gd` – `class_name Groups`: stałe z nazwami grup węzłów używanych przez ≥2 moduły,
  każda z komentarzem opisującym kontrakt (jaki typ węzła jest w grupie).

Potrzebujesz nowego sygnału albo grupy? Nie dopisuj go sam. Opisz propozycję
(nazwa, parametry z typami, kto emituje, kto słucha) i poczekaj na decyzję lidera.
Lider dodaje ją po ogłoszeniu zespołowi. Szczegóły: `AGENTS.md`.
