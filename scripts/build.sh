#!/usr/bin/env bash
# Build every model in models/ into out/ (GLB + 4-view PNG + SVG blueprint).
# FORMA can point at a forma binary; default: sibling checkout, then PATH, then npx.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -n "${FORMA:-}" ]]; then cmd=("$FORMA")
elif [[ -x ../../wrong-nebula/forma/target/release/forma ]]; then cmd=(../../wrong-nebula/forma/target/release/forma)
elif command -v forma >/dev/null; then cmd=(forma)
else cmd=(npx -y forma-3d); fi
mkdir -p out
for f in models/*.forma; do
  n=$(basename "$f" .forma)
  echo "== $n"
  "${cmd[@]}" eval --strict --critique --scene \
    --out "out/$n.glb" --render "out/$n.png" --draw "out/$n.svg" "$f"
done
python3 scripts/gen-preview.py
