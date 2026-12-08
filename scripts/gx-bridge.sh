#!/usr/bin/env bash
# The bridge to X_eTaL-graphics (docs/graphics-bridge.md): Forma's GLBs as
# the arrays gx:m_esh! takes, and gx/*.xtl programs drawing them offscreen.
#  1. tools/glb-to-gx.mjs writes, in gx/build/ (gitignored): CastlePlains.xtl
#     (castle_plains without its trees), PlainsTree.xtl (one tree), and
#     CastlePlainsTrees.xtl (models/gen/castle_plains.trees.xtln as a library:
#     the pinned X_eTaL of X_eTaL-graphics has no d_ata<)
#  2. if xetal-xg (X_eTaL-graphics' host, graphics linked in) is built, runs
#     gx/castle_plains.xtl there and copies its PNGs to out/files/ as
#     castle_plains.gx.png and castle_plains.gx_near.png; if not, says so and
#     leaves the arrays (the page then has no X_eTaL-graphics tab)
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
cp gx/castle_plains.xtl "$work/"
cp gx/castle_plains.xtl out/gx/

xg=${XETAL_XG:-../X_eTaL-graphics/host/target/release/xetal-xg}
if [[ ! -x "$xg" ]]; then
  echo "   gx-bridge: no xetal-xg at $xg (build it in ../X_eTaL-graphics: scripts/host.sh build);"
  echo "   the arrays are in $work/, not drawn"
  exit 0
fi
log=$( cd "$work" && XETAL_PATH=. "$OLDPWD/$xg" castle_plains.xtl 2>&1 ) || { echo "$log" >&2; echo "gx-bridge: gx/castle_plains.xtl failed" >&2; exit 1; }
cp "$work/castle_plains.png" out/files/castle_plains.gx.png
cp "$work/castle_plains_near.png" out/files/castle_plains.gx_near.png
echo "   gx/castle_plains.xtl ($(echo "$log" | tr '\n' ' ' | sed 's/ *$//')) -> out/files/castle_plains.gx.png, castle_plains.gx_near.png"
