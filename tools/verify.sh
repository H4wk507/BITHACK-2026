#!/usr/bin/env bash
# Weryfikacja przed każdym commitem. Uruchamia WSZYSTKIE kroki (nie zatrzymuje się na pierwszym błędzie)
# i na końcu podsumowuje, co padło – żeby człowiek i agent od razu widzieli cały obraz.
#   tools/verify.sh           reguły, typy, testy logiki, smoke test przez sieć, e2e w przeglądarce
#   tools/verify.sh --quick   reguły, typy, testy logiki (kilka sekund: do częstego sprawdzania w trakcie pracy)
# Działa też w Git Bash na Windowsie. Wymaga: Node.js >= 20.6, `npm install`, do e2e: `npx playwright install chromium firefox webkit`.
set -uo pipefail
cd "$(dirname "$0")/.."

QUICK=0
[ "${1:-}" = "--quick" ] && QUICK=1

[ -d node_modules ] || { echo "Brak node_modules – uruchamiam npm install"; npm install --no-audit --no-fund || exit 1; }

mkdir -p logs
RESULTS=()
FAILED=0
step() { # step <nazwa> <polecenie...>
  local name="$1"; shift
  local log="logs/verify-${name}.log"
  local t0=$SECONDS
  echo "== ${name}: $*"
  if "$@" 2>&1 | tee "$log"; then
    RESULTS+=("  OK    ${name} ($((SECONDS - t0)) s)")
  else
    RESULTS+=("  BŁĄD  ${name} ($((SECONDS - t0)) s) – pełne wyjście: ${log}")
    FAILED=1
  fi
}

step reguly npm run rules --silent
step typy npm run typecheck --silent
step testy npm test --silent
if [ "$QUICK" = 0 ]; then
  step smoke npm run smoke --silent
  step e2e npm run e2e --silent
fi

echo
echo "== Podsumowanie"
printf '%s\n' "${RESULTS[@]}"
if [ "$FAILED" = 1 ]; then
  echo "WERYFIKACJA NIE PRZESZŁA. Napraw przyczynę – nie wyłączaj testów i nie obchodź reguł."
  echo "Zrzuty ekranów z e2e: test-results/zrzuty/ · raport: npx playwright show-report · smoke: logs/smoke-report.json"
  exit 1
fi
[ "$QUICK" = 1 ] && echo "OK (szybka). Przed commitem: tools/verify.sh bez --quick." && exit 0
echo "OK: weryfikacja przeszła. Obejrzyj zrzuty w test-results/zrzuty/ i pamiętaj: zielona weryfikacja to nie dobra gra – zagraj."
