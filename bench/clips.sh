#!/usr/bin/env bash
# clips.sh DIR: makes the benchmark's footage, sound and captions. Everything is generated, so anyone can run it.
set -euo pipefail
d=$1; mkdir -p "$d"
v() { ffmpeg -nostdin -v error -y -f lavfi -i "$1" -t 9 -r 30 -pix_fmt yuv420p -c:v libx264 -crf 16 -preset fast -g 60 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv "$d/$2.mp4"; }
v "testsrc2=s=1920x1080:r=30" a & v "mandelbrot=s=1920x1080:r=30:maxiter=300:start_scale=2:end_scale=0.2" b & v "life=s=480x270:r=30:mold=10:life_color=#3a7bdc:death_color=#dc1f3a:mold_color=#111214:seed=7,scale=1920:1080:flags=neighbor" c & wait %1 && wait %2 && wait %3
all=()
# Ten pictures: photographs are private, so these are noise fields and patterns with as much detail as one.
for i in 0 1 2 3 4 5 6 7 8 9; do ffmpeg -nostdin -v error -y -f lavfi -i "gradients=s=1920x1080:seed=$i:n=6:d=1:r=1,noise=alls=12:allf=p:all_seed=$i" -f lavfi -i "mandelbrot=s=1920x1080:start_x=-0.7$i:start_scale=0.${i}1:maxiter=200" -filter_complex "[0][1]blend=all_mode=overlay:all_opacity=0.6,format=rgb24" -frames:v 1 "$d/s$i.png" & all+=($!); done; for p in "${all[@]}"; do wait "$p"; done
ffmpeg -nostdin -v error -y -f lavfi -i "sine=f=220:d=20,volume=0.3" -f lavfi -i "sine=f=330:d=20,volume=0.2" -filter_complex "amix=2,tremolo=f=2:d=0.6,aformat=channel_layouts=stereo" -ar 48000 "$d/tone.wav"
cp /usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf "$d/bold.ttf"
python3 - "$d" <<'P'
import json, sys
words = "Every frame of this video is drawn by code twice once in a browser and once without one so the two can be timed side by side and compared picture by picture until nobody can tell which is which".split()
json.dump([{"text": (" " if i else "") + w, "startMs": 300 + i * 500, "endMs": 300 + (i + 1) * 500, "timestampMs": None, "confidence": None} for i, w in enumerate(words)], open(sys.argv[1] + "/captions.json", "w"))
P
touch "$d/done"
