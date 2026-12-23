#!/usr/bin/env bash
# blotion render PROGRAM OUT.mp4 [--jobs N] [--audio FILE] [--crf N] [--preset NAME] [--frames A-B] [-- PROGRAM'S OWN ARGUMENTS]
# Asks the program what its video looks like, splits it into short stretches, renders them on every core and joins them.
set -euo pipefail
die() { echo "blotion: $*" >&2; exit 1; }
[ "${1:-}" = render ] && [ $# -ge 3 ] || { sed -n '2,3p' "$0" | cut -c3-; exit 2; }
prog=$(realpath "$2"); out=$3; shift 3
jobs=$(( ($(nproc) * 5 + 7) / 8 )); audio=; crf=14; preset=veryfast; first=0; last=
while [ $# -gt 0 ]; do case $1 in
  --jobs) jobs=$2; shift 2;; --audio) audio=$2; shift 2;; --crf) crf=$2; shift 2;; --preset) preset=$2; shift 2;;
  --frames) first=${2%-*}; last=$(( ${2#*-} + 1 )); shift 2;; --) shift; break;; *) die "unknown option $1";; esac; done
[ -x "$prog" ] || die "$prog is not a program"
work=$(mktemp -d "${TMPDIR:-/tmp}/blotion.XXXXXX"); trap 'rm -rf "$work"' EXIT
"$prog" info "$@" > "$work/info" || die "the program could not describe its video"
IFS=$'\t' read -r _ W H FPS < "$work/info"
# Graphics split every two seconds, to keep every core busy to the end. Footage stays whole up to about eight:
# phones write a keyframe every ten seconds, so jumping into the middle costs more than it saves.
awk -F'\t' -v OFS='\t' -v size=$((FPS * 2)) -v first="$first" -v last="${last:-999999999}" -v fps="$FPS" '$1 == "segment" {
  a = $2 < first ? first : $2; z = $3 > last ? last : $3; if (z <= a) next; n = z - a; len = (NF > 3) ? size * 4 : size; parts = int((n + len / 2) / len); if (parts < 1) parts = 1
  for (i = 0; i < parts; i++) { f = a + int(n * i / parts); t = a + int(n * (i + 1) / parts); print t - f, f, t, ((NF > 3) ? int(($4 + (f - $2) / fps) * fps + .5) : -1), ((NF > 3) ? $5 : "-") } }' "$work/info" | sort -rn > "$work/plan"
[ -s "$work/plan" ] || die "no frames to render"
export prog W H FPS work crf preset
stretch() {
  local from=$2 to=$3 start=$4 clip=$5; shift 5; local part; part=$work/$(printf %09d "$from").mp4
  # The input is tagged too: without tags ffmpeg converts every picture to what it already is.
  encode() { ffmpeg -v error -y -f rawvideo -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -pix_fmt yuv420p -s "${W}x$H" -r "$FPS" -i - -c:v libx264 -crf "$crf" -preset "$preset" -threads 2 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv "$part"; }
  if [ "$start" -ge 0 ]; then
    # Seek half a second early, so the picture on screen at the cut is decoded even when the file skipped one.
    local lead=$(( start < FPS / 2 ? start : FPS / 2 ))
    ffmpeg -v error -threads 2 -ss "$(awk "BEGIN { printf \"%.6f\", ($start - $lead) / $FPS }")" -i "$clip" -an -vf "fps=$FPS:start_time=0,trim=start_frame=$lead,tpad=stop_mode=clone:stop_duration=2,format=yuv420p" -fps_mode passthrough -f rawvideo - 2>"$work/$from.log" | "$prog" draw "$from" "$to" "$@" | encode
    # The decoder is cut off on purpose once there are enough pictures, so only the other two count.
    local st=("${PIPESTATUS[@]}"); [ "${st[1]}${st[2]}" = 00 ] || { cat "$work/$from.log" >&2; return 255; }
  else "$prog" draw "$from" "$to" "$@" < /dev/null | encode; local st=("${PIPESTATUS[@]}"); [ "${st[0]}${st[1]}" = 00 ] || return 255; fi
}
export -f stretch
extra=(); for a in "$@"; do extra+=("$(printf %q "$a")"); done; export EXTRA="${extra[*]:-}"
tr '\n' '\0' < "$work/plan" | xargs -0 -P "$jobs" -I{} bash -c 'IFS=$'"'\t'"' read -r a b c d e <<< "$1"; eval "stretch \"\$a\" \"\$b\" \"\$c\" \"\$d\" \"\$e\" $EXTRA"' _ {} || die "a stretch failed"
for f in "$work"/*.mp4; do echo "file '$f'"; done > "$work/list"
sound=(); [ -z "$audio" ] || sound=(-i "$audio" -map 0:v -map 1:a -shortest)
ffmpeg -v error -y -f concat -safe 0 -i "$work/list" "${sound[@]}" -c copy -movflags +faststart "$out"
want=$(awk -F'\t' '{ n += $1 } END { print n }' "$work/plan"); got=$(ffprobe -v error -select_streams v -count_packets -show_entries stream=nb_read_packets -of csv=p=0 "$out")
[ -n "$audio" ] || [ "$got" = "$want" ] || die "$out has $got frames, not $want"
echo "$out: $got frames, ${W}x$H at $FPS"
