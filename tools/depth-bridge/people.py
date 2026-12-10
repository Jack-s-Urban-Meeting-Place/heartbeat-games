# people.py: finds the people standing in the play zone, using depth, and keeps track of who's who.
#
# Built for a busy room, so no photo of the empty room is needed:
#   1. Find the floor by itself: the biggest flat surface low in the picture (refreshed every few seconds).
#   2. Keep only what's inside the PLAY ZONE: above the floor, and over the patch of floor in front of the screen.
#      People waiting further back, walking past, or sitting at the sides are left out.
#   3. Cut wherever the depth jumps (DEPTH_EDGE): two people one behind the other are different distances away,
#      so they come apart even where they overlap in the colour picture. Then each connected piece is a candidate.
#   3b. Leave out whatever hasn't moved for a while (STILL_SECONDS): furniture is learned as the room goes on, so
#      even a busy room needs no "empty room" photo. People always move a little, so they're never learned.
#   4. Keep pieces tall and big enough to be a person.
#   5. Match each person to last time's by where they stand on the floor, so ids stay the same through crossings.
# Everything is done on a small copy of the depth (a quarter size): plenty for finding people, and fast.

import time
import numpy as np
import cv2

import settings


class PeopleFinder:
    def __init__(self, lens, colour_size):
        s = settings.WORK_SCALE
        self.w, self.h = colour_size[0] // s, colour_size[1] // s
        # Each small pixel's direction from the camera (x right, y down, z forward), from the colour camera's lens.
        u = (np.arange(self.w) + 0.5) * s
        v = (np.arange(self.h) + 0.5) * s
        self.ray_x = ((u - lens["cx"]) / lens["fx"])[None, :].repeat(self.h, 0)
        self.ray_y = ((v - lens["cy"]) / lens["fy"])[:, None].repeat(self.w, 1)
        self.pixel_size = s / lens["fx"]          # one small pixel's width, per metre of distance
        self.floor = None                         # (up, offset, forward, side): the floor and its directions
        self.floor_checked = 0
        self.tracks = []                          # people seen recently: {id, x, z, seen}
        self.next_id = 1
        self.still_depth = np.zeros((self.h, self.w), np.float32)   # each spot's depth when it last changed
        self.still_since = np.zeros((self.h, self.w), np.float64)   # ...and when that was
        self.confirmed = {}                       # id -> when the game last found a skeleton on that person
        self.last_pieces, self.last_ids = None, {}

    # depth_mm: the full-size depth lined up with the colour picture. Returns (people, labels):
    # people = [{id, label, box, floor, depth, top, area}] (box in colour pixels: x, y, width, height),
    # labels = a small picture where each person's pixels hold their label number (0 = nobody).
    def find(self, depth_mm):
        now = time.time()
        z = cv2.resize(depth_mm, (self.w, self.h), interpolation=cv2.INTER_NEAREST) / 1000.0
        valid = z > 0.3
        points = np.stack([self.ray_x * z, self.ray_y * z, z], axis=-1)
        if self.floor is None or now - self.floor_checked > settings.FLOOR_EVERY:
            self.floor_checked = now
            found = find_floor(points[valid & (np.arange(self.h)[:, None] > self.h * 0.45)])
            if found is not None:
                self.floor = found
        if self.floor is None:
            return [], np.zeros((self.h, self.w), np.uint8)
        up, offset, forward, side = self.floor
        height = points @ up + offset
        along = points @ forward
        across = points @ side

        # 2. the play zone
        inside = (valid & (height > settings.PERSON_LOWEST) & (height < settings.PERSON_HIGHEST)
                  & (along > settings.ZONE_NEAR) & (along < settings.ZONE_FAR) & (np.abs(across) < settings.ZONE_HALF_WIDTH))
        # 3. cut where the depth jumps (between neighbours right and below)
        jump = np.zeros_like(inside)
        jump[:, 1:] |= np.abs(np.diff(z, axis=1)) > settings.DEPTH_EDGE
        jump[1:, :] |= np.abs(np.diff(z, axis=0)) > settings.DEPTH_EDGE
        # 3b. leave out what hasn't moved for STILL_SECONDS (its depth has stayed within STILL_TOLERANCE)
        # (spots with no reading this time are skipped; the wobble allowed grows with distance, like the camera's jitter)
        changed = valid & (np.abs(z - self.still_depth) > settings.STILL_TOLERANCE * np.maximum(z, 1.0))
        self.still_depth[changed] = z[changed]
        self.still_since[changed] = now
        # (a person the game has confirmed, by finding their skeleton, is never learned as furniture, however still)
        if self.last_pieces is not None:
            for piece, pid in self.last_ids.items():
                if now - self.confirmed.get(pid, 0) < 1.0:
                    self.still_since[self.last_pieces == piece] = now
        furniture = (now - self.still_since > settings.STILL_SECONDS) & valid
        mask = (inside & ~jump & ~furniture).astype(np.uint8)
        mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        count, pieces, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=4)

        # 4. pieces big and tall enough to be a person
        found = []
        for k in range(1, count):
            if stats[k, cv2.CC_STAT_AREA] < 20:
                continue
            here = pieces == k
            depth = float(np.median(z[here]))
            area = float(np.sum((z[here] * self.pixel_size) ** 2))
            top = float(np.percentile(height[here], 98))
            if top < settings.MIN_PERSON_HEIGHT or area < settings.MIN_PERSON_AREA:
                continue
            s = settings.WORK_SCALE
            box = [int(stats[k, i] * s) for i in (cv2.CC_STAT_LEFT, cv2.CC_STAT_TOP, cv2.CC_STAT_WIDTH, cv2.CC_STAT_HEIGHT)]
            found.append({"piece": k, "x": float(np.median(across[here])), "z": float(np.median(along[here])),
                          "depth": round(depth, 3), "top": round(top, 2), "area": round(area, 2), "box": box})
        found.sort(key=lambda p: p["z"])                  # nearest first
        found = found[:settings.MAX_PEOPLE]

        # 5. who's who: match to recent people by floor position, nearest pairs first
        self.match(found, now)
        self.last_pieces, self.last_ids = pieces, {p["piece"]: p["id"] for p in found}
        labels = np.zeros((self.h, self.w), np.uint8)
        people = []
        for label, p in enumerate(found, start=1):
            labels[pieces == p["piece"]] = label
            people.append({"id": p["id"], "label": label, "box": p["box"], "floor": [round(p["x"], 2), round(p["z"], 2)],
                           "depth": p["depth"], "top": p["top"], "area": p["area"]})
        return people, labels

    def match(self, found, now):
        pairs = sorted(((np.hypot(t["x"] - p["x"], t["z"] - p["z"]), ti, pi)
                        for ti, t in enumerate(self.tracks) for pi, p in enumerate(found)))
        used_t, used_p = set(), set()
        for d, ti, pi in pairs:
            if d > settings.MATCH_DISTANCE or ti in used_t or pi in used_p:
                continue
            used_t.add(ti); used_p.add(pi)
            t, p = self.tracks[ti], found[pi]
            k = settings.SMOOTHING
            t["x"] += (p["x"] - t["x"]) * k; t["z"] += (p["z"] - t["z"]) * k; t["seen"] = now
            p["id"] = t["id"]; p["x"], p["z"] = t["x"], t["z"]
        for pi, p in enumerate(found):
            if pi not in used_p:
                self.tracks.append({"id": self.next_id, "x": p["x"], "z": p["z"], "seen": now})
                p["id"] = self.next_id
                self.next_id += 1
        self.tracks = [t for t in self.tracks if now - t["seen"] < settings.KEEP_SECONDS]

    # The game says which people it found a skeleton on (so they're never learned as furniture).
    def confirm(self, ids):
        now = time.time()
        for pid in ids:
            self.confirmed[pid] = now

    # The camera's height above the floor (metres), once the floor is found.
    def camera_height(self):
        return None if self.floor is None else round(float(self.floor[1]), 2)


# Finds the floor among 3D points (x right, y down, z forward, metres): the flat surface most points lie on,
# facing up. Tries many random three-point planes ("RANSAC"), keeps the best, then fits it to all its points.
# Returns (up, offset, forward, side): a point's height above the floor is point·up + offset; forward and
# side are directions along the floor (away from the camera, and to its right).
def find_floor(points, tries=150):
    if len(points) < 200:
        return None
    rng = np.random.default_rng()
    sample = points[rng.choice(len(points), min(len(points), 4000), replace=False)]
    best, best_count = None, 0
    for _ in range(tries):
        a, b, c = sample[rng.choice(len(sample), 3, replace=False)]
        n = np.cross(b - a, c - a)
        length = np.linalg.norm(n)
        if length < 1e-6:
            continue
        n /= length
        if n[1] > 0:
            n = -n                                         # make it point up (y is down in the camera)
        if -n[1] < 0.5:
            continue                                       # not floor-like: tilted more than 60 degrees
        offset = -n @ a
        count = np.sum(np.abs(sample @ n + offset) < settings.FLOOR_TOLERANCE)
        if count > best_count:
            best, best_count = (n, offset), count
    if best is None or best_count < len(sample) * 0.15:
        return None
    n, offset = best
    near = sample[np.abs(sample @ n + offset) < settings.FLOOR_TOLERANCE]
    centre = near.mean(axis=0)
    n = np.linalg.svd(near - centre)[2][2]               # the best-fitting plane through all of them
    if n[1] > 0:
        n = -n
    offset = -n @ centre
    if not 0.3 < offset < 5:
        return None                                        # the camera must be above it
    forward = np.array([0, 0, 1.0]) - n[2] * n
    forward /= np.linalg.norm(forward)
    side = np.cross(forward, n)                            # to the camera's right (x), along the floor
    if side[0] < 0:
        side = -side
    return n, offset, forward, side
