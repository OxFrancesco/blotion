#!/usr/bin/env python3
"""lead.py: Blotion's lead on every machine in results/, as the README's table. Middle values of all good renders, against whichever Remotion setup was faster."""
import json, os, statistics, collections
here = os.path.dirname(os.path.abspath(__file__))
NAMES = [("titles", "Titles"), ("page", "Web page"), ("dots", "1,200 dots"), ("credits", "Credits"), ("slides", "Slides"), ("footage", "Footage"), ("effects", "Effects"), ("mix", "Mixed")]
MACHINES = [("4-cores", "4 processors"), ("8-cores", "8 processors"), ("16-cores", "16 processors"), ("github", "GitHub, 4 processors")]
rows, speed, less, lean = {n: [] for _, n in NAMES}, [], [], []
for m, _ in MACHINES:
    d = collections.defaultdict(list)
    for l in open(f"{here}/results/{m}/runs.jsonl"):
        r = json.loads(l)
        if r["ok"]: d[r["scene"], r["side"]].append(r)
    mid = lambda s, side, k: statistics.median(r[k] for r in d[s, side])
    for s, n in NAMES:
        if not d[s, "blotion"]: rows[n].append("not counted"); continue
        b = min(("remotion", "remotion-best"), key=lambda x: mid(s, x, "seconds"))
        t, k = mid(s, b, "seconds") / mid(s, "blotion", "seconds"), mid(s, b, "held") / mid(s, "blotion", "held")
        speed.append((t, n, m)); less.append((k, n, m)); lean.append((min(mid(s, x, "held") for x in ("remotion", "remotion-best")) / mid(s, "blotion", "held"), n, m))
        rows[n].append(f"{t:.1f}× faster, {k:.1f}× less memory")
print("| Video | " + " | ".join(n for _, n in MACHINES) + " |\n|---" * 1 + "|---" * len(MACHINES) + "|")
for n, c in rows.items(): print(f"| {n} | " + " | ".join(c) + " |")
print(f"\nspeed {min(speed)} to {max(speed)}\nmemory {min(less)} to {max(less)}\nmemory against Remotion's leaner setup {min(lean)} to {max(lean)}\n{len(speed)} comparisons")
