#!/usr/bin/env bash
# Weryfikacja przed każdym commitem: składnia, testy logiki, smoke test całej gry przez sieć.
# Działa też w Git Bash na Windowsie. Wymaga: Node.js >= 20 i `npm install`.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -d node_modules ]; then
  echo "Brak node_modules – uruchamiam npm install"
  npm install --no-audit --no-fund
fi

echo "== Składnia JS"
status=0
while IFS= read -r f; do
  node --check "$f" || { echo "BŁĄD składni: $f"; status=1; }
done < <(find server public/js test tools -name '*.js' -not -path '*/node_modules/*')
[ "$status" -eq 0 ] || exit 1

echo "== Testy logiki (npm test)"
npm test --silent

echo "== Smoke test (npm run smoke)"
npm run smoke --silent

echo "OK: weryfikacja przeszła. Pamiętaj: zielona weryfikacja to nie dobra gra – zagraj i sprawdź."
