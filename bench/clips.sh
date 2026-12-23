#!/usr/bin/env bash
# clips.sh DIR: makes the benchmark's footage, sound and captions. Everything is generated, so anyone can run it.
set -euo pipefail
d=$1; mkdir -p "$d"
v() { ffmpeg -nostdin -v error -y -f lavfi -i "$1" -t 9 -r 30 -pix_fmt yuv420p -c:v libx264 -crf 16 -preset fast -g 60 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv "$d/$2.mp4"; }
v "testsrc2=s=1920x1080:r=30" a & v "mandelbrot=s=1920x1080:r=30:maxiter=300:start_scale=2:end_scale=0.2" b & v "life=s=480x270:r=30:mold=10:life_color=#3a7bdc:death_color=#dc1f3a:mold_color=#111214:seed=7,scale=1920:1080:flags=neighbor" c & wait
ffmpeg -nostdin -v error -y -f lavfi -i "sine=f=220:d=20,volume=0.3" -f lavfi -i "sine=f=330:d=20,volume=0.2" -filter_complex "amix=2,tremolo=f=2:d=0.6,aformat=channel_layouts=stereo" -ar 48000 "$d/tone.wav"
cp /usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf "$d/bold.ttf"
python3 - "$d" <<'P'
import json, sys
words = "Every frame of this video is drawn by code twice once in a browser and once without one so the two can be timed side by side and compared picture by picture until nobody can tell which is which".split()
json.dump([{"text": (" " if i else "") + w, "startMs": 300 + i * 500, "endMs": 300 + (i + 1) * 500, "timestampMs": None, "confidence": None} for i, w in enumerate(words)], open(sys.argv[1] + "/captions.json", "w"))
P
