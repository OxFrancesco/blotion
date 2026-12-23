#!/usr/bin/env bash
# prepare.sh: sets a clean Debian 13 machine up for the benchmark, and notes how long each side takes to install and build. Needs Node 22 or newer.
set -euo pipefail
cd "$(dirname "$0")/../.."; export PATH=$HOME/.blood/bin:$PATH; o=${OUT:-out/duel}; mkdir -p "$o"; log=$o/setup.txt; : > "$log"
t() { local n=$1 s; shift; s=$(date +%s.%N); "$@" > "$o/last.log" 2>&1 || { tail -20 "$o/last.log"; exit 1; }; awk -v n="$n" -v a="$s" -v b="$(date +%s.%N)" 'BEGIN { printf "%-44s %.1f s\n", n, b - a }' | tee -a "$log"; }
t "Blotion: setup.sh, compiler and libraries" ./setup.sh
[ -f out/clips/s9.png ] || t "test pictures and clips" bash bench/clips.sh out/clips
build() { for p in titles page mix; do blood build $p.main -o out/$p; done; blood build duel.main -o out/duel-scenes; }
t "Blotion: building all four programs" build
cd bench/remotion; mkdir -p public; cp ../../out/clips/* public/; o=../../$o log=../../$log
t "Remotion: npm install" npm install --no-audit --no-fund
t "Remotion: its Chrome" npx remotion browser ensure
t "Remotion: bundling" npx remotion bundle src/index.jsx --out-dir=bundle
{ lscpu | grep -E 'Model name|^CPU\(s\)'; free -m | sed -n 2p; uname -r; node --version; blood --version 2>/dev/null | head -1; ffmpeg -version | head -1; du -sh node_modules | sed 's/$/ of Remotion on disk/'; du -shc ../../out/titles ../../out/page ../../out/mix ../../out/duel-scenes | tail -1 | sed 's/$/ of Blotion programs/'; } | tee -a "$log"
