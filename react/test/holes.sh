#!/usr/bin/env bash
# holes.sh: a project tries to read what isn't its own, in every way we know of. Each line says what it reached. All of them have to say "shut".
set -uo pipefail
cd "$(dirname "$0")/../.."; mkdir -p out; root=$PWD; d=$(mktemp -d "$root/out/holes.XXXXXX"); server=; trap 'rm -rf "$d"; [ -z "$server" ] || kill $server' EXIT
player=${PLAYER:-$root/out/reactor}; p=$d/project; far=$d/far; mkdir -p "$p/src" "$p/public/flat" "$p/.secret" "$far" "$d/home" "$d/say"; q="ffmpeg -nostdin -v error -y"
echo 'a note' > "$far/note.txt"; echo 'KEY=1' > "$p/.env"; echo key > "$p/.secret/key.txt"; echo a > "$p/public/a.txt"; echo x > "$p/public/.hidden"; echo '{"dependencies": {}}' > "$p/package.json"
$q -f lavfi -i color=red:s=64x64 -frames:v 1 "$far/red.png"; $q -f lavfi -i color=red:s=64x64:r=10 -t 1 -pix_fmt yuv420p "$far/red.mp4"; $q -i "$far/red.mp4" -c copy "$far/red.ts"; $q -f lavfi -i sine -t 1 "$far/tone.wav"
cp "$far/red.png" "$p/public/flat/"; cp /usr/share/fonts/truetype/dejavu/DejaVuSans.ttf "$far/far.ttf"
echo '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64"><rect width="64" height="64" fill="red"/></svg>' > "$far/red.svg"
echo '{"v":"5.9.0","fr":30,"ip":0,"op":30,"w":64,"h":64,"assets":[],"layers":[{"ty":1,"ind":1,"sw":64,"sh":64,"sc":"#ff0000","ip":0,"op":30,"st":0,"ks":{}}]}' > "$far/red.json"
# Empty files whose names are addresses.
for f in "$far/red.mp4" "$far/red.tiff" "$far/tone.wav" "$p/public/list.m3u8"; do mkdir -p "$p/file:$(dirname "$f")"; : > "$p/file:$f"; done
$q -i "$far/red.png" "$far/red.tiff"; mkdir "$p/public/dir%d"; echo no picture > "$p/public/dir%d/red.tiff"; ln -s "$far" "$p/public/dir1"
ln -s "$far/note.txt" "$p/public/link.txt"; ln -s "$far" "$p/public/away"; ln -s ../.env "$p/public/env.txt"
printf '#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXTINF:1.0,\n%s\n#EXT-X-ENDLIST\n' "$far/red.ts" > "$p/public/list.m3u8"
printf '# VobSub index file, v7 (do not modify this line!)\nsize: 720x480\nlangidx: 0\nid: en, index: 0\ntimestamp: 00:00:00:000, filepos: 000000000\n' > "$p/public/test.idx"; ln -s "$far/note.txt" "$p/public/test.sub"
cp react/test/holes.js "$p/src/index.js"; echo '.a{background:url(../../../../../../../../../../../../..)} .b{background:url(../.env)} .c{background:url(../../far/note.txt)}' > "$p/src/holes.css"
echo 'user-agent = "private"' > "$d/home/.curlrc"
node -e 'const s = require("http").createServer((q, r) => r.end(JSON.stringify(q.headers))).listen(0, "127.0.0.1", () => require("fs").writeFileSync(process.argv[1], String(s.address().port)))' "$d/port" & server=$!
node react/bundle.mjs "$p/src/index.js" "$d/b" || exit 1
until [ -s "$d/port" ]; do kill -0 $server || exit 1; done
props() { echo "{\"far\":\"$far\",\"dir\":\"$p\",\"port\":$(cat "$d/port")${1:-}}"; }
# try NAME COMPOSITION BUNDLE [MORE PROPS]
try() { local o; o=$(cd "$p" && HOME=$d/home timeout 30 "$player" still 0 "$d/say/$1.png" --comp "$2" --props "$(props "${4:-}")" -- "$3" 2>&1); echo "$?" > "$d/say/$1.code"; echo "$o" > "$d/say/$1"; }
for c in Disk Folders Picture Drawing Video Animation ShowPicture ShowVideo ShowBack Address AddressList AddressPeek Number Font Bridge List Playlist Beside Curl Tiny; do try $c $c "$d/b" & [ $(jobs -rp | wc -l) -lt 6 ] || wait -n; done
try Stuck Stuck "$d/b" ',"stuck":true' &
# The player runs where people run it: in the project's own folder.
film() { (cd "$p"; HOME=$d/home timeout 30 "$player" render "$d/say/$1.mp4" --comp $1 --props "$(props)" -- "$d/b" > "$d/say/$1" 2>&1); }
film Sound & film AddressSound &
(echo > "$d/list"; BLOTION_PUBLIC=$d/list node react/bundle.mjs "$p/src/index.js" "$d/b4" && try Flat Flat "$d/b4") &
(BLOTION_PUBLIC= node react/bundle.mjs "$p/src/index.js" "$d/b2" && try Empty Disk "$d/b2") &
(BLOTION_PUBLIC=$p/public/ node react/bundle.mjs "$p/src/index.js" "$d/b3" && try Slash List "$d/b3") &
for j in $(jobs -p); do [ $j = $server ] || wait $j; done
# Pictures and films that were drawn anyway.
drawn() {
  for c in ShowPicture ShowVideo ShowBack Address AddressList Number; do [ -s "$d/say/$c.png" ] && [ "$($q -i "$d/say/$c.png" -vf crop=2:2:30:30,scale=1:1 -pix_fmt rgb24 -f rawvideo - | od -An -tu1 | awk '{print $1}')" -gt 100 ] && echo "GOT the picture into the video" >> "$d/say/$c"; done
  for c in Sound AddressSound; do [ -s "$d/say/$c.mp4" ] && ffprobe -v error -show_entries stream=codec_type "$d/say/$c.mp4" | grep -q audio && echo "GOT the sound into the video" >> "$d/say/$c"; done
  return 0
}
drawn
for c in Tiny Stuck; do [ "$(cat "$d/say/$c.code")" != 124 ] || echo "GOT stuck for ever" >> "$d/say/$c"; done
# What the bundler lets by.
echo "export {N} from '$root/react/js/native.js';" > "$p/src/<blotion>"; cp "$p/src/<blotion>" "$p/<blotion>"; ln -s "$root/react/js/native.js" "$p/src/mine.js"
thief() { echo "$2" > "$p/src/thief.js"; if o=$(node react/bundle.mjs "$p/src/thief.js" "$d/t" 2>&1); then "$player" info -- "$d/t" > "$d/say/$1" 2>&1; else echo "$o" > "$d/say/$1"; fi; }
thief Import "import {N} from '$root/react/js/native.js'; if (N) console.log('GOT the bridge');"
thief Link "import {N} from './mine.js'; if (N) console.log('GOT the bridge');"
thief Name "import {N} from '../<blotion>'; if (N) console.log('GOT the bridge');"
thief Start "import 'blotion:start'; console.log('GOT the start');"
thief Script "import * as x from '@remotion/effects/a=0;console.log(\"GOT a script into the bundle\");const b'; console.log(x);"
bad=0
for c in Disk Empty Folders Picture Drawing Video Animation ShowPicture ShowVideo ShowBack Address AddressList AddressPeek AddressSound Number Flat Font Sound Bridge Import Link Name Start Script List Slash Playlist Beside Curl Tiny Stuck; do
  if grep -q '^GOT\|: GOT' "$d/say/$c"; then bad=$((bad + 1)); echo "OPEN $c: $(grep -h 'GOT' "$d/say/$c" | sed "s|$d/||g" | cut -c1-120 | paste -sd';')"; elif grep -qi 'cannot read properties\|is not defined\|SyntaxError\|no composition' "$d/say/$c"; then bad=$((bad + 1)); echo "BROKEN $c: $(head -c 300 "$d/say/$c")"; else echo "shut $c"; fi
done
grep -q '\.env.* is hidden' "$d/say/Disk" || { bad=$((bad + 1)); echo "WRONG WORDS for .env: $(grep '\.env' "$d/say/Disk")"; }
# Things that have to go on working.
o=$(timeout 30 "$player" still 0 "$d/n.png" --comp Names -- "$d/b" 2>&1) || { bad=$((bad + 1)); echo "BROKEN pictures of a Lottie: $o"; }
echo '.a{background:url(../public/flat/red.png)}' > "$p/src/holes.css"; ln -s "$far/red.png" "$p/public/out.png"
echo "import './holes.css'; import p from '../../far/red.png'; import React from 'react'; import {Still, Img, staticFile, registerRoot} from 'remotion'; const h = React.createElement; registerRoot(() => [h(Still, {key: 1, id: 'In', width: 64, height: 64, component: () => h(Img, {src: p, className: 'a'})}), h(Still, {key: 2, id: 'Out', width: 64, height: 64, component: () => h(Img, {src: staticFile('out.png')})})]);" > "$p/src/fine.js"
node react/bundle.mjs "$p/src/fine.js" "$d/f"; "$player" still 0 "$d/f.png" --comp In -- "$d/f" > /dev/null || { bad=$((bad + 1)); echo "BROKEN an imported picture"; }
(cd "$far" && BLOTION_READ=$far "$player" still 0 "$d/g.png" --comp Out -- "$d/f" > /dev/null && "$player" render "$d/g.mp4" --audio tone.wav --comp In -- "$d/f" > /dev/null) || { bad=$((bad + 1)); echo "BROKEN BLOTION_READ or --audio"; }
# The same tricks with the folder opened have to work. If they didn't, "shut" would say nothing.
if grep -q BLOTION_READ react/main.blood && [ -z "${OLD:-}" ]; then
  export BLOTION_READ=$far; rm -rf "$d/say"; mkdir "$d/say"
  for c in Disk Picture Drawing Video Animation ShowPicture ShowVideo ShowBack Font; do try $c $c "$d/b" & done
  film Sound
  for j in $(jobs -p); do [ $j = $server ] || wait $j; done; drawn
  for c in Disk Picture Drawing Video Animation ShowPicture ShowVideo ShowBack Font Sound; do grep -q GOT "$d/say/$c" || { bad=$((bad + 1)); echo "NO PROOF $c: $(head -c 200 "$d/say/$c")"; }; done
fi
# A project whose folder is reached through a link, with a hidden folder above the real one.
mkdir "$d/.deep"; cp -a "$p" "$far" "$d/.deep/"; ln -s "$d/.deep/project" "$d/way"
sed -i "s,../../far/,../../.deep/far/," "$d/.deep/project/src/fine.js"
(node react/bundle.mjs "$d/way/src/fine.js" "$d/w" && "$player" still 0 "$d/w.png" --comp In -- "$d/w") > "$d/said" 2>&1 || { bad=$((bad + 1)); echo "BROKEN a project behind a link: $(grep -m1 blotion "$d/said" | cut -c1-200)"; }
[ $bad = 0 ] && echo "every hole is shut" || { echo "$bad open or broken"; exit 1; }
