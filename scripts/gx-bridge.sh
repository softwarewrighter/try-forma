#!/usr/bin/env bash
# The bridge to X_eTaL-graphics (docs/graphics-bridge.md): Forma's GLBs as
# the arrays gx:m_esh! takes, and gx/*.xtl programs drawing them offscreen.
#  1. tools/glb-to-gx.mjs writes, in gx/build/ (gitignored): CastlePlains.xtl
#     (castle_plains without its trees), PlainsTree.xtl (one tree), and
#     NeonCity.xtl (neon_city as parts, --parts: meshes, glows, sets of full
#     transforms); castle_plains reads its trees' places with d_ata<
#  2. if xetal-xg (X_eTaL-graphics' host, graphics linked in) is built, runs
#     gx/castle_plains.xtl, gx/neon_city.xtl and gx/robot_arm_rig.xtl (the
#     rig's GLB loaded whole, gx:g_ltf!, posed with xtl/Kinematics.xtl) there,
#     each writing two PNGs to out/files/ as <model>.gx.png and
#     <model>.gx_near.png (paths passed as []ARGS); if not, says so and leaves
#     the arrays (the page then has no X_eTaL-graphics tab)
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
node tools/glb-to-gx.mjs out/files/neon_city.glb "$work/NeonCity.xtl" --parts | sed 's/^/   /'
cp gx/castle_plains.xtl gx/neon_city.xtl gx/robot_arm_rig.xtl "$work/"
cp gx/castle_plains.xtl gx/neon_city.xtl gx/robot_arm_rig.xtl out/gx/

xg=${XETAL_XG:-../X_eTaL-graphics/host/target/release/xetal-xg}
if [[ ! -x "$xg" ]]; then
  echo "   gx-bridge: no xetal-xg at $xg (build it in ../X_eTaL-graphics: scripts/host.sh build);"
  echo "   the arrays are in $work/, not drawn"
  exit 0
fi
# draw MODEL [ARGS...]: run gx/MODEL.xtl with ARGS, then the paths of its
# two PNGs (out/files/MODEL.gx.png and .gx_near.png).
root=$PWD
case $xg in /*) ;; *) xg=$root/$xg ;; esac
draw() {
  local t0 t1 log m=$1; shift
  t0=$(date +%s.%N 2>/dev/null || date +%s)
  log=$( cd "$work" && XETAL_PATH=".:$root/xtl" "$xg" "$m.xtl" "$@" "$root/out/files/$m.gx.png" "$root/out/files/$m.gx_near.png" 2>&1 ) \
    || { echo "$log" >&2; echo "gx-bridge: gx/$m.xtl failed" >&2; exit 1; }
  t1=$(date +%s.%N 2>/dev/null || date +%s)
  echo "   gx/$m.xtl ($(echo "$log" | tr '\n' ' ' | sed 's/ *$//'); $(printf '%.2f' "$(echo "$t1 - $t0" | bc)") s) -> out/files/$m.gx.png, $m.gx_near.png"
}
draw castle_plains
draw neon_city
draw robot_arm_rig "$root/out/files/robot_arm_rig.glb"
