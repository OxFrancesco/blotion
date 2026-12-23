#!/usr/bin/env bash
# blotion.sh render|still|sequence|studio|info|benchmark ENTRY ... : builds a video program and runs it. ENTRY is a package's main, such as titles.main.
#   blotion.sh render titles.main out.mp4 --crf 18 -- FONT.ttf
#   blotion.sh still titles.main 30 frame.png -- FONT.ttf
#   blotion.sh studio titles.main -- FONT.ttf        (rebuilds when a .blood file changes)
#   blotion.sh render titles.main out.gif -- FONT.ttf
#   blotion.sh benchmark titles.main --runs 3 -- FONT.ttf
#   blotion.sh font "Inter" 600 inter-600.ttf       (from Google Fonts)
#   blotion.sh emoji 🔥 fire.json                    (an animated emoji as a Lottie file, by Google, CC BY 4.0)
#   blotion.sh whisper talk.wav talk.json base.en   (words with their times, as captions; builds whisper.cpp the first time)
# Everything after ENTRY goes to the program, which can also be run by itself once it's built, from out/bin.
set -euo pipefail
die() { echo "blotion: $*" >&2; exit 1; }
[ $# -ge 2 ] || { sed -n '2,11p' "$0" | cut -c3-; exit 2; }
verb=$1; entry=$2; shift 2
if [ "$verb" = font ]; then
  weight=${1:-400}; out=${2:-$entry-$weight.ttf}
  # A client that names no browser is given plain TrueType, one file for each weight.
  url=$(curl -fsSL -A blotion --get --data-urlencode "family=$entry:wght@$weight" https://fonts.googleapis.com/css2 | grep -oE 'https://[^)]*\.ttf' | head -1) || true
  [ -n "$url" ] || die "Google Fonts has no $entry in weight $weight"
  curl -fsSL "$url" -o "$out"; echo "$out"; exit
fi
if [ "$verb" = emoji ]; then
  out=${1:-emoji.json}
  code=$(python3 -I -c 'import sys; print("_".join(f"{ord(c):x}" for c in sys.argv[1] if ord(c) != 0xfe0f))' "$entry")
  curl -fsSL "https://fonts.gstatic.com/s/e/notoemoji/latest/$code/lottie.json" -o "$out" || die "there is no animated $entry"
  echo "$out"; exit
fi
[ "$verb" != whisper ] || exec bash "$(dirname "$0")/tools/whisper.sh" "$entry" "$@"
root=$(cd "$(dirname "$0")" && pwd); bin=$root/out/bin/$entry; mkdir -p "$root/out/bin"
build() { (cd "$root" && blood build "$entry" -o "$bin.new" >&2) && mv -f "$bin.new" "$bin"; }
build || die "$entry doesn't build"
case $verb in
  render)
    out=${1:-}; [ -n "$out" ] || die "where to?"
    if [ "${out##*.}" = gif ]; then
      # GIF colours are picked from the whole video, so it goes through a lossless copy first.
      # --number-of-gif-loops 0 plays once, 1 twice. Without it the GIF goes on for ever.
      shift; loop=0; rest=(); own=1
      while [ $# -gt 0 ]; do
        case "$own$1" in
          1--) own=0; rest+=("$1") ;;
          1--number-of-gif-loops) loop=$2; shift; [ "$loop" -gt 0 ] || loop=-1 ;;
          1--number-of-gif-loops=*) loop=${1#*=}; [ "$loop" -gt 0 ] || loop=-1 ;;
          *) rest+=("$1") ;;
        esac; shift
      done
      set -- "${rest[@]}"; tmp=$(mktemp -d "$(dirname "$out")/.gif.XXXXXX"); trap 'rm -rf "$tmp"' EXIT
      "$bin" render "$tmp/a.mkv" --muted --codec ffv1 --pixel-format yuv444p "$@"
      ffmpeg -nostdin -v error -y -i "$tmp/a.mkv" -filter_complex "[0:v]split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a" -loop "$loop" "$out"; echo "$out"
    else exec "$bin" render "$@"; fi ;;
  benchmark)
    runs=3; [ "${1:-}" != --runs ] || { runs=$2; shift 2; }
    tmp=$(mktemp -d "$root/out/.bench.XXXXXX"); trap 'rm -rf "$tmp"' EXIT
    for i in $(seq "$runs"); do /usr/bin/time -f "run $i: %e s, %U s of CPU" "$bin" render "$tmp/a.mp4" "$@" >/dev/null; done ;;
  studio)
    stamp() { find "$root" -name '*.blood' -not -path '*/pkg/*' -not -path '*/.blood/*' -printf '%T@ %p\n' | sort | md5sum; }
    pid=; trap '[ -z "$pid" ] || kill "$pid" 2>/dev/null' EXIT; trap 'exit 0' INT TERM
    # The same key after every rebuild, so the open page finds its way back.
    key=$(head -c 12 /dev/urandom | od -An -tx1 | tr -d ' \n')
    BLOTION_KEY=$key "$bin" studio "$@" & pid=$!; seen=$(stamp)
    while sleep 0.5; do
      now=$(stamp); [ "$now" != "$seen" ] || continue
      seen=$now; if build; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; BLOTION_KEY=$key "$bin" studio "$@" & pid=$!; fi
    done ;;
  still|sequence|info) exec "$bin" "$verb" "$@" ;;
  *) die "unknown command $verb" ;;
esac
