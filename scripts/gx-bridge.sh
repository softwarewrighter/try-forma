#!/usr/bin/env bash
# The bridge to X_eTaL-graphics (docs/graphics-bridge.md): Forma's GLBs as
# the arrays gx:m_esh! takes, and gx/*.xtl programs drawing them offscreen.
#  1. tools/glb-to-gx.mjs writes, in gx/build/ (gitignored): CastlePlains.xtl
#     (castle_plains without its trees), PlainsTree.xtl (one tree), and
#     CastlePlainsTrees.xtl (models/gen/castle_plains.trees.xtln as a library:
#     the pinned X_eTaL of X_eTaL-graphics has no d_ata<), and NeonCity.xtl
#     (neon_city as parts, --parts: meshes, glows, sets of full transforms)
#  2. if xetal-xg (X_eTaL-graphics' host, graphics linked in) is built, runs
#     gx/castle_plains.xtl and gx/neon_city.xtl there and copies their PNGs
#     to out/files/ as <model>.gx.png and <model>.gx_near.png; if not, says
#     so and leaves the arrays (the page then has no X_eTaL-graphics tab)
# XETAL_XG can name the binary; default ../X_eTaL-graphics/host/target/release/xetal-xg
# (build it there: scripts/host.sh build; this repository never builds it).
# Run by scripts/build.sh after the GLBs are built.
set -euo pipefail
cd "$(dirname "$0")/.."
work=gx/build
rm -rf "$work"
mkdir -p "$work" out/gx
node tools/glb-to-gx.mjs out/files/castle_plains.glb "$work/CastlePlains.xtl" --skip trunks,leaves | sed 's/^/   /'
node tools/glb-to-gx.mjs out/files/plains_tree.glb "$work/PlainsTree.xtl" | sed 's/^/   /'
# An .xtln is X_eTaL assignments: with l: names it is a library.
sed -E 's/^([a-z][A-Za-z0-9]*) :=/l:\1 :=/' models/gen/castle_plains.trees.xtln > "$work/CastlePlainsTrees.xtl"
node tools/glb-to-gx.mjs out/files/neon_city.glb "$work/NeonCity.xtl" --parts | sed 's/^/   /'
cp gx/castle_plains.xtl gx/neon_city.xtl "$work/"
cp gx/castle_plains.xtl gx/neon_city.xtl out/gx/

xg=${XETAL_XG:-../X_eTaL-graphics/host/target/release/xetal-xg}
if [[ ! -x "$xg" ]]; then
  echo "   gx-bridge: no xetal-xg at $xg (build it in ../X_eTaL-graphics: scripts/host.sh build);"
  echo "   the arrays are in $work/, not drawn"
  exit 0
fi
# draw MODEL FIRST SECOND: run gx/MODEL.xtl, copy its two PNGs.
draw() {
  local t0 t1 log
  t0=$(date +%s.%N 2>/dev/null || date +%s)
  log=$( cd "$work" && XETAL_PATH=. "$OLDPWD/$xg" "$1.xtl" 2>&1 ) || { echo "$log" >&2; echo "gx-bridge: gx/$1.xtl failed" >&2; exit 1; }
  t1=$(date +%s.%N 2>/dev/null || date +%s)
  cp "$work/$2" "out/files/$1.gx.png"
  cp "$work/$3" "out/files/$1.gx_near.png"
  echo "   gx/$1.xtl ($(echo "$log" | tr '\n' ' ' | sed 's/ *$//'); $(printf '%.2f' "$(echo "$t1 - $t0" | bc)") s) -> out/files/$1.gx.png, $1.gx_near.png"
}
draw castle_plains castle_plains.png castle_plains_near.png
draw neon_city neon_city.png neon_city_street.png
