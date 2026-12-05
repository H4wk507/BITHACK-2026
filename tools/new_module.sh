#!/usr/bin/env bash
# Tworzy nowy moduł z wzorca modules/_template/.
# Użycie: tools/new_module.sh <nazwa>     (np. tools/new_module.sh enemy_ai)
set -euo pipefail

cd "$(dirname "$0")/.."

if [ $# -ne 1 ]; then
  echo "Użycie: tools/new_module.sh <nazwa>" >&2
  exit 1
fi

name="$1"
name_re='^[a-z][a-z0-9_]*$'
if ! [[ "$name" =~ $name_re ]]; then
  echo "BŁĄD: nazwa '$name' musi pasować do $name_re (np. inventory, enemy_ai)." >&2
  exit 1
fi

src="modules/_template"
dest="modules/$name"
if [ -e "$dest" ]; then
  echo "BŁĄD: moduł '$dest' już istnieje." >&2
  exit 1
fi

# enemy_ai -> EnemyAi (nazwa root node'a)
pascal=$(printf '%s' "$name" | awk -F_ '{ for (i = 1; i <= NF; i++) printf "%s", toupper(substr($i, 1, 1)) substr($i, 2) }')

# 1. Kopia wzorca bez plików *.uid i *.import (Godot wygeneruje nowe).
cp -R "$src" "$dest"
find "$dest" -type f \( -name '*.uid' -o -name '*.import' \) -exec rm -f {} +

# 2. Zmiana nazw plików: _template* -> <nazwa>*
find "$dest" -type f -name '_template*' | while IFS= read -r f; do
  base=$(basename "$f")
  mv "$f" "$(dirname "$f")/${name}${base#_template}"
done

# 3. Podmiana ścieżek i nazw w treści (sed bez -i, żeby działało w BSD i GNU sed).
replace_in_file() { # $1 = plik, reszta = argumenty sed
  local f="$1"
  shift
  sed "$@" "$f" > "$f.tmp"
  mv "$f.tmp" "$f"
}

find "$dest" -type f \( -name '*.gd' -o -name '*.tscn' -o -name 'README.md' \) | while IFS= read -r f; do
  replace_in_file "$f" \
    -e "s#res://modules/_template/#res://modules/$name/#g" \
    -e "s#_template#$name#g" \
    -e "s#<nazwa>#$name#g"
done

# 4. Sceny: usuń uid="uid://..." (inaczej zduplikowane UID-y) i zmień nazwę root node'a.
find "$dest" -type f -name '*.tscn' | while IFS= read -r f; do
  replace_in_file "$f" \
    -e '/^\[gd_scene/s/ uid="uid:\/\/[^"]*"//' \
    -e '/^\[ext_resource/s/ uid="uid:\/\/[^"]*"//' \
    -e "s/name=\"Template/name=\"$pascal/" \
    -e "s/parent=\"Template/parent=\"$pascal/"
done

echo "Utworzono $dest (root node: $pascal)."
echo "Godot nada nowe UID-y przy otwarciu projektu lub przy tools/verify.sh – zacommituj powstałe pliki *.uid."
echo "Uzupełnij modules/$name/README.md i zgłoś właściciela"
