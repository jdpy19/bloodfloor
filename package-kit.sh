#!/bin/sh
set -eu
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
kit="$tmp/fieldwork-kit"
mkdir -p "$kit/domain" "$kit/drawings" "$kit/engine" "$kit/public"
cp domain/*.js domain/*.json "$kit/domain/"
cp drawings/*.js "$kit/drawings/"
cp engine/*.blood "$kit/engine/"
cp public/fieldwork.wasm "$kit/public/"
cp cli.mjs work-cli.mjs regulations-cli.mjs build-print.mjs regression.mjs *.test.mjs build-engine.sh OPERATIONS.md "$kit/"
cat > "$kit/package.json" <<'JSON'
{
  "name": "fieldwork-kit",
  "private": true,
  "type": "module",
  "engines": { "node": ">=22" },
  "scripts": { "test": "node --test regression.mjs *.test.mjs" }
}
JSON
(cd "$tmp" && zip -Xqr fieldwork-kit.zip fieldwork-kit)
mv "$tmp/fieldwork-kit.zip" public/fieldwork-kit.zip
