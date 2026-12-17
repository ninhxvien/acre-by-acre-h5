#!/usr/bin/env bash
# Usage: bash tools/deploy-pages.sh <github-owner/repo-name>
# Publishes ONLY static runtime files (excluding tools/ and tests/) to a public GitHub Pages repo.
set -euo pipefail

REPO="${1:-}"
if [ -z "$REPO" ]; then
  echo "Usage: bash tools/deploy-pages.sh <owner/repo-name>" >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
GAME_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

cp "$GAME_DIR"/*.html "$GAME_DIR"/*.css "$GAME_DIR"/*.js "$GAME_DIR"/*.mjs "$STAGE/"
[ -d "$GAME_DIR/core" ] && cp -R "$GAME_DIR/core" "$STAGE/"
[ -d "$GAME_DIR/assets" ] && cp -R "$GAME_DIR/assets" "$STAGE/"
touch "$STAGE/.nojekyll"

cd "$STAGE"
git init -b main >/dev/null
git add -A
git commit -m "Publish H5 build" >/dev/null

if gh repo view "$REPO" >/dev/null 2>&1; then
  git remote add origin "https://github.com/$REPO.git"
  git push -u origin main --force
else
  gh repo create "$REPO" --public --source=. --remote=origin --push
fi

gh api -X POST "repos/$REPO/pages" -f 'source[branch]=main' -f 'source[path]=/' >/dev/null 2>&1 || true
OWNER="${REPO%%/*}"
NAME="${REPO##*/}"
echo "Live URL: https://${OWNER}.github.io/${NAME}/"
