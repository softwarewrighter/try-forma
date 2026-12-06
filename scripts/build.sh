#!/usr/bin/env bash
# Build every model into out/ (GLB + 4-view PNG + SVG blueprint): first the
# X_eTaL programs models/xetal/*.xtl generate models/gen/*.forma
# (scripts/xetal-to-forma.sh), then Forma builds models/*.forma and models/gen/*.forma.
# FORMA can point at a forma binary; default: sibling checkout, then PATH, then npx.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -n "${FORMA:-}" ]]; then cmd=("$FORMA")
elif [[ -x ../../wrong-nebula/forma/target/release/forma ]]; then cmd=(../../wrong-nebula/forma/target/release/forma)
elif command -v forma >/dev/null; then cmd=(forma)
else cmd=(npx -y forma-3d); fi
mkdir -p out
echo "== X_eTaL -> Forma"
scripts/xetal-to-forma.sh
shopt -s nullglob
for f in models/*.forma models/gen/*.forma; do
  n=$(basename "$f" .forma)
  echo "== $n"
  "${cmd[@]}" eval --strict --critique --scene \
    --out "out/$n.glb" --render "out/$n.png" --draw "out/$n.svg" "$f"
done
python3 scripts/gen-preview.py
