# test-who-is-who.py: does Wild Fruit's depth helper keep two people apart when they pass each other?
# ----------------------------------------------------------------------------
# It paints depth pictures of two simple bodies (no camera, no people) and gives them to the helper's REAL code
# (wild-fruit/depth-bridge/people.py), on a pretend clock. Then it looks at who got which number.
#
#   pip install numpy opencv-python-headless        (once; in a Python environment of its own)
#   python tools/test-who-is-who.py                 what the helper does by itself
#   python tools/test-who-is-who.py --save FILE     also save what it sent, for the game's half of the test:
#   node tools/test-who-is-who.mjs FILE             which fruit everybody ends up with (this is the number that counts)
#
# Options: --set NAME=N (one of the numbers in depth-bridge/settings.py), --picture FILE (what the painted bodies look like),
#          --all (every pair, two minutes; without it, always the same half of them, one minute), --other-half, --seed N (other jitter)
#          --sizes (instead: who is found at all? one body, from small child to grown-up, near to far)
#
# NOT tested by this: real bodies (arms, clothes, hair the camera can't see), the real camera's holes, and how real people move.
import os
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")                # (one processor each: the pairs are shared out between them)
import argparse, json, math, sys, time as real_time
from multiprocessing import Pool
from pathlib import Path
import numpy as np
import cv2

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "wild-fruit" / "depth-bridge"))
import settings, people
cv2.setNumThreads(1)

args = argparse.ArgumentParser()
for name in ("save", "picture", "set"): args.add_argument("--" + name, dest=name)
args.add_argument("--seed", type=int, default=1)
args.add_argument("--all", action="store_true")
args.add_argument("--other-half", action="store_true", dest="other")
args.add_argument("--sizes", action="store_true")
args = args.parse_args()
for one in (args.set or "").split(","):
    if one:
        name, value = one.split("=")
        if not hasattr(settings, name): sys.exit(f"--set: settings.py has no {name}")
        setattr(settings, name, float(value))


class Clock:                                                 # (the helper asks the time: a pretend one)
    now = 1000.0
    def time(self): return self.now
clock = people.time = Clock()
rng = np.random.default_rng(args.seed)

# ---- the camera: 2.02 m up, pointing 15 degrees down (as measured at the studio), 75 degrees wide ----
W, H, UP, TILT, FPS = 320, 180, 2.02, math.radians(15), 30
F = W / 2 / math.tan(math.radians(37.5))
LENS = {"fx": F * 4, "fy": F * 4, "cx": W * 2, "cy": H * 2}
u, v = np.meshgrid((np.arange(W) + 0.5 - W / 2) / F, (np.arange(H) + 0.5 - H / 2) / F)
# each dot's direction in the room (across, up, away), for 1 m of depth
RAY = np.stack([u, -v * math.cos(TILT) - math.sin(TILT), math.cos(TILT) - v * math.sin(TILT)], -1)


# A body: egg shapes for head, chest, arms and legs, in shares of its height: (across, up, half sizes)
PARTS = [(0, 0.93, (0.05, 0.07, 0.055)), (0, 0.66, (0.12, 0.2, 0.07)), (-0.125, 0.6, (0.028, 0.2, 0.03)), (0.125, 0.6, (0.028, 0.2, 0.03)),
         (-0.055, 0.25, (0.045, 0.27, 0.05)), (0.055, 0.25, (0.045, 0.27, 0.05))]

# Paint one picture: depth (mm), and whose dot each one is (0 nobody, 1, 2; the head is +10).
def paint(bodies, stout=1):
    with np.errstate(divide="ignore", invalid="ignore"):
        depth = np.where(RAY[..., 1] < -1e-3, -UP / RAY[..., 1], 99)            # the floor
        depth = np.minimum(depth, np.where(RAY[..., 2] > 0, 12 / RAY[..., 2], 99))    # a wall at the back (outside the play zone: inside it, it's "a person")
    owner = np.zeros((H, W), np.uint8)
    alone = []                                               # (each body's head as if nobody stood in front: how many dots)
    for n, (x, z, tall) in enumerate(bodies, 1):
        for i, (px, py, size) in enumerate(PARTS):
            middle = np.array([x + px * tall * stout, py * tall - UP, z]); half = np.array(size) * tall * (stout, 1, stout)
            # (only the part of the picture it can be in)
            away = middle[2] * math.cos(TILT) - middle[1] * math.sin(TILT); up = middle[1] * math.cos(TILT) + middle[2] * math.sin(TILT)
            col, line, wide, high = W / 2 + F * middle[0] / away, H / 2 - F * up / away, F * half[0] * 1.5 / away + 3, F * max(half[1:]) * 1.5 / away + 3
            box = (slice(max(0, int(line - high)), max(0, int(line + high))), slice(max(0, int(col - wide)), max(0, int(col + wide))))
            ray = RAY[box]
            a = np.sum((ray / half) ** 2, -1); b = np.sum(ray * middle / half ** 2, -1); c = np.sum((middle / half) ** 2) - 1
            inside = b * b - a * c
            t = np.where(inside > 0, (b - np.sqrt(np.maximum(inside, 0))) / a, 99)
            if i == 0: alone.append(int(np.sum(inside > 0)))
            near = (t > 0.3) & (t < depth[box])
            depth[box] = np.where(near, t, depth[box]); owner[box][near] = n + (10 if i == 0 else 0)
    depth = depth * (1 + rng.normal(0, 0.003, depth.shape))  # (the camera's jitter: more, further away)
    depth[rng.random(depth.shape) < 0.01] = 0                # (and dots it can't read)
    return (depth * 1000).astype(np.uint16), owner, alone


# ---- what two people do. Each way gives (x, z) for both at time t; they start 1.1 m either side of the middle ----
def ways():
    for kind in ("walk past", "stop together, walk on", "stop together, turn back", "change who's in front", "circle each other"):
        for z in (2.5, 3.5, 5.0):
            for gap in (0.35, 0.5, 0.8):
                for speed in (0.8, 1.3):
                    for tall in ((1.7, 1.7), (1.75, 1.35), (1.35, 1.75)):          # (the nearer one first)
                        for off in (0.0, 0.25):                                   # (how far from exactly behind each other they stop)
                            if off and not kind.startswith("stop"): continue
                            yield kind, z, gap, speed, tall, off

def place(kind, z, gap, speed, off, t):
    start, reach = 1.1, (1.1 - off / 2) / speed
    out = []
    for side in (-1, 1):                                     # (-1 comes from the left, and is the nearer one)
        if kind.startswith("stop"):
            if t < reach: x = side * (start - speed * t)
            elif t < reach + 1.5: x = side * off / 2
            else:
                more = speed * (t - reach - 1.5)
                x = side * (off / 2 + more * (1 if kind.endswith("back") else -1))
        else: x = side * (start - speed * t)
        if kind.startswith("circle"):                        # (round each other, a turn and a half, a little over an arm's length or less apart)
            round_ = gap / 2 + 0.15; turns = min(3 * math.pi, max(0, t - 0.5) * speed / round_)
            out.append((side * (round_ * math.cos(turns) + (min(1, 0.5 - t) if t < 0.5 else 0)), z + side * round_ * math.sin(turns))); continue
        x = max(-1.3, min(1.3, x))
        depth = z + side * gap / 2
        if kind.startswith("change"): depth = z + side * gap / 2 * max(-1, min(1, 1 - 2 * side * x))        # (before they meet)
        out.append((x, depth))
    return out


# One pair, start to end.
def play(job):
    global rng
    number, (kind, z, gap, speed, tall, off) = job
    rng = np.random.default_rng([args.seed, number])
    slow = []
    clock.now += 100
    finder = people.PeopleFinder(LENS, (W * 4, H * 4))
    seconds = (3 * math.pi * (gap / 2 + 0.15) + 0.5 if kind.startswith("circle") else 2.2) / speed + (1.5 if kind.startswith("stop") else 0) + 1.0
    frames, truth, heads, lost = [], [], [], 0
    for f in range(int(seconds * FPS)):
        t = f / FPS; clock.now += 1 / FPS
        spots = place(kind, z, gap, speed, off, max(0, t - 0.5))
        picture, owner, alone = paint([(*s, h) for s, h in zip(spots, tall)])
        began = real_time.perf_counter()
        found, labels = finder.find(picture)
        slow.append(real_time.perf_counter() - began)
        finder.confirm([p["id"] for p in found])              # (the game has seen their skeletons)
        # whose number is whose: the shape that holds most of a body's dots, if it's mostly that body
        who = []
        for n in (1, 2):
            mine = (owner % 10) == n
            best = max(found, key=lambda p: np.sum(mine & (labels == p["label"])), default=None)
            held = best and np.sum(mine & (labels == best["label"]))
            who.append(best["id"] if best and held > 30 and held > 0.6 * np.sum(labels == best["label"]) else None)
        if who[0] is not None and who[0] == who[1]: who = [None, None]
        truth.append(who)
        frames.append([{"id": p["id"], "x": p["floor"][0], "z": -p["floor"][1], "height": p["top"], "width": p["width"], "deep": p["deep"]} for p in found])
        heads.append([int(np.sum(owner == 10 + n)) / max(1, alone[n - 1]) for n in (1, 2)])
        if len(found) < 2: lost += 1
        if args.picture and kind == "walk past" and gap == 0.5 and tall[0] != tall[1] and abs(spots[0][0]) < 0.25 and z == 2.5:
            cv2.imwrite(args.picture, np.hstack([np.clip(picture / 20, 0, 255).astype(np.uint8), (labels * 100).astype(np.uint8)]))
    first, last = truth[12], truth[-3]
    result = "not found" if None in first or None in last else "kept" if first == last else "swapped" if first == last[::-1] else \
        "one has the other's" if first[0] == last[1] or first[1] == last[0] else "a new number"
    return {"kind": kind, "z": z, "gap": gap, "speed": speed, "tall": tall, "off": off, "helper": result, "lostFrames": lost,
                 "headSeen": min(h[1] for h in heads), "frames": frames, "truth": truth, "slow": slow}

# Who is found at all? Children are stouter than grown-ups for their height, so small ones are painted both ways.
def sizes():
    print("\nHow often a body is found (of 20 pictures), by how far away it stands:")
    for tall, stout in ((0.9, 1), (0.9, 1.3), (1.0, 1), (1.0, 1.3), (1.1, 1), (1.1, 1.3), (1.2, 1), (1.2, 1.3), (1.4, 1), (1.75, 1)):
        row = []
        for z in (2, 3, 4, 5, 6, 7):
            finder, times, area = people.PeopleFinder(LENS, (W * 4, H * 4)), 0, 0
            for i in range(20):
                clock.now += 1 / FPS
                found, _ = finder.find(paint([(0.05 * i - 0.5, z, tall)], stout)[0])
                times += len(found) > 0
            row.append(f"{z} m: {times:2}")
        print(f"  {tall:.2f} m tall{', a third stouter' if stout > 1 else '':18}", "   ".join(row))

if __name__ == "__main__":
    if args.sizes: sizes(); sys.exit()
    pairs = list(enumerate(ways()))
    if not args.all: pairs = [pairs[i] for i in sorted(np.random.default_rng(7).permutation(len(pairs))[len(pairs) // 2:] if args.other else np.random.default_rng(7).permutation(len(pairs))[:len(pairs) // 2])]
    with Pool() as pool: runs = pool.map(play, pairs, chunksize=2)
    tally, slow = {}, []
    for run in runs:
        row = tally.setdefault(run["kind"], {}); row[run["helper"]] = row.get(run["helper"], 0) + 1
        slow += run.pop("slow")
    print("\nThe helper's own numbers (the game may still put a new number right):")
    for kind, row in tally.items(): print(f"  {kind:28}", ", ".join(f"{n} {k}" for k, n in sorted(row.items())))
    print(f"  time for each picture: {np.median(slow) * 1000:.1f} ms (middle), {np.percentile(slow, 95) * 1000:.1f} ms (slowest twentieth)")
    if args.save: Path(args.save).write_text(json.dumps(runs)); print("  saved:", args.save)
