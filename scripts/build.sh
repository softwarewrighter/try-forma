#!/usr/bin/env bash
# Build the site in out/ (local build output, not committed): first the
# X_eTaL programs models/xetal/*.xtl generate models/gen/*.forma
# (scripts/xetal-to-forma.sh), then Forma builds models/*.forma and
# models/gen/*.forma into out/files/ (GLB + 4-view PNG + SVG blueprint), the
# sources the pages link to are copied to out/models/ and out/xtl/, and
# scripts/gen-preview.py writes out/index.html, out/xetal.html and
# out/anim.html. anim.html's script (web/anim.js), Three.js (vendor/three/) and
# the live kinematics (live/, X_eTaL compiled to WebAssembly by
# scripts/build-live.sh) go to out/ beside it. scripts/gx-bridge.sh draws
# castle_plains through X_eTaL-graphics (gx/), when its host is built.
# scripts/publish.py copies what changed to www/, the published site.
# FORMA can point at a forma binary; default: sibling checkout, then PATH, then npx.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -n "${FORMA:-}" ]]; then cmd=("$FORMA")
elif [[ -x ../../wrong-nebula/forma/target/release/forma ]]; then cmd=(../../wrong-nebula/forma/target/release/forma)
elif command -v forma >/dev/null; then cmd=(forma)
else cmd=(npx -y forma-3d); fi
# Start clean, so a renamed or removed model leaves nothing behind.
rm -rf out
mkdir -p out/files out/models/xetal out/models/gen out/models/anim out/xtl out/live
echo "== X_eTaL -> Forma"
scripts/xetal-to-forma.sh
shopt -s nullglob
for f in models/*.forma models/gen/*.forma; do
  n=$(basename "$f" .forma)
  echo "== $n"
  "${cmd[@]}" eval --strict --critique --scene \
    --out "out/files/$n.glb" --render "out/files/$n.png" --draw "out/files/$n.svg" "$f"
done
cp models/*.forma out/models/
cp models/xetal/*.xtl out/models/xetal/
cp models/gen/* out/models/gen/
cp xtl/*.xtl out/xtl/
cp models/anim/*.xtl out/models/anim/
mkdir -p out/models/data && cp models/data/* out/models/data/
echo "== live (X_eTaL to WebAssembly)"
scripts/build-live.sh
cp live/pkg/try_forma_live.js live/pkg/try_forma_live_bg.wasm live/goblin.xtl out/live/
cp web/anim.js out/
cp -R vendor out/
echo "== X_eTaL-graphics (gx/)"
scripts/gx-bridge.sh
python3 scripts/gen-preview.py out
