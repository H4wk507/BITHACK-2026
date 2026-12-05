---
name: graphify
description: "Używaj do pytań o kod, architekturę i zależności w projekcie BITHACK-2026. Buduje graf wiedzy z plików projektu."
---

# /graphify

Buduje graf zależności projektu (Dependency Graph) z plików w `src/`. Tworzy wizualizację relacji między rdzeniem (`game.ts`), stacjami, fazami a klientem.

## Jak używać

```bash
/graphify             # pełna analiza obecnego katalogu
/graphify query "<pytanie>" # analiza istniejącego grafu
```

## Zasady działania w BITHACK-2026

1. **Rdzeń (`g`)**: `src/server/game/game.ts` jest węzłem centralnym.
2. **Obszary**:
   - `rdzen`: `src/server/game/game.ts`, `types.ts`, `util.ts`
   - `stacja-<typ>`: `src/server/game/stations/<typ>.ts`
   - `faza-<id>`: `src/server/game/phases/<id>.ts`
   - `minigierka-<id>`: `src/client/phone/minigames/<id>.ts`
3. **Weryfikacja**:
   - Nie importuj stacji nawzajem.
   - Komunikacja tylko przez `g.emit` (zdarzenia) lub `vars.ts` (stan).
   - Każde wejście z zewnątrz: Zod (`src/shared/protocol.ts`).

## Szybka ścieżka (Fast path)
Jeśli `graphify-out/graph.json` istnieje, użyj `/graphify query` zamiast budować graf od nowa.

## Diagramy
Przy odpowiedziach na pytania o architekturę generuj diagramy **Mermaid**:
```mermaid
graph TD
    Game[rdzeń] --> Station[stacja-x]
    Station --> Events[events.ts]
    Station --> Vars[vars.ts]
```

