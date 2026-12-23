#!/usr/bin/env bash
# video.sh PROJECT COMPOSITION [RUNS] [PROPS]: renders a Remotion project with Blotion and with Remotion, by turns, and compares time and picture.
# PROJECT is a folder with src/index.* and node_modules that hold Remotion. Bundles are made first and aren't counted. SKIP=1 keeps Remotion's last video. FLAGS are more options for Remotion, such as --gl=swangle for 3D.
# Both write H.264 at CRF 14 with the veryfast preset. Prints the score for the whole video and the worst second in it.
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd); p=$(realpath "$1"); comp=$2; runs=${3:-1}; props=${4:-{\}}; name=$(basename "$p"); o=$root/out/react/$name; mkdir -p "$o"
entry=$(ls "$p"/src/index.{ts,tsx,js,jsx} "$p"/remotion/index.{ts,tsx} "$p"/src/remotion/index.{ts,tsx} 2>/dev/null | head -1 || true); player=${PLAYER:-$root/out/reactor}
node "$root/react/bundle.mjs" "$entry" "$o/b" || exit 1
r=$o/$comp.r.mp4; b=$o/$comp.b.mp4; [ -n "${SKIP:-}" ] && [ -s "$r" ] || [ -d "$o/r" ] && [ -z "${AGAIN:-}" ] || (cd "$p" && rm -rf "$o/r" && npx remotion bundle "$entry" --out-dir="$o/r" --log=error >/dev/null)
t() { local n=$1; shift; /usr/bin/time -f "$n %e s, %U s of CPU" "$@" 2>&1 >/dev/null | tail -${LINES_:-4}; }
for i in $(seq "$runs"); do
  t "blotion  run $i:" "$player" render "$b" --comp "$comp" --props "$props" -- "$o/b"
  if [ -z "${SKIP:-}" ] || ! [ -s "$r" ]; then for c in ${CONCURRENCY:-8}; do (cd "$p" && t "remotion run $i, concurrency $c:" npx remotion render "$o/r" "$comp" "$r" --codec=h264 --crf=14 --x264-preset=veryfast --concurrency="$c" --props="$props" --log=error ${FLAGS:-}); done; fi
done
ffmpeg -nostdin -v error -i "$b" -i "$r" -lavfi "ssim=stats_file=$o/$comp.ssim" -f null - 2>&1 | tail -2
python3 -I - "$o/$comp.ssim" "$name/$comp" <<'P'
import sys
v = [float(l.split("All:")[1].split()[0]) for l in open(sys.argv[1])]
w = min(range(len(v)), key=lambda i: v[i])
print(f"{sys.argv[2]}: {sum(v)/len(v):.4f} over {len(v)} frames, worst {v[w]:.4f} at frame {w}")
P
