#!/usr/bin/env bash
# Wszystkie lokalne kontrole naraz. Użycie: tools/verify.sh
#
# Godot: domyślnie `godot` z PATH. Inną ścieżkę podaj przez zmienną GODOT, np.:
#   GODOT=/Applications/Godot.app/Contents/MacOS/Godot tools/verify.sh
#   GODOT=/c/Godot/Godot_v4.7.2-stable_win64_console.exe tools/verify.sh
set -uo pipefail

cd "$(dirname "$0")/.."

GODOT="${GODOT:-godot}"
LOG_DIR="build/verify"
ERROR_RE='SCRIPT ERROR|ERROR:|Parse Error'
mkdir -p "$LOG_DIR"

summary=()
failed=0

record() { # $1 = OK|FAIL|SKIP|WARN, $2 = nazwa kroku
  summary+=("$1  $2")
  if [ "$1" = "FAIL" ]; then
    failed=1
  fi
}

# Godot nie zwraca niezerowego kodu przy błędach skryptów – sprawdzamy też log.
run_godot() { # $1 = nazwa kroku, $2 = plik logu, reszta = argumenty Godota
  local label="$1" log="$2" code=0
  shift 2
  "$GODOT" --headless --path . "$@" > "$log" 2>&1 || code=$?
  if [ "$code" -ne 0 ] || grep -Eq "$ERROR_RE" "$log"; then
    echo "FAIL: $label (kod $code, log: $log)"
    grep -E -A2 "$ERROR_RE" "$log" | head -n 30
    record FAIL "$label"
  else
    record OK "$label"
  fi
}

echo "== Granice modułów"
if tools/check_module_boundaries.sh; then
  record OK "granice modułów"
else
  record FAIL "granice modułów"
fi

echo "== Skille (.agents/skills -> .claude/skills)"
if [ -L .agents/skills ] && [ -f .agents/skills/README.md ]; then
  record OK "symlink .agents/skills"
else
  echo "UWAGA: .agents/skills nie jest działającym symlinkiem – Codex i Gemini CLI nie zobaczą skilli."
  echo "Windows: włącz Tryb dewelopera, git config --global core.symlinks true, sklonuj repo ponownie."
  record WARN "symlink .agents/skills (Codex, Gemini CLI)"
fi

echo "== gdtoolkit"
if command -v gdformat > /dev/null 2>&1 && command -v gdlint > /dev/null 2>&1; then
  if gdformat --check .; then
    record OK "gdformat"
  else
    echo "Popraw formatowanie: gdformat core shared modules main"
    record FAIL "gdformat"
  fi
  if gdlint core shared modules main; then
    record OK "gdlint"
  else
    record FAIL "gdlint"
  fi
else
  echo "POMINIĘTO: brak gdtoolkit. Zainstaluj: pip install \"gdtoolkit==4.*\""
  record SKIP "gdformat / gdlint (brak gdtoolkit)"
fi

echo "== Godot"
if command -v "$GODOT" > /dev/null 2>&1; then
  run_godot "import" "$LOG_DIR/import.log" --import
  run_godot "main scene" "$LOG_DIR/main.log" --quit-after 120
  for scene in modules/*/test/*_test.tscn; do
    [ -e "$scene" ] || continue
    log="$LOG_DIR/$(printf '%s' "$scene" | tr '/' '_').log"
    run_godot "$scene" "$log" --quit-after 120 "res://$scene"
  done
else
  echo "POMINIĘTO: nie znaleziono '$GODOT'. Dodaj Godota do PATH albo ustaw GODOT=/ścieżka/do/godota."
  record SKIP "Godot (brak '$GODOT')"
fi

echo
echo "== Podsumowanie"
for line in "${summary[@]}"; do
  echo "  $line"
done
if [ "$failed" -ne 0 ]; then
  echo "FAIL"
  exit 1
fi
echo "OK"
