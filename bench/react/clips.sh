#!/usr/bin/env bash
# clips.sh: makes the pictures, footage and sounds of the lab. Everything is generated.
set -euo pipefail
cd "$(dirname "$0")/lab/public"; f="ffmpeg -nostdin -v error -y"
$f -f lavfi -i "testsrc2=s=640x360:r=1" -frames:v 1 a.png
$f -f lavfi -i "testsrc2=s=1920x1080:r=30" -t 9 -pix_fmt yuv420p -c:v libx264 -crf 16 -preset fast -g 60 -colorspace bt709 -color_primaries bt709 -color_trc bt709 a.mp4
$f -f lavfi -i "aevalsrc=0.4*sin(2*PI*t*(220+60*t))|0.4*sin(2*PI*t*(330+40*t)):s=48000:d=12" tone.wav
$f -f lavfi -i "aevalsrc=0.6*sin(2*PI*t*(180+90*sin(3*t)))*exp(-3*mod(t\,0.37)):s=48000:d=8" -ac 2 beat.wav
$f -f lavfi -i "testsrc2=s=640x360:r=30" -i beat.wav -t 6 -pix_fmt yuv420p -c:v libx264 -c:a aac -shortest talk.mp4
$f -t 2 -f lavfi -i "testsrc2=s=480x270:r=15" -vf "split[a][b];[a]palettegen[p];[b][p]paletteuse" move.gif
cat > spin.json <<'J'
{"v": "5.7.0", "fr": 30, "ip": 0, "op": 60, "w": 400, "h": 300, "assets": [], "layers": [{"ddd": 0, "ind": 1, "ty": 4, "nm": "box", "ks": {"o": {"a": 0, "k": 100}, "r": {"a": 1, "k": [{"t": 0, "s": [0], "e": [180], "i": {"x": [0.6], "y": [1]}, "o": {"x": [0.4], "y": [0]}}, {"t": 60, "s": [180]}]}, "p": {"a": 0, "k": [200, 150, 0]}, "a": {"a": 0, "k": [0, 0, 0]}, "s": {"a": 0, "k": [100, 100, 100]}}, "shapes": [{"ty": "gr", "it": [{"ty": "rc", "d": 1, "s": {"a": 0, "k": [180, 110]}, "p": {"a": 0, "k": [0, 0]}, "r": {"a": 0, "k": 24}}, {"ty": "fl", "c": {"a": 0, "k": [0.23, 0.48, 0.86, 1]}, "o": {"a": 0, "k": 100}}, {"ty": "tr", "p": {"a": 0, "k": [0, 0]}, "a": {"a": 0, "k": [0, 0]}, "s": {"a": 0, "k": [100, 100]}, "r": {"a": 0, "k": 0}, "o": {"a": 0, "k": 100}}]}], "ip": 0, "op": 60, "st": 0, "bm": 0}]}
J
