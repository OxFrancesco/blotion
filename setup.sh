#!/usr/bin/env bash
# setup.sh: gets a Debian 13 x86-64 machine ready to build and run Blotion. Safe to run again.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); blood=0.0.19; export DEBIAN_FRONTEND=noninteractive
sudo apt-get update -qq
sudo apt-get install -y -qq git curl ffmpeg time clang-19 lld-19 fonts-dejavu-core fonts-lmodern fonts-inter fonts-jetbrains-mono libavcodec-dev libavformat-dev libavfilter-dev libswscale-dev libswresample-dev libfreetype-dev libharfbuzz-dev libwebpdemux2 >/dev/null
if [ "$(cat "$here/pkg/.version" 2>/dev/null)" != "$blood" ] || ! [ -d "$here/pkg/svg" ] || ! [ -x "$HOME/.blood/toolchains/v$blood/blood" ]; then
  tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
  git -c advice.detachedHead=false clone -q --depth 1 --branch "v$blood" https://github.com/anomalyco/blood "$tmp/blood"
  sh "$tmp/blood/tools/install/install.sh" --version "$blood" | grep -v '^$'
  # Blood's own packages, from the same version.
  rm -rf "$here/pkg"; mkdir -p "$here/pkg"; for p in svg xml color image noise verify; do cp -r "$tmp/blood/pkg/$p" "$here/pkg/"; done; echo "$blood" > "$here/pkg/.version"
fi
echo "Ready. Add Blood to your PATH:  export PATH=\"\$HOME/.blood/bin:\$PATH\""
