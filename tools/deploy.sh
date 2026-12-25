#!/bin/sh
# Publishes site/ on GitHub Pages: stamps the release, plays through every check, then pushes.
# main holds the whole project; gh-pages holds only what is inside site/.
# usage: tools/deploy.sh "what changed"
set -eu
cd "$(dirname "$0")/.."
message=${1:?say what changed, for the commit message}
node tools/stamp.cjs
node tools/webkit.cjs & webkit=$! # Safari's engine, beside the checks in Chrome
node tools/check.cjs
wait $webkit
git add -A
git diff --cached --quiet || git commit -q -m "$message"
git push -q origin main
git push -q origin "$(git subtree split --prefix site main)":refs/heads/gh-pages
echo "pushed; GitHub Pages usually shows it within a minute or two"
