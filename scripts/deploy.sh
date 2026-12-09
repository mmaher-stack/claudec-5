#!/usr/bin/env bash
# Build the dashboard and publish dist/ to the gh-pages branch (served by GitHub Pages).
# Needs .env with VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY; both end up in the public bundle,
# which is fine for a publishable key (RLS allows read-only access).
set -euo pipefail
cd "$(dirname "$0")/.."

remote_url=$(git remote get-url origin)
npm run build
touch dist/.nojekyll

cd dist
rm -rf .git
git init -q -b gh-pages
git add -A
git -c user.name="$(git -C .. config user.name)" -c user.email="$(git -C .. config user.email)" \
  commit -q -m "Deploy $(git -C .. rev-parse --short HEAD)"
git push -q -f "$remote_url" gh-pages
rm -rf .git
echo "Published to gh-pages"
