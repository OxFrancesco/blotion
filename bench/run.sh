#!/usr/bin/env bash
# run.sh CASE [RUNS]: renders one case (mix, titles or page) with Blotion and with Remotion on this machine, by turns, and compares time, size and picture.
# Both write H.264 at CRF 14 with the veryfast preset. Building the program and Remotion's bundle isn't counted.
# First: ./setup.sh, bench/clips.sh out/clips, and in bench/remotion: npm install, cp ../../out/clips/* public/, npx remotion bundle src/index.jsx --out-dir bundle
set -euo pipefail
cd "$(dirname "$0")/.."; case=$1; runs=${2:-3}; clips=${CLIPS:-$PWD/out/clips}; rem=${REMOTION:-$PWD/bench/remotion}; out=$(mktemp -d "$PWD/out/.bench.XXXXXX"); trap 'rm -rf "$out"' EXIT
[ "$case" = mix ] && args=("$clips") || args=("$clips/bold.ttf")
blood build "$case.main" -o "out/$case" >/dev/null
t() { local n=$1; shift; /usr/bin/time -f "$n %e s, %U s of CPU" "$@" 2>&1 >/dev/null | tail -1; }
for i in $(seq "$runs"); do
  t "blotion                 run $i:" "out/$case" render "$out/b.mp4" -- "${args[@]}"
  for c in ${CONCURRENCY:-4 8}; do (cd "$rem" && t "remotion, concurrency $c run $i:" npx remotion render bundle "$case" "$out/r.mp4" --codec=h264 --crf=14 --x264-preset=veryfast --concurrency="$c" --log=error); done
done
du -k "$out/b.mp4" "$out/r.mp4" | awk '{print ($2 ~ /b.mp4/ ? "blotion" : "remotion"), $1, "KB"}'
ffmpeg -nostdin -v info -i "$out/b.mp4" -i "$out/r.mp4" -lavfi ssim -f null - 2>&1 | grep -o "SSIM.*"
