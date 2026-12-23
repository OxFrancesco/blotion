#!/usr/bin/env python3
"""Blotion against Remotion: time, processor time and memory of whole renders, measured by the Linux kernel.

  sudo python3 duel.py tune                finds Remotion's fastest settings for every scene, written to OUT/best.json
  sudo python3 duel.py run --runs 10       renders every scene in a random order with Blotion, Remotion as it comes and Remotion at its best
  sudo python3 duel.py least               the smallest amount of memory each one can still finish in
  python3 duel.py report                   tables from OUT/runs.jsonl, with 95 % confidence intervals

Every render runs in a control group of its own, so all its processes count: Node, Chrome and all of Chrome's children, or Blotion's workers.
Settings: SCENES (comma separated), OUT (default out/duel), CLIPS, REMOTION. See README.md for what is measured and why."""
import json, os, random, shutil, signal, statistics, subprocess, sys, threading, time

here = os.path.dirname(os.path.abspath(__file__)); root = os.path.realpath(os.path.join(here, "../.."))
user = os.environ.get("SUDO_USER") or os.environ.get("USER") or "root"
import pwd
who = pwd.getpwnam(user); home = who.pw_dir
out = os.environ.get("OUT", os.path.join(root, "out/duel")); clips = os.environ.get("CLIPS", os.path.join(root, "out/clips")); rem = os.environ.get("REMOTION", os.path.join(root, "bench/remotion"))
cores = os.cpu_count()
SCENES = {"titles": 360, "page": 300, "footage": 600, "mix": 600, "credits": 600, "dots": 300, "effects": 150, "slides": 1800}
VIDEO = ("footage", "mix")
scenes = [s for s in os.environ.get("SCENES", ",".join(SCENES)).split(",") if s in SCENES]
CG = "/sys/fs/cgroup/duel"

def put(p, v):
    with open(p, "w") as f: f.write(v)
def read(p):
    with open(p) as f: return f.read()
def stat(p): return {k: int(v) for k, v in (l.split() for l in read(p).splitlines())}
def steal(): f = list(map(int, read("/proc/stat").split("\n")[0].split()[1:])); return f[7], sum(f[:8])

def ready():
    if os.geteuid(): sys.exit("control groups need root: sudo python3 duel.py ...")
    put("/sys/fs/cgroup/cgroup.subtree_control", "+cpu +memory +pids"); os.makedirs(CG, exist_ok=True); put(CG + "/cgroup.subtree_control", "+cpu +memory +pids")
    os.makedirs(out + "/videos", exist_ok=True); subprocess.run(["chown", "-R", user, out])

def measure(cmd, cwd, limit=None, most=900):
    """Runs a command alone and says what it took. `limit` is the memory it may use, in bytes, with no swap."""
    g = f"{CG}/run{os.getpid()}"; os.makedirs(g)
    if limit: put(g + "/memory.max", str(limit)); put(g + "/memory.swap.max", "0")
    env = {"HOME": home, "USER": user, "PATH": f"{home}/.blood/bin:" + os.environ.get("PATH", "/usr/local/bin:/usr/bin:/bin"), "TMPDIR": os.environ.get("TMPDIR", "/tmp"), "LANG": "C.UTF-8"}
    def enter(): put(g + "/cgroup.procs", "0"); os.setsid(); os.initgroups(user, who.pw_gid); os.setgid(who.pw_gid); os.setuid(who.pw_uid)
    top = {"held": 0, "all": 0, "procs": 0}; stop = threading.Event()
    def watch():
        while not stop.is_set():
            try:
                m = stat(g + "/memory.stat"); held = m["anon"] + m["shmem"]
                top["held"] = max(top["held"], held); top["all"] = max(top["all"], int(read(g + "/memory.current"))); top["procs"] = max(top["procs"], len(read(g + "/cgroup.procs").split()))
            except (OSError, KeyError): pass
            stop.wait(0.02)
    s0, t0 = steal(); th = threading.Thread(target=watch); a = time.monotonic()
    p = subprocess.Popen(cmd, cwd=cwd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, preexec_fn=enter); th.start()
    try: text = p.communicate(timeout=most)[0].decode(errors="replace")
    except subprocess.TimeoutExpired: put(g + "/cgroup.kill", "1"); text = p.communicate()[0].decode(errors="replace") + "\ntook too long"
    b = time.monotonic(); stop.set(); th.join(); s1, t1 = steal()
    cpu = stat(g + "/cpu.stat"); peak = int(read(g + "/memory.peak")); kills = stat(g + "/memory.events").get("oom_kill", 0)
    try: put(g + "/cgroup.kill", "1")
    except OSError: pass
    for _ in range(100):
        try: os.rmdir(g); break
        except OSError: time.sleep(0.05)
    return {"ok": p.returncode == 0 and not kills, "seconds": round(b - a, 3), "cpu": round(cpu["usage_usec"] / 1e6, 3), "held": top["held"], "peak": peak, "procs": top["procs"], "steal": round((s1 - s0) / max(1, t1 - t0), 4), "said": "" if p.returncode == 0 else text[-600:]}

def blotion(scene, file, fast=False):
    """`fast` gives light videos a second encoder, for more memory."""
    c, d = blotion_(scene, file); return ([*c[:3], "--encoders", str(max(2, cores // 4)), *c[3:]] if fast else c), d

def blotion_(scene, file):
    if scene in ("titles", "page"): return [f"{root}/out/{scene}", "render", file, "--", f"{clips}/bold.ttf"], root
    if scene == "mix": return [f"{root}/out/mix", "render", file, "--", clips], root
    return [f"{root}/out/duel-scenes", "render", file, "--comp", scene, "--", clips], root

def remotion(scene, file, k):
    c = [f"{rem}/node_modules/.bin/remotion", "render", "bundle", scene, file, "--codec=h264", "--crf=14", "--x264-preset=veryfast", "--log=error"]
    if k.get("concurrency"): c.append(f"--concurrency={k['concurrency']}")
    if k.get("multi"): c.append("--enable-multiprocess-on-linux")
    if k.get("gl"): c.append(f"--gl={k['gl']}")
    if scene in VIDEO: c.append("--props=" + json.dumps({"tag": k.get("tag", "media")}))
    return c, rem

def frames(file):
    r = subprocess.run(["ffprobe", "-v", "error", "-count_packets", "-select_streams", "v", "-show_entries", "stream=nb_read_packets,width,height", "-of", "csv=p=0", file], capture_output=True, text=True)
    return r.stdout.strip()

def one(name, scene, cmd, cwd, file):
    if os.path.exists(file): os.remove(file)
    subprocess.run(["sync"]); time.sleep(0.7)
    r = measure(cmd, cwd); r.update(side=name, scene=scene, size=os.path.getsize(file) if os.path.exists(file) else 0, at=round(time.time()))
    if r["ok"] and not frames(file).split(",")[-1] == str(SCENES[scene]): r["ok"] = False; r["said"] = "wrong number of frames: " + frames(file)
    return r

def tune():
    ready(); best = {}; log = open(out + "/tune.jsonl", "a"); f = out + "/videos/tune.mp4"
    def trial(scene, k):
        rs = [one("remotion", scene, *remotion(scene, f, k), f) for _ in range(2)]
        t = statistics.median(r["seconds"] for r in rs) if all(r["ok"] for r in rs) else float("inf")
        log.write(json.dumps({"scene": scene, "settings": k, "seconds": [r["seconds"] for r in rs], "ok": t < 1e9, "said": rs[-1]["said"][-200:]}) + "\n"); log.flush(); print(f"{scene:8} {t:8.2f} s  {k}", flush=True)
        return t
    for scene in scenes:
        # One setting at a time, keeping the fastest: processes, then video tag, then how many pages at once, then the drawing backend.
        k = {"multi": False, "tag": "media"} if scene in VIDEO else {"multi": False}; t = trial(scene, k)
        def tryit(**new):
            nonlocal k, t
            q = {**k, **new}; u = trial(scene, q)
            if u < t: k, t = q, u
        tryit(multi=True)
        if scene in VIDEO: tryit(tag="offthread")
        for c in sorted({max(1, cores // 4), max(1, cores * 3 // 4), cores} - {cores // 2}): tryit(concurrency=c)
        for gl in ("swangle", "swiftshader", "angle-egl", "egl", "vulkan"): tryit(gl=gl)
        if scene in VIDEO: tryit(tag="media" if k["tag"] == "offthread" else "offthread")
        best[scene] = k; json.dump(best, open(out + "/best.json", "w"), indent=1); print(f"{scene}: best {t:.2f} s with {k}", flush=True)

def fresh(name):
    """A new file for this session. An older one keeps its data under another name, because its settings may differ."""
    p = f"{out}/{name}.jsonl"
    if os.path.exists(p): os.rename(p, f"{out}/{name}-until-{int(os.path.getmtime(p))}.jsonl")
    return open(p, "a")

def run(n):
    ready(); best = json.load(open(out + "/best.json")); log = fresh("runs"); random.seed(int(time.time()))
    jobs = [(i, s, side) for i in range(n) for s in scenes for side in ("blotion", "blotion-fast", "remotion", "remotion-best")]
    # A new random order for every round, so that slow minutes on the machine hit everyone.
    for i in range(n):
        round_ = [j for j in jobs if j[0] == i]; random.shuffle(round_)
        for _, s, side in round_:
            f, now = f"{out}/videos/{s}-{side}.mp4", f"{out}/videos/now.mp4"; cmd = blotion(s, now, side == "blotion-fast") if side.startswith("blotion") else remotion(s, now, best[s] if side == "remotion-best" else {})
            r = one(side, s, *cmd, now); r["round"] = i
            if r["ok"]: os.replace(now, f) # the report compares the last good one
            log.write(json.dumps(r) + "\n"); log.flush(); print(f"{i} {s:8} {side:14} {r['seconds']:8.2f} s {r['cpu']:8.1f} s cpu {r['held'] / 2**20:7.0f} MB {'' if r['ok'] else 'FAILED ' + r['said'][-160:]}", flush=True)

def least():
    ready(); best = json.load(open(out + "/best.json")); log = fresh("least"); f = out + "/videos/least.mp4"; full = int(read("/proc/meminfo").split()[1]) * 1024
    for s in [x for x in ("titles", "page", "footage", "mix") if x in scenes]:
        # Remotion also gets its thriftiest way: one page at a time.
        for side, make in (("blotion", lambda: blotion(s, f)), ("remotion-best", lambda: remotion(s, f, best[s])), ("remotion-one-page", lambda: remotion(s, f, {**best[s], "concurrency": 1}))):
            low, high, tries = 32, full // 2**20, []
            while high / low > 1.08:
                m = round((low * high) ** .5)
                r = {"ok": True}
                for _ in range(2):
                    if os.path.exists(f): os.remove(f)
                    r = measure(*make(), limit=m * 2**20, most=400)
                    if not (r["ok"] and frames(f).split(",")[-1] == str(SCENES[s])): r["ok"] = False; break
                tries.append([m, r["ok"]]); low, high = (low, m) if r["ok"] else (m, high)
            log.write(json.dumps({"scene": s, "side": side, "megabytes": high, "tries": tries}) + "\n"); log.flush(); print(f"{s:8} {side:18} finishes in {high} MB", flush=True)

def middle(v): return statistics.median(v)
def ratio(a, b, k=4000):
    """How many times larger the middle of `b` is than that of `a`, with a 95 % interval from resampling."""
    rnd = random.Random(1); q = sorted(middle([rnd.choice(b) for _ in b]) / middle([rnd.choice(a) for _ in a]) for _ in range(k)); return middle(b) / middle(a), q[int(k * .025)], q[int(k * .975)]

def report():
    rows = [json.loads(l) for l in open(out + "/runs.jsonl")]; bad = [r for r in rows if not r["ok"]]; good = [r for r in rows if r["ok"]]; best = json.load(open(out + "/best.json")); L = []
    get = lambda s, side, k: [r[k] for r in good if r["scene"] == s and r["side"] == side]
    n = min((len(get(s, x, "seconds")) for s in scenes for x in ("blotion", "remotion", "remotion-best") if get(s, x, "seconds")), default=0)
    L += [f"{cores} CPUs, {round(int(read('/proc/meminfo').split()[1]) / 2**20)} GB of memory, at least {n} renders each, {len(bad)} failed, {max(r['steal'] for r in rows) * 100:.1f} % of processor time at most taken by other machines.", ""]
    # Tuning can be fooled by a slow minute, so Blotion always meets whichever Remotion was faster in the real rounds.
    faster = {s: min(("remotion", "remotion-best"), key=lambda x: middle(get(s, x, "seconds") or [1e9])) for s in scenes}
    for title, key, unit, scale in (("Seconds", "seconds", "s", 1), ("Processor seconds", "cpu", "s", 1), ("Memory held at the peak", "held", "MB", 2**20)):
        L += [f"**{title}** (middle, and least to most)", "", "| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |", "|---|---|---|---|---|---|"]
        for s in scenes:
            v = {x: [q / scale for q in get(s, x, key)] for x in ("blotion", "blotion-fast", "remotion", "remotion-best")}
            if not all(v.values()): continue
            d = (lambda x: f"{middle(x):.2f} ({min(x):.2f} to {max(x):.2f})") if scale == 1 else (lambda x: f"{middle(x):.0f} ({min(x):.0f} to {max(x):.0f})")
            m, lo, hi = ratio(v["blotion"], v[faster[s]]); L.append(f"| {s} | {d(v['blotion'])} | {d(v['blotion-fast'])} | {d(v['remotion'])} | {d(v['remotion-best'])} | {m:.2f} ({lo:.2f} to {hi:.2f}) |")
        L.append("")
    if os.path.exists(out + "/least.jsonl"):
        q = [json.loads(l) for l in open(out + "/least.jsonl")]; L += ["**Least memory it finishes in** (MB)", "", "| Scene | Blotion | Remotion at its best | Remotion, one page at a time |", "|---|---|---|---|"]
        for s in scenes:
            v = {r["side"]: r["megabytes"] for r in q if r["scene"] == s}
            if v: L.append(f"| {s} | " + " | ".join(str(v.get(x, "")) for x in ("blotion", "remotion-best", "remotion-one-page")) + " |")
        L.append("")
    L += ["**Same picture?** (SSIM between the two videos, 1 is identical, and file sizes)", "", "| Scene | SSIM | Blotion | Remotion | Remotion's best settings |", "|---|---|---|---|---|"]
    for s in scenes:
        a, b = (f"{out}/videos/{s}-{x}.mp4" for x in ("blotion", "remotion-best"))
        if not (os.path.exists(a) and os.path.exists(b)): continue
        t = subprocess.run(["ffmpeg", "-nostdin", "-v", "info", "-i", a, "-i", b, "-lavfi", "ssim", "-f", "null", "-"], capture_output=True, text=True).stderr; ssim = float(t.rsplit("All:", 1)[-1].split()[0]) if "All:" in t else 0.0
        L.append(f"| {s} | {ssim:.4f} | {os.path.getsize(a) / 1000:.0f} KB | {os.path.getsize(b) / 1000:.0f} KB | {', '.join(f'{k}={v}' for k, v in best[s].items())} |")
    text = "\n".join(L) + "\n"; open(out + "/report.md", "w").write(text); print(text)

if __name__ == "__main__":
    a = sys.argv[1:] or [""]
    if a[0] == "tune": tune()
    elif a[0] == "run": run(int(a[a.index("--runs") + 1]) if "--runs" in a else 10)
    elif a[0] == "least": least()
    elif a[0] == "report": report()
    else: sys.exit(__doc__)
