#!/usr/bin/env bash
# Generate models/gen/<name>.forma from every models/xetal/<name>.xtl, then
# bake models/gen/<name>.anim.json from every models/anim/<name>.xtl (animation
# tracks for anim.html; they may read what the first programs wrote, as
# goblin_patrol reads castle_coast.walls.xtln).
# Each program imports xtl/Forma.xtl ("f:" u_se< "Forma", found on XETAL_PATH)
# and writes its script to the path given as its first argument:
#   written := script []N_PUT d_isclose f_irst []ARGS
#
#   scripts/xetal-to-forma.sh           regenerate models/gen/
#   scripts/xetal-to-forma.sh --check   regenerate into a temporary directory and
#                                       fail if models/gen/ differs (stale, missing
#                                       or orphaned files) or a name is taken by a
#                                       hand-written models/<name>.forma
set -euo pipefail
cd "$(dirname "$0")/.."
command -v xetal >/dev/null || { echo "xetal-to-forma: xetal not found (build ../X_eTaL)" >&2; exit 1; }
# XETAL_PATH: xtl, X_eTaL-libraries, the cell and blender extensions' lib/
# (scripts/xetal-path.sh, which also sets libpath).
source scripts/xetal-path.sh

check=0
[[ "${1:-}" == "--check" ]] && check=1
dest=models/gen
if (( check )); then
  dest=$(mktemp -d)
  trap 'rm -rf "$dest"' EXIT
fi
mkdir -p "$dest"

status=0
shopt -s nullglob
for src in models/xetal/*.xtl; do
  n=$(basename "$src" .xtl)
  if [[ -e "models/$n.forma" ]]; then
    echo "xetal-to-forma: $n: models/$n.forma already exists; X_eTaL and hand-written models share out/, so pick another name" >&2
    status=1; continue
  fi
  if ! xetal run "$src" "$dest/$n.forma" > /dev/null; then
    echo "xetal-to-forma: $src failed${libpath:+}${libpath:-" (no X_eTaL-libraries at $libs: clone it there or set XETAL_LIBRARIES)"}${extpath:+}${extpath:-" (no X_eTaL-extensions at $ext: the cell models need it)"}" >&2
    status=1; continue
  fi
  echo "   $src -> models/gen/$n.forma ($(wc -l < "$dest/$n.forma" | tr -d ' ') lines)"
done

for src in models/anim/*.xtl; do
  n=$(basename "$src" .xtl)
  if ! xetal run "$src" "$dest/$n.anim.json" > /dev/null; then
    echo "xetal-to-forma: $src failed" >&2
    status=1; continue
  fi
  echo "   $src -> models/gen/$n.anim.json ($(wc -c < "$dest/$n.anim.json" | tr -d ' ') bytes)"
done

if (( check )); then
  if ! diff -r models/gen "$dest" > /dev/null; then
    echo "xetal-to-forma: models/gen/ is out of date with models/xetal/ (run scripts/build.sh):" >&2
    diff -rq models/gen "$dest" | sed "s|$dest|<regenerated>|" >&2 || true
    status=1
  fi
fi
exit $status
