extends Node
## Globalna szyna zdarzeń między modułami (autoload "EventBus").
## Zasady:
## - Zdarzenia w czasie przeszłym: `something_happened(...)`.
## - Prośby do innego modułu: `something_requested(...)`.
## - Każdy sygnał typowany i z komentarzem: kto emituje, kto słucha.
## - Nowe sygnały dodaje tylko lider, po ogłoszeniu zespołowi.

# (na razie brak sygnałów)
