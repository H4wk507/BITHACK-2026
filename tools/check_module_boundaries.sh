#!/usr/bin/env bash
# Błąd, gdy plik w modules/X/ odwołuje się do res://modules/Y/.
set -euo pipefail

cd "$(dirname "$0")/.."

fail=0
for m in modules/*/; do
  name=$(basename "$m")
  hits=$(grep -rn "res://modules/" "$m" --include='*.gd' --include='*.tscn' --include='*.tres' \
         | grep -v "res://modules/$name/" || true)
  if [ -n "$hits" ]; then
    echo "BŁĄD: moduł '$name' odwołuje się do innego modułu:"; echo "$hits"; fail=1
  fi
done
[ $fail -eq 0 ] && echo "OK: granice modułów zachowane"
exit $fail
