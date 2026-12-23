#!/usr/bin/env python3
"""graphic.py OUT_DIR RUNS.jsonl...: the race and the memory chart of the README, light and dark, straight from the measurements.

The bars grow at the pace the renders really had, four times faster. Every number is the middle of all good renders.
Remotion's side is whichever of its two setups was faster for that video."""
import json, statistics, sys, collections
out, files = sys.argv[1], sys.argv[2:]
NAMES = [("titles", "Titles"), ("page", "Web page"), ("dots", "1,200 dots"), ("credits", "Credits"), ("slides", "Slides"), ("footage", "Footage"), ("effects", "Effects"), ("mix", "Mixed")]
d = collections.defaultdict(list)
for f in files:
    for l in open(f):
        r = json.loads(l)
        if r["ok"]: d[r["scene"], r["side"]].append(r)
mid = lambda s, side, k: statistics.median(r[k] for r in d[s, side])
rows = []
for s, name in NAMES:
    if not d[s, "blotion"]: continue
    b = min(("remotion", "remotion-best"), key=lambda x: mid(s, x, "seconds"))
    rows.append((name, mid(s, "blotion", "seconds"), mid(s, b, "seconds"), mid(s, "blotion", "held") / 2**30, mid(s, b, "held") / 2**30))
rows.sort(key=lambda r: r[2] / r[1], reverse=True)
W, ROW, TOP = 880, 54, 96
H = TOP + ROW * len(rows) + 16
LEFT, TW, MX, MW = 104, 330, 560, 236       # names, time bars, start of memory, memory bars
tmax, mmax = max(r[2] for r in rows), max(r[4] for r in rows)
PACE, HOLD = 4.0, 9.0
total = tmax / PACE + HOLD
sec = lambda v: f"{v:.1f} s"
gb = lambda v: f"{v:.1f} GB" if v >= 1 else f"{v * 1024:.0f} MB"

def svg(ink, soft, red, grey, line):
    css, body = [], []
    def grow(i, side, seconds):
        e = seconds / PACE / total * 100
        css.append(f"@keyframes g{i}{side}{{0%{{transform:scaleX(0)}}{e:.3f}%,100%{{transform:scaleX(1)}}}}@keyframes n{i}{side}{{0%,{e:.3f}%{{opacity:0}}{min(e + 1.2, 99):.3f}%,100%{{opacity:1}}}}")
        css.append(f".g{i}{side}{{animation:g{i}{side} {total:.2f}s linear infinite}}.n{i}{side}{{animation:n{i}{side} {total:.2f}s linear infinite}}")
    def bar(x, y, w, colour, cls):
        w = max(w, 3); r = min(4, w / 2)
        return f'<path class="b {cls}" style="transform-origin:{x}px 0" fill="{colour}" d="M{x} {y}h{w - r:.1f}a{r} {r} 0 0 1 {r} {r}v{14 - 2 * r}a{r} {r} 0 0 1 -{r} {r}h-{w - r:.1f}z"/>'
    for i, (name, a, b, ma, mb) in enumerate(rows):
        y = TOP + i * ROW
        grow(i, "a", a); grow(i, "b", b)
        ta, tb = a / tmax * TW, b / tmax * TW
        body.append(f'<text x="{LEFT - 14}" y="{y + 21}" text-anchor="end" class="t">{name}</text>')
        body.append(bar(LEFT, y, ta, red, f"g{i}a")); body.append(bar(LEFT, y + 16, tb, grey, f"g{i}b"))
        body.append(f'<text x="{LEFT + max(ta, 3) + 8:.1f}" y="{y + 12}" class="v n{i}a"><tspan class="s">{sec(a)}</tspan>  {b / a:.1f}× faster</text>')
        body.append(f'<text x="{LEFT + tb + 8:.1f}" y="{y + 28}" class="v q n{i}b">{sec(b)}</text>')
        xa, xb = ma / mmax * MW, mb / mmax * MW
        body.append(bar(MX, y, xa, red, f"g{i}a")); body.append(bar(MX, y + 16, xb, grey, f"g{i}b"))
        body.append(f'<text x="{MX + max(xa, 3) + 8:.1f}" y="{y + 12}" class="v s n{i}a">{gb(ma)}</text><text x="{MX + xb + 8:.1f}" y="{y + 28}" class="v q n{i}b">{gb(mb)}</text>')
    head = (f'<text x="{LEFT}" y="22" class="h">Time to render</text><text x="{MX}" y="22" class="h">Memory it needs</text>'
            f'<rect x="{LEFT}" y="42" width="12" height="12" rx="3" fill="{red}"/><text x="{LEFT + 19}" y="53" class="t">Blotion</text><rect x="{LEFT + 92}" y="42" width="12" height="12" rx="3" fill="{grey}"/><text x="{LEFT + 111}" y="53" class="t">Remotion</text>'
            f'<path d="M{LEFT} {TOP - 12}V{H - 16}M{MX} {TOP - 12}V{H - 16}" stroke="{line}"/>')
    words = "; ".join(f"{n}: Blotion {sec(a)} and {gb(ma)}, Remotion {sec(b)} and {gb(mb)}" for n, a, b, ma, mb in rows)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="{words}"><style>'
            f'text{{font-family:ui-sans-serif,-apple-system,"Segoe UI",Inter,Helvetica,Arial,sans-serif;fill:{ink}}}.h{{font-size:19px;font-weight:650}}.t{{font-size:14.5px}}.v{{font-size:13.5px;fill:{ink}}}.s{{font-weight:650}}.q{{fill:{soft}}}'
            + "".join(css) + "@media (prefers-reduced-motion:reduce){.b,.v{animation:none!important}}</style>" + head + "".join(body) + "</svg>\n")

open(f"{out}/race-light.svg", "w").write(svg("#1f2328", "#59636e", "#ec4647", "#a3a29c", "#d1d9e0"))
open(f"{out}/race-dark.svg", "w").write(svg("#f0f6fc", "#9198a1", "#eb6263", "#77766f", "#3d444d"))
n = min(len(d[s, x]) for s, _ in NAMES if d[s, "blotion"] for x in ("blotion", "remotion", "remotion-best"))
print(f"at least {n} renders each, one round of the animation lasts {total:.1f} s")
print("| Video | Blotion | Remotion | Faster | Blotion's memory | Remotion's memory | Less |\n|---|---|---|---|---|---|---|")
for name, a, b, ma, mb in rows: print(f"| {name} | {sec(a)} | {sec(b)} | {b / a:.1f}× | {gb(ma)} | {gb(mb)} | {mb / ma:.1f}× |")
