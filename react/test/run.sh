#!/usr/bin/env bash
# run.sh: checks the JavaScript half of React support in Blotion's own engine. Run ./setup.sh react first.
set -euo pipefail
cd "$(dirname "$0")/../.."; mkdir -p out; d=$(mktemp -d "$PWD/out/.suite.XXXXXX"); trap 'rm -rf "$d"' EXIT
player=${PLAYER:-$PWD/out/reactor}; [ -n "${PLAYER:-}" ] || blood build react.main -o "$player" >&2
bad() { echo "failed: $*" >&2; exit 1; }
node react/bundle.mjs react/test/suite.js "$d/suite"
"$player" info -- "$d/suite" >/dev/null

# Scenes with timers that never stop, and with pictures that lie beside other files.
p=$d/public; mkdir -p "$p/art" "$p/cards/in"; q="ffmpeg -nostdin -v error -y"
$q -f lavfi -i color=white:s=64x64 -frames:v 1 "$p/art/white square.svg.png"; $q -f lavfi -i color=white:s=64x64 -frames:v 1 "$p/cards/in/white.png"
svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">'
echo "$svg<image href=\"in/b.svg\" width=\"64\" height=\"64\"/></svg>" > "$p/cards/card.svg"
echo "$svg<image href=\"white.png\" width=\"64\" height=\"64\"/><image href=\"../card.svg\" width=\"64\" height=\"64\"/></svg>" > "$p/cards/in/b.svg"
echo "$svg<rect width=\"64\" height=\"64\"><set attributeName=\"fill\" to=\"white\" begin=\"1s\"/></rect></svg>" > "$p/cards/moving.svg"
# From a folder of its own, as a project has.
cp react/test/restless.js "$d/restless.js"; node react/bundle.mjs "$d/restless.js" "$d/scenes"
light() { $q -i "$1" ${2:-} -frames:v 1 -vf scale=1:1 -pix_fmt gray -f rawvideo - | od -An -tu1 | tr -d ' '; }
for id in Every Loop Late Art Card; do
  timeout 20 "$player" still 0 "$d/a.png" --comp $id -- "$d/scenes" >/dev/null || bad "$id has no first frame"
  [ "$(light "$d/a.png")" -gt 240 ] || bad "$id isn't white"
done
why=$(timeout 20 "$player" still 0 "$d/a.png" --comp Never -- "$d/scenes" 2>&1) && bad "a wait that never ends goes unnoticed"
[[ $why == *'delayRender("never")'* ]] || bad "$why"
# Its text never changes, so the dry run has to know that the drawing does.
timeout 40 "$player" render "$d/a.mp4" --comp Moving -- "$d/scenes" >/dev/null
[ "$(light "$d/a.mp4")" -lt 20 ] && [ "$(light "$d/a.mp4" "-ss 1.5")" -gt 230 ] || bad "a moving drawing stands still"
# Blotion's own files aren't for projects.
echo "import {N} from '$PWD/react/js/native.js'; console.log(N);" > "$d/thief.js"
why=$(node react/bundle.mjs "$d/thief.js" "$d/thief" 2>&1) && bad "a project got hold of js/native.js"
[[ $why == *"thief.js imports"* ]] || bad "$why"
echo "7 scenes and the bundle's own check passed"
