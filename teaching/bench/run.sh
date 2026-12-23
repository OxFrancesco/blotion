#!/usr/bin/env bash
# run.sh MANIM: draws the same scene with Manim Community and with Blotion, three times each, taking turns. MANIM is the manim program.
# Both draw 1920x1080 at 30 frames a second. LaTeX's results are kept between runs, and an uncounted run comes first.
set -euo pipefail
manim=$1; here=$(cd "$(dirname "$0")" && pwd); root=$(cd "$here/../.." && pwd); out=$root/out/bench-teaching; mkdir -p "$out" "$root/out/bin"
(cd "$root" && blood build lessons.main -o out/bin/lessons)
theirs() { "$manim" render -r 1920,1080 --fps 30 --disable_caching -v ERROR --progress_bar none --media_dir "$out/media" -o manim "$here/scene.py" Bench > /dev/null; }
ours() { "$root/out/bin/lessons" render "$out/blotion.mp4" --comp bench "$@" > /dev/null; }
theirs; ours
export -f theirs ours; export manim here root out
for i in 1 2 3; do
  /usr/bin/time -f "run $i  Manim               %e s, %U s of processor time" bash -c theirs
  /usr/bin/time -f "run $i  Blotion             %e s, %U s of processor time" bash -c ours
  /usr/bin/time -f "run $i  Blotion, one worker %e s, %U s of processor time" bash -c 'ours --jobs 1 --threads 1'
done
for f in "$out/blotion.mp4" "$(find "$out/media" -name manim.mp4 | head -1)"; do ffprobe -v error -count_frames -select_streams v -show_entries stream=width,height,r_frame_rate,nb_read_frames:format=size -of csv=p=0 "$f" | tr '\n' ' '; echo "$f"; done
