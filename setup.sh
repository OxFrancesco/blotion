#!/usr/bin/env bash
# setup.sh: gets a Debian 13 or Ubuntu 24.04 x86-64 machine ready to build and run Blotion. Safe to run again.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); blood=0.0.19; export DEBIAN_FRONTEND=noninteractive
sudo apt-get update -qq
sudo apt-get install -y -qq git curl unzip ffmpeg clang-19 lld-19 mesa-vulkan-drivers fonts-dejavu-core libwayland-dev libxcb1-dev libxcb-xkb-dev libxcb-randr0-dev libxkbcommon-dev libxkbcommon-x11-dev libfreetype-dev libharfbuzz-dev libfontconfig-dev >/dev/null
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
if ! [ -e /usr/local/lib/libwgpu_native.so ]; then
  ( cd "$tmp"; curl -fsSLO https://github.com/gfx-rs/wgpu-native/releases/download/v29.0.1.1/wgpu-linux-x86_64-release.zip
    echo "95a4d90c071005a98d03eab348beaa6b07e16eb00d1dcdb9f8348f75eb97ec5a  wgpu-linux-x86_64-release.zip" | sha256sum -c --quiet
    unzip -q wgpu-linux-x86_64-release.zip; sudo cp lib/libwgpu_native.so /usr/local/lib/; sudo cp -r include/* /usr/local/include/; sudo ldconfig )
fi
if [ "$(cat "$here/pkg/.version" 2>/dev/null)" != "$blood" ] || ! [ -x "$HOME/.blood/toolchains/v$blood/blood" ]; then
  git -c advice.detachedHead=false clone -q --depth 1 --branch "v$blood" https://github.com/anomalyco/blood "$tmp/blood"
  sh "$tmp/blood/tools/install/install.sh" --version "$blood" | grep -v '^$'
  # On Linux, Blood 0.0.19 can't build its own `ui` as a downloaded package, so it comes from source. These only work from pkg/.
  rm -rf "$here/pkg"; mkdir -p "$here/pkg"; for p in abi motion ui verify; do cp -r "$tmp/blood/pkg/$p" "$here/pkg/"; done; echo "$blood" > "$here/pkg/.version"
fi
echo "Ready. Add Blood to your PATH:  export PATH=\"\$HOME/.blood/bin:\$PATH\""
