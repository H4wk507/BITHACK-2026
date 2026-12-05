#!/usr/bin/env bash
# Weryfikacja przed każdym commitem: typy (serwer i klient), testy logiki, smoke test całej gry przez sieć.
# Działa też w Git Bash na Windowsie. Wymaga: Node.js >= 20.6 i `npm install`.
set -euo pipefail
cd "$(dirname "$0")/.."

[ -d node_modules ] || { echo "Brak node_modules – uruchamiam npm install"; npm install --no-audit --no-fund; }

echo "== Typy (npm run typecheck)"
npm run typecheck --silent
echo "== Testy logiki (npm test)"
npm test --silent
echo "== Smoke test (npm run smoke)"
npm run smoke --silent
echo "OK: weryfikacja przeszła. Pamiętaj: zielona weryfikacja to nie dobra gra – zagraj i sprawdź."
