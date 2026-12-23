#!/usr/bin/env bash
# run.sh: checks the JavaScript half of React support in Blotion's own engine. Run ./setup.sh react first.
set -euo pipefail
cd "$(dirname "$0")/../.."; d=$(mktemp -d "$PWD/out/.suite.XXXXXX"); trap 'rm -rf "$d"' EXIT
player=${PLAYER:-$PWD/out/reactor}; [ -n "${PLAYER:-}" ] || blood build react.main -o "$player" >&2
node react/bundle.mjs react/test/suite.js "$d"
"$player" info -- "$d" >/dev/null
