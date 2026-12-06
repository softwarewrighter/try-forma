#!/usr/bin/env bash
# The gate: run before every commit.
#  1. build every model with forma eval --strict (scripts/build.sh fails on any error)
#  2. validate every out/*.glb with the Khronos glTF validator
#  3. test the preview pages in jsdom (tabs, links, viewers)
# Needs node and npm (Homebrew: brew install node); installs tools/ dependencies on first run.
set -euo pipefail
cd "$(dirname "$0")/.."

command -v node >/dev/null || { echo "check: node not found (brew install node)" >&2; exit 1; }
if [[ ! -d tools/node_modules ]]; then
  (cd tools && npm ci --silent --no-audit --no-fund)
fi

echo "== 1/3 build (strict)"
log=$(mktemp)
trap 'rm -f "$log"' EXIT
if ! scripts/build.sh > "$log" 2>&1; then
  cat "$log"; echo "check: build failed" >&2; exit 1
fi
# One line a model: its name and Forma's OK summary.
awk '/^== /{name=$2} /^OK /{printf "   %-16s %s\n", name, $0} /^wrote /{print "   " $0}' "$log"

echo "== 2/3 glTF validation"
node tools/validate-glb.mjs out | sed 's/^/   /'

echo "== 3/3 preview pages"
pages=(index.html)
[[ -f xetal.html ]] && pages+=(xetal.html)
node tools/test-pages.mjs "${pages[@]}" | sed 's/^/   /'

echo "check: all passed"
