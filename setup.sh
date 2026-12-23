#!/usr/bin/env bash
# setup.sh [react]: gets a Debian 13 (or Ubuntu 24.04) x86-64 machine ready to build and run Blotion. Safe to run again.
# With `react` it also fetches what React projects need: Node, esbuild, React, and the QuickJS-ng engine. All but Node are MIT, and so is most of Node.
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
if [ "${1:-}" = react ]; then
  js=0.18.0; sum=6c05066a6b62b483e2ba0f83d7a16688c6958182b214bfd693529434cef84a9e; q=$here/react/quickjs
  command -v node >/dev/null && [ "$(node -p 'process.versions.node.split(".")[0]')" -ge 20 ] || sudo apt-get install -y -qq nodejs npm >/dev/null
  sudo apt-get install -y -qq unzip fontconfig libegl-dev libgles-dev libegl1 libgles2 libgl1-mesa-dri >/dev/null
  if [ "$(cat "$q/.version" 2>/dev/null)" != "$js" ]; then
    z=$(mktemp -d)
    curl -fsSL "https://github.com/quickjs-ng/quickjs/releases/download/v$js/quickjs-amalgam.zip" -o "$z/q.zip"
    echo "$sum  $z/q.zip" | sha256sum -c --quiet
    rm -rf "$q"; mkdir -p "$q"; unzip -q -j "$z/q.zip" -d "$q"
    curl -fsSL "https://raw.githubusercontent.com/quickjs-ng/quickjs/v$js/LICENSE" -o "$q/LICENSE"; echo "$js" > "$q/.version"; rm -rf "$z"
  fi
  (cd "$here/react/tools" && npm ci --silent --no-audit --no-fund)
  [ -s "$here/react/tools/fonts.json" ] || curl -fsSL https://fonts.google.com/metadata/fonts | node -e 'let s="";process.stdin.on("data",(d)=>s+=d).on("end",()=>console.log(JSON.stringify(JSON.parse(s.slice(s.indexOf("{"))).familyMetadataList.map((f)=>f.family))))' > "$here/react/tools/fonts.json" || rm -f "$here/react/tools/fonts.json"
fi
echo "Ready. Add Blood to your PATH:  export PATH=\"\$HOME/.blood/bin:\$PATH\""
