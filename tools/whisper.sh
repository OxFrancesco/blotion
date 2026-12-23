#!/usr/bin/env bash
# whisper.sh SOUND [OUT.json] [MODEL]: writes down what's said, word by word, as captions Blotion reads.
# Builds whisper.cpp (MIT) in out/whisper.cpp the first time. LANGUAGE_CODE=it helps it along; it guesses otherwise.
set -euo pipefail
die() { echo "blotion: $*" >&2; exit 1; }
in=${1:?which sound file?}; out=${2:-${in%.*}.json}; model=${3:-base.en}
w=${WHISPER:-$(cd "$(dirname "$0")/.." && pwd)/out/whisper.cpp}
[ -f "$in" ] || die "there is no $in"
if [ ! -x "$w/build/bin/whisper-cli" ]; then
  command -v cmake >/dev/null || die "whisper needs cmake: sudo apt-get install cmake"
  [ -d "$w" ] || git clone -q --depth 1 --branch v1.8.2 https://github.com/ggml-org/whisper.cpp "$w" >&2
  { cmake -S "$w" -B "$w/build" -DCMAKE_BUILD_TYPE=Release -DWHISPER_BUILD_TESTS=OFF && cmake --build "$w/build" -j "$(nproc)" --target whisper-cli; } >/dev/null 2>&1 || die "whisper.cpp doesn't build"
fi
[ -f "$w/models/ggml-$model.bin" ] || bash "$w/models/download-ggml-model.sh" "$model" >/dev/null 2>&1 || die "there is no model called $model"
tmp=$(mktemp -d "$(dirname "$out")/.whisper.XXXXXX"); trap 'rm -rf "$tmp"' EXIT
ffmpeg -nostdin -v error -y -i "$in" -ar 16000 -ac 1 "$tmp/a.wav"
"$w/build/bin/whisper-cli" -m "$w/models/ggml-$model.bin" -f "$tmp/a.wav" -l "${LANGUAGE_CODE:-auto}" -ml 1 -sow -oj -of "$tmp/a" -np >/dev/null 2>&1 || die "whisper could not read $in"
python3 -I - "$tmp/a.json" "$out" <<'P'
import json, sys
words = [t for t in json.load(open(sys.argv[1], encoding="utf-8", errors="replace"))["transcription"] if t["text"].strip()]
json.dump([{"text": t["text"], "startMs": t["offsets"]["from"], "endMs": t["offsets"]["to"], "timestampMs": (t["offsets"]["from"] + t["offsets"]["to"]) // 2, "confidence": None} for t in words], open(sys.argv[2], "w"), ensure_ascii=False)
P
echo "$out"
