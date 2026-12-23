#!/usr/bin/env python3
"""Turns a line drawing into chalk strokes: thins its lines to their middle, joins them into long strokes and puts them in the order
a hand would draw them. `ChalkDrawing.load` reads the result.

    python3 trace.py drawing.png out.json [--groups groups.json] [--level 0.3] [--board] [--size 1600] [--least 10] [--preview out.png]

White on black is expected. `--dark` is for black on white, `--board` for a photo of a drawing on an uneven board.
Groups are drawn one after another: {"woman": [x0, y0, x1, y1], ...}, as parts of the width and height, 0 to 1. A stroke belongs to
the first box that holds its middle, and a list of points instead of four numbers is a polygon.

Needs numpy, scipy, scikit-image and pillow.
"""
import argparse, json, math
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from skimage.morphology import skeletonize, remove_small_objects
from skimage.filters import apply_hysteresis_threshold

AROUND = [(-1, 0), (0, 1), (1, 0), (0, -1), (-1, -1), (-1, 1), (1, 1), (1, -1)]


def read(path, size, dark, board):
    im = Image.open(path).convert("L")
    k = size / max(im.size)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    a = np.asarray(im, np.float32) / 255
    if dark: a = 1 - a
    if board: a = a - nd.gaussian_filter(nd.median_filter(a, 9), size / 160)
    lo, hi = np.percentile(a, 40), np.percentile(a, 99.7)
    return np.clip((a - lo) / max(hi - lo, 1e-6), 0, 1)


def paths(sk):
    """The thinned picture as paths between ends and crossings."""
    h, w = sk.shape
    on = set(zip(*np.nonzero(sk)))
    def near(p):
        out = []
        for d, (y, x) in enumerate(AROUND):
            q = (p[0] + y, p[1] + x)
            if q not in on: continue
            # A corner step counts only where no straight steps lead there.
            if d >= 4 and ((p[0] + y, p[1]) in on or (p[0], p[1] + x) in on): continue
            out.append(q)
        return out
    links = {p: near(p) for p in on}
    knots = {p for p in on if len(links[p]) != 2}
    seen, out = set(), []
    for p in sorted(knots):
        for q in links[p]:
            if (p, q) in seen: continue
            way = [p, q]; seen.add((p, q))
            while way[-1] not in knots:
                n = [r for r in links[way[-1]] if r != way[-2]]
                if not n: break
                way.append(n[0])
            seen.add((way[-1], way[-2]))
            out.append(way)
    used = {p for w_ in out for p in w_}
    for p in sorted(on - used):
        if p in used or not links[p]: continue
        way = [p, links[p][0]]
        while way[-1] != p:
            n = [r for r in links[way[-1]] if r != way[-2]]
            if not n: break
            way.append(n[0])
        used.update(way); out.append(way)
    return out, knots, links


def heading(p, end, n=9):
    """The way a path leaves through its end."""
    q = p if end else p[::-1]
    a, b = np.array(q[-1], float), np.array(q[max(0, len(q) - 1 - n)], float)
    d = a - b
    return d / (np.linalg.norm(d) + 1e-9)


def join(parts, knots, reach):
    """Joins paths where they go on nearly straight, first at crossings, then over small gaps."""
    parts = [list(p) for p in parts]
    for gap in (3.0, reach):
        best = []
        ends = [(i, e, np.array(p[-1] if e else p[0], float), heading(p, e)) for i, p in enumerate(parts) for e in (0, 1)]
        if not ends: break
        from scipy.spatial import cKDTree
        tree = cKDTree([e[2] for e in ends])
        for a, b in tree.query_pairs(gap):
            i, ei, pi, hi = ends[a]; j, ej, pj, hj = ends[b]
            if i == j: continue
            turn = math.degrees(math.acos(max(-1, min(1, -float(hi @ hj)))))
            far = float(np.linalg.norm(pi - pj))
            if far > 3:
                way = (pj - pi) / far
                off = max(math.degrees(math.acos(max(-1, min(1, float(hi @ way))))), math.degrees(math.acos(max(-1, min(1, -float(hj @ way))))))
                if off > 35 or min(len(parts[i]), len(parts[j])) < 6: continue
            if turn < (62 if far <= 3 else 40): best.append((turn + far * 2, a, b))
        best.sort()
        taken, mate = set(), {}
        for _, a, b in best:
            if a in taken or b in taken: continue
            taken |= {a, b}; mate[a] = b; mate[b] = a
        done, out = set(), []
        for i in range(len(parts)):
            if i in done: continue
            # Walk back to the start of the chain, then forward through it.
            at, side, ring = i, 0, {i}
            while mate.get(at * 2 + side) is not None:
                n = mate[at * 2 + side]
                if n // 2 in ring: break
                at, side = n // 2, 1 - n % 2; ring.add(at)
            chain, went = [], set()
            while at not in went:
                went.add(at); done.add(at)
                p = parts[at] if side == 0 else parts[at][::-1]
                chain += p
                n = mate.get(at * 2 + (1 - side))
                if n is None: break
                at, side = n // 2, n % 2
            out.append(chain)
        parts = out
    return parts


def smooth(p, wide, force, k):
    a = np.array(p, float)
    keep = np.r_[True, np.abs(np.diff(a, axis=0)).sum(1) > 0]
    a = a[keep]
    y, x = a[:, 0].astype(int), a[:, 1].astype(int)
    r, f = wide[y, x], force[y, x]
    if len(a) > 4:
        closed = np.linalg.norm(a[0] - a[-1]) < 2 and len(a) > 20
        s = min(k, len(a) / 8)
        m = "wrap" if closed else "nearest"
        ends = a[0].copy(), a[-1].copy()
        a = nd.gaussian_filter1d(a, s, axis=0, mode=m)
        if not closed:
            # The ends stay where the line really ends.
            t = np.exp(-np.arange(len(a)) / (2 * s))[:, None]
            a = a + (ends[0] - a[0]) * t + (ends[1] - a[-1]) * t[::-1]
        r, f = nd.gaussian_filter1d(r, 4), nd.gaussian_filter1d(f, 4)
    step = np.r_[0, np.cumsum(np.linalg.norm(np.diff(a, axis=0), axis=1))]
    n = max(2, int(step[-1] / 3) + 1)
    at = np.linspace(0, step[-1], n)
    return np.stack([np.interp(at, step, a[:, 1]), np.interp(at, step, a[:, 0]), np.interp(at, step, r) * 2, np.interp(at, step, f)], 1), step[-1]


def inside(box, x, y):
    if len(box) == 4 and not isinstance(box[0], (list, tuple)): return box[0] <= x <= box[2] and box[1] <= y <= box[3]
    hit, j = False, len(box) - 1
    for i in range(len(box)):
        (xi, yi), (xj, yj) = box[i], box[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi: hit = not hit
        j = i
    return hit


def order(strokes, size):
    """Big outlines first, from the top down, then what's small. Always goes on near where the chalk is."""
    left, out, pen = list(range(len(strokes))), [], None
    longest = max(s[1] for s in strokes)
    while left:
        best = None
        for i in left:
            p, n = strokes[i]
            rank = -0.55 * min(1, n / (longest * 0.35)) + 0.35 * p[:, 1].min() / size
            for flip in (False, True):
                q = p[-1] if flip else p[0]
                far = 0 if pen is None else math.hypot(q[0] - pen[0], q[1] - pen[1]) / size
                # A hand prefers to pull downwards and to the right.
                e = p[0] if flip else p[-1]
                push = 0.05 if (e[1] - q[1]) + 0.4 * (e[0] - q[0]) < 0 else 0
                c = rank + 0.9 * far + push
                if best is None or c < best[0]: best = (c, i, flip)
        _, i, flip = best
        p = strokes[i][0][::-1] if flip else strokes[i][0]
        out.append(p); left.remove(i); pen = p[-1]
    return out


def trace(a, level, least, reach, bend):
    on = apply_hysteresis_threshold(a, level * 0.55, level)
    on = remove_small_objects(on, max_size=max(4, least))
    on = nd.binary_closing(np.pad(on, 4), iterations=1)[4:-4, 4:-4]
    wide = nd.distance_transform_edt(on)
    sk = skeletonize(on)
    for _ in range(2):
        parts, knots, links = paths(sk)
        # Hairs that thinning leaves on the side of thick lines.
        for p in parts:
            free = [q for q in (p[0], p[-1]) if len(links[q]) == 1]
            if len(free) == 1 and len(p) < max(4, 1.6 * max(wide[p[0]], wide[p[-1]]) + 2):
                for q in p[:-1] if p[0] == free[0] else p[1:]: sk[q] = False
    parts, knots, _ = paths(sk)
    parts = join(parts, knots, reach)
    force = nd.maximum_filter(nd.gaussian_filter(a, 0.8), 3)
    out = [smooth(p, wide, force, bend) for p in parts]
    return [s for s in out if s[1] >= least]


def main():
    o = argparse.ArgumentParser()
    o.add_argument("picture"); o.add_argument("out")
    o.add_argument("--groups"); o.add_argument("--level", type=float, default=0.32); o.add_argument("--size", type=int, default=1800)
    o.add_argument("--least", type=float, default=9); o.add_argument("--reach", type=float, default=9); o.add_argument("--bend", type=float, default=2.2)
    o.add_argument("--dark", action="store_true"); o.add_argument("--board", action="store_true"); o.add_argument("--preview")
    k = o.parse_args()
    a = read(k.picture, k.size, k.dark, k.board)
    h, w = a.shape
    strokes = trace(a, k.level, k.least, k.reach, k.bend)
    groups = json.load(open(k.groups)) if k.groups else {}
    names = list(groups) + ["rest"]
    bins = {n: [] for n in names}
    for s in strokes:
        m = s[0][len(s[0]) // 2]
        bins[next((n for n in groups if inside(groups[n], m[0] / w, m[1] / h)), "rest")].append(s)
    out = []
    for n in names:
        if bins[n]:
            for p in order(bins[n], max(w, h)): out.append({"group": n, "p": [round(float(v), 2) for v in p.ravel()]})
    json.dump({"w": w, "h": h, "strokes": out}, open(k.out, "w"), separators=(",", ":"))
    print(f"{k.picture}: {len(out)} strokes, {sum(len(s['p']) // 4 for s in out)} points, longest {max(s[1] for s in strokes):.0f} px")
    if k.preview:
        im = Image.new("RGB", (w, h)); d = ImageDraw.Draw(im)
        n = sum(len(s["p"]) for s in out); at = 0
        for s in out:
            q = np.array(s["p"]).reshape(-1, 4)
            t = at / n; at += len(s["p"])
            c = tuple(int(255 * v) for v in (min(1, 2 - 2 * t), min(1, 2 * t), 0.4 + 0.6 * abs(2 * t - 1)))
            for i in range(len(q) - 1): d.line([tuple(q[i, :2]), tuple(q[i + 1, :2])], fill=c, width=max(1, round(q[i, 2] * 0.8)))
        im.save(k.preview)


if __name__ == "__main__": main()
