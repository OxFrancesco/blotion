#!/usr/bin/env bash
# match.sh [FILE.json...]: draws five moments of each Lottie with lottie-web and with Blotion and scores how alike they are (SSIM), worst first. 1 is identical.
# Without files it takes the ones beside this script. Pictures land in out/lottie: r/ is lottie-web, b/ is Blotion, sheet.png the worst eight with lottie-web on top.
# WEB is a folder where `npm install lottie-web puppeteer-core` has run, CHROME a headless Chrome. `blood build lottiematch.main -o out/lottiematch` comes first.
# OUT is another folder for the pictures, so that two runs can go side by side. FRAMES is how many moments to take. TIME=1 also measures how long reading and drawing take.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); root=$(cd "$here/../.." && pwd); web=${WEB:-$HOME/lottie-oracle}; o=${OUT:-$root/out/lottie}; rm -rf "$o/b"; mkdir -p "$o/r"
chrome=${CHROME:-$(ls -d "$HOME"/oracle/node_modules/.remotion/chrome-headless-shell/*/linux64/*/chrome-headless-shell | head -1)}
[ $# -gt 0 ] || set -- "$here"/*.json
python3 -I - "$o" "${FRAMES:-5}" "$@" <<'P'
import hashlib, json, os, subprocess, sys
o, count = sys.argv[1], int(sys.argv[2]); items, jobs, names = [], [], []
for f in sys.argv[3:]:
    f = os.path.realpath(f); raw = open(f, "rb").read(); d = json.loads(raw); n = int(d["op"] - d["ip"]); name = os.path.splitext(os.path.basename(f))[0]
    frames = sorted({round(k * (n - 1) / max(count - 1, 1)) for k in range(count)}); fams = {x["fFamily"] for x in d.get("fonts", {}).get("list", [])} if not d.get("chars") else ()
    fonts = [[x, subprocess.run(["fc-match", "-f", "%{file}", x], capture_output=True, text=True).stdout] for x in sorted(fams)]
    items.append({"file": f, "frames": frames, "fonts": fonts}); key = hashlib.sha1(raw).hexdigest()[:10]
    for x in frames:
        # lottie-web's pictures don't change, so each is made once.
        p = f"{name}-{x}-{key}.png"; names.append((name, x, p))
        if not os.path.exists(f"{o}/r/{p}"): jobs.append({"file": f, "frame": x, "out": p})
json.dump(items, open(o + "/list.json", "w")); json.dump(jobs, open(o + "/jobs.json", "w"))
open(o + "/names", "w").write("".join(f"{i} {n} {x} {p}\n" for i, (n, x, p) in enumerate(names)))
P
[ "$(cat "$o/jobs.json")" = "[]" ] || (cd "$web" && node "$here/web.mjs" "$o/jobs.json" "$o/r" "$chrome")
"$root/out/lottiematch" sequence "$o/b" --transparent -- "$o/list.json" >/dev/null
export o; one() { ffmpeg -nostdin -v info -f lavfi -i color=gray:s=500x500 -i "$o/r/$4" -i "$o/b/$(printf %06d "$1").png" -filter_complex "[0]split[g][h];[g][1]overlay=shortest=1:format=auto,format=yuv420p,trim=end_frame=1[a];[h][2]overlay=shortest=1:format=auto,format=yuv420p,trim=end_frame=1[b];[a][b]ssim" -f null - 2>&1 | awk -v n="$2" -v x="$3" -v r="$4" -v b="$(printf %06d "$1")" '/SSIM/ {for (i=1;i<=NF;i++) if ($i ~ /^All:/) s=substr($i,5)} END {printf "%.4f %s %s %s %s\n", s, n, x, r, b}'; }; export -f one
xargs -P 8 -L 1 bash -c 'one "$@"' _ < "$o/names" | sort -n > "$o/scores"
awk '{t[$2]+=$1; c[$2]++; if (!($2 in m) || $1 < m[$2]) {m[$2]=$1; w[$2]=$3}; s+=$1; n++; if ($1>=.98) g++} END {for (k in t) printf "%.4f mean, %.4f worst (frame %s)  %s\n", t[k]/c[k], m[k], w[k], k | "sort -n"; close("sort -n"); printf "%d of %d moments at .98 or better, mean %.4f\n", g, n, s/n}' "$o/scores"
in=(); f=; a=; b=; i=0; while read -r _ _ _ r n; do in+=(-i "$o/r/$r" -i "$o/b/$n.png"); f+="[$((i*2)):v]scale=320:-1,format=rgba[a$i];[$((i*2+1)):v]scale=320:-1,format=rgba[b$i];"; a+="[a$i]"; b+="[b$i]"; i=$((i+1)); done < <(head -8 "$o/scores")
[ "$i" -lt 2 ] || ffmpeg -nostdin -v error -y "${in[@]}" -filter_complex "color=gray:s=$((i*320))x640[g];$f${a}hstack=$i[u];${b}hstack=$i[d];[u][d]vstack[s];[g][s]overlay=shortest=1" -frames:v 1 "$o/sheet.png"
[ -z "${TIME:-}" ] || "$root/out/lottiematch" info -- "$o/list.json"
