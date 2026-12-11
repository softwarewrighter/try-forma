#!/usr/bin/env bash
# Publish the site to GitHub Pages: www/ (committed on main, changed only by
# scripts/publish.py) becomes the only commit of the gh-pages branch, which
# GitHub Pages serves (Settings > Pages > Deploy from a branch: gh-pages, /).
# The branch is replaced on every publish (no history), as the other
# X_eTaL repositories' publish-pages.sh do; its files are main's www/
# files, so git stores them once. A .nojekyll file is added so Pages
# serves the files as they are.
# Refuses when the work tree has uncommitted changes or www/ lags the build
# in out/ (scripts/build.sh, then scripts/publish.py), so a published site
# always matches a commit of main.
#   scripts/publish-pages.sh [--dry-run]
set -euo pipefail
cd "$(dirname "$0")/.."
dry=${1:-}

git diff --quiet HEAD -- || { echo "publish-pages: commit your changes first (the site must match a commit)" >&2; exit 1; }
[[ -z "$(git ls-files --others --exclude-standard www)" ]] || { echo "publish-pages: untracked files in www/" >&2; exit 1; }
[[ -f www/index.html ]] || { echo "publish-pages: no www/index.html" >&2; exit 1; }
if [[ -d out ]]; then
  stale=$(python3 scripts/publish.py --check | tail -1)
  case $stale in
    *"up to date"*) ;;
    *) echo "publish-pages: $stale (scripts/publish.py first)" >&2; exit 1 ;;
  esac
else
  echo "publish-pages: note: no out/ build to compare www/ with; publishing main's www/ as committed"
fi

head=$(git rev-parse --short HEAD)
index=$(mktemp); rm -f "$index"
trap 'rm -f "$index"' EXIT
export GIT_INDEX_FILE="$index"
git --work-tree=www add -A -f .
git update-index --add --cacheinfo "100644,$(git hash-object -w --stdin < /dev/null),.nojekyll"
tree=$(git write-tree)
unset GIT_INDEX_FILE
files=$(git ls-tree -r --name-only "$tree" | wc -l | tr -d ' ')
commit=$(git commit-tree "$tree" -m "pages: www/ of main $head")
if [[ $dry == --dry-run ]]; then
  echo "publish-pages: would push $commit ($files files, www/ of main $head) to gh-pages"
  exit 0
fi
git push --quiet --force origin "$commit:refs/heads/gh-pages"
echo "published www/ (main $head, $files files) to gh-pages: https://softwarewrighter.github.io/try-forma/"
