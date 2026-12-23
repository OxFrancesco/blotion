#!/usr/bin/env bash
# clips.sh: makes the pictures, footage and sounds of the lab. Everything is generated.
set -euo pipefail
cd "$(dirname "$0")/lab/public"; f="ffmpeg -nostdin -v error -y"
$f -f lavfi -i "testsrc2=s=640x360:r=1" -frames:v 1 a.png
$f -f lavfi -i "testsrc2=s=1920x1080:r=30" -t 9 -pix_fmt yuv420p -c:v libx264 -crf 16 -preset fast -g 60 -colorspace bt709 -color_primaries bt709 -color_trc bt709 a.mp4
$f -f lavfi -i "aevalsrc=0.4*sin(2*PI*t*(220+60*t))|0.4*sin(2*PI*t*(330+40*t)):s=48000:d=12" tone.wav
$f -f lavfi -i "aevalsrc=0.6*sin(2*PI*t*(180+90*sin(3*t)))*exp(-3*mod(t\,0.37)):s=48000:d=8" -ac 2 beat.wav
$f -f lavfi -i "testsrc2=s=640x360:r=30" -i beat.wav -t 6 -pix_fmt yuv420p -c:v libx264 -c:a aac -shortest talk.mp4
