#!/usr/bin/env bash
# match.sh CASES.json [ID...]: draws the cases with Remotion and with Blotion and scores how alike they are, worst first. 1 is identical.
# A case in html, css, text, layout, paint, svg, motion, tailwind or more is a page; "t" is the second its animations are at.
# Pictures land in out/match: r/ID.png, b/ID.png and, for the worst eight, sheet.png with Remotion on top.
# REMOTION is a folder set up from bench/match/remotion: npm install, node list.mjs, npx remotion bundle src/index.jsx --out-dir=bundle. Its public/ holds a.png, b.png and c.png and, for html.json, sans.ttf (Inter with all its weights) and emoji.ttf (Noto Color Emoji).
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd); cases=$(realpath "$1"); shift; rem=${REMOTION:-$HOME/oracle}; o=${OUT:-$root/out/match}; rm -rf "$o/b"; mkdir -p "$o/r"
python3 -I - "$cases" "$o" "$@" <<'P'
import hashlib, json, os, sys
cases = json.load(open(sys.argv[1])); only = set(sys.argv[3:]); o = sys.argv[2]
if only: cases = [c for c in cases if c["id"] in only]
json.dump(cases, open(o + "/cases.json", "w"))
jobs = []
for c in cases:
    # Remotion's pictures don't change, so each is made once.
    key = hashlib.sha1(json.dumps(c, sort_keys=True).encode()).hexdigest(); mark = f"{o}/r/{c['id']}.key"
    if os.path.exists(mark) and open(mark).read() == key: continue
    if "html" in c: jobs.append({"id": c["id"], "comp": "html", "props": {"html": c["html"], "time": c.get("t", 0)}, "key": key})
    elif "at" in c: jobs.append({"id": c["id"], "comp": "tr", "frame": 10 + round(c["at"] * 20), "props": {"name": c["name"], "options": c.get("options", {})}, "key": key})
    else: jobs.append({"id": c["id"], "comp": "fx", "props": {"name": c["name"], "options": c.get("options", {}), "src": c.get("src", "a.png")}, "key": key})
json.dump(jobs, open(o + "/jobs.json", "w"))
P
if [ "$(cat "$o/jobs.json")" != "[]" ]; then (cd "$rem" && node shot.mjs "$o/jobs.json" "$o/r"); python3 -I -c 'import json,os,sys; [open(f"{sys.argv[1]}/r/{j["id"]}.key","w").write(j["key"]) for j in json.load(open(sys.argv[1]+"/jobs.json")) if os.path.exists(f"{sys.argv[1]}/r/{j["id"]}.png")]' "$o"; fi
"$root/out/matching" sequence "$o/b" --transparent -- "$o/cases.json" "$rem/public" >/dev/null
export o; one() { local n=$1 id=$2; ffmpeg -nostdin -v info -f lavfi -i color=gray:s=640x360 -i "$o/r/$id.png" -i "$o/b/$(printf %06d "$n").png" -filter_complex "[0]split[g][h];[g][1]overlay=shortest=1:format=auto,format=yuv420p,trim=end_frame=1,split[a][c];[h][2]overlay=shortest=1:format=auto,format=yuv420p,trim=end_frame=1,split[b][d];[a][b]ssim[x];[c][d]psnr[y]" -map "[x]" -f null - -map "[y]" -f null - 2>&1 | awk -v id="$id" -v n="$n" '/SSIM/ {for (i=1;i<=NF;i++) if ($i ~ /^All:/) s=substr($i,5)} /PSNR/ {for (i=1;i<=NF;i++) if ($i ~ /^average:/) p=substr($i,9)} END {printf "%.4f %5s %s %06d\n", s, p, id, n}'; }; export -f one
python3 -I -c 'import json,sys; [print(i, c["id"]) for i, c in enumerate(json.load(open(sys.argv[1])))]' "$o/cases.json" | xargs -P 8 -L 1 bash -c 'one "$@"' _ | sort -n > "$o/scores"
awk '{print $1, "psnr", $2, $3; t += $1; n++; if ($1 >= .98) g++} END {printf "mean %.4f, %d of %d at .98 or better\n", t / n, g, n}' "$o/scores"
in=(); f=; a=; b=; i=0; while read -r _ _ id n; do in+=(-i "$o/r/$id.png" -i "$o/b/$n.png"); f+="[$((i*2)):v]scale=320:-1,format=rgba[a$i];[$((i*2+1)):v]scale=320:-1,format=rgba[b$i];"; a+="[a$i]"; b+="[b$i]"; i=$((i+1)); done < <(head -8 "$o/scores")
[ "$i" -lt 2 ] || ffmpeg -nostdin -v error -y "${in[@]}" -filter_complex "$f${a}hstack=$i[u];${b}hstack=$i[d];[u][d]vstack" -frames:v 1 "$o/sheet.png"
