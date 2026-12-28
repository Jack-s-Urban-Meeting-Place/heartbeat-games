// ladybird-bridge.js — a gesture that takes two people. When two neighbours each hold out the arm nearest the other,
// blades of grass grow from both hands and join into a bridge, and a ladybird lands on it.
//   - She always climbs, as real ladybirds do: she walks to whoever holds their arm HIGHER. Lift yours and she comes to you;
//     lower it (or your friend lifts theirs) and she walks back.
//   - Each time she has crossed from one hand to the other, a little ladybird joins the line behind her (up to ladybirdFamily).
//   - Somebody lets go: the bridge draws back into their hands and the ladybirds fly off.
// One person alone can't make a bridge. Garlands (garlands.js) are for moving in the SAME way; this is for taking turns.
//
// Two parts: Reaching is the rules (no drawing in it, so it can be tested alone) and LadybirdBridges draws them.
// The settings are in fruit-settings.js, under "Ladybird bridge".

class Reaching {
  constructor(settings) {
    this.settings = settings;
    this.pairs = [];     // { a, b (a on the screen's left), charge, whole 0..1, on, lift, bird 0..1, crossings, trail, ... }
    this.arms = new Map();   // player → { "-1": { angle, speed }, "1": ... }: each arm's angle from hanging down, and how fast it's moving
  }

  // An arm of someone's fruit (which copies their own): how far it's lifted from hanging down, or null when it isn't copying anyone.
  static angle(player, side) {
    const arm = player.character.arms.find((a) => a.userData.side === side).userData;
    if (arm.follow < 0.7 || player.rock > 0.3) return null;
    const upper = side * arm.upperAngle, fore = side * arm.foreAngle;
    return upper < 0.3 || fore < 0.3 ? 0 : (upper + fore) / 2;      // (bent across the body, or hanging: not reaching)
  }

  // Has this arm gone up AND down lately? (Reaching out goes one way only.)
  static waving(lately) {
    let low = Infinity, high = -Infinity, rise = 0, fall = 0;
    for (const { angle } of lately) { low = Math.min(low, angle); high = Math.max(high, angle); rise = Math.max(rise, angle - low); fall = Math.max(fall, high - angle); }
    return Math.min(rise, fall) > 0.4;
  }

  static within(angle, [low, high]) { return angle !== null && angle > low && angle < high; }

  // Each frame, after the fruit have moved. busy(a, b): these two are waving in time, so a garland is on its way instead.
  update(players, seconds, busy = () => false) {
    const s = this.settings, here = players.filter((p) => !p.leaving && p.missingFor < 1);
    for (const p of here) {
      const last = this.arms.get(p), now = {};
      for (const side of [-1, 1]) {
        const angle = Reaching.angle(p, side), was = last && last[side];
        const speed = was && was.angle !== null && angle !== null && seconds > 0 ? Math.abs(angle - was.angle) / seconds : 0;
        const lately = (was ? was.lately : []).filter((l) => (l.age += seconds) < 2.2);
        if (angle !== null && !(lately.length && lately[lately.length - 1].age < 0.1)) lately.push({ age: 0, angle });
        now[side] = { angle, speed: was ? was.speed + (speed - was.speed) * Math.min(1, seconds * 9) : 0, lately, waving: Reaching.waving(lately) };
      }
      this.arms.set(p, now);
    }
    for (const p of this.arms.keys()) if (!players.includes(p)) this.arms.delete(p);

    // who reaches for whom: each hand for the nearest neighbour on that side
    for (const a of here) {
      const b = this.neighbour(a, here);
      if (b && !this.pairs.some((q) => q.on && (q.a === a || q.b === b)) && !this.pairs.some((q) => q.a === a && q.b === b))
        this.pairs.push({ a, b, charge: 0, letGo: 0, whole: 0, on: false, lift: 0, bird: null, end: 0, crossings: 0, trail: [], since: 0 });
    }
    for (const q of this.pairs) {
      const gone = !here.includes(q.a) || !here.includes(q.b);
      const left = gone ? null : this.arms.get(q.a)[1], right = gone ? null : this.arms.get(q.b)[-1];
      const near = !gone && this.near(q.a, q.b, here, q.on ? 1.2 : 1), taken = !gone && busy(q.a, q.b);
      const range = q.on ? s.ladybirdKeep : s.ladybirdReach;
      const reaching = near && !taken && Reaching.within(left.angle, range) && Reaching.within(right.angle, range);
      const steady = reaching && Math.max(left.speed, right.speed) < s.ladybirdSteady && !(left.waving && right.waving);    // (reaching out, not waving past)
      if (!q.on) {
        q.charge = Math.max(0, q.charge + (steady ? seconds : -2 * seconds));
        if (q.charge >= s.ladybirdHoldSeconds) { q.on = true; q.letGo = 0; }
      } else {
        q.letGo = reaching ? 0 : q.letGo + seconds;                         // (one blink of the tracker isn't letting go)
        if (gone || taken || q.letGo > s.ladybirdLetGoSeconds) { q.on = false; q.charge = 0; }
      }
      q.whole = Math.max(0, Math.min(1, q.whole + (q.on ? seconds / s.ladybirdGrowSeconds : -seconds / 0.5)));
      if (!q.on) { q.bird = null; q.trail.length = 0; q.crossings = 0; q.end = 0; q.since = 0; continue; }
      if (reaching) q.lift = right.angle - left.angle;                      // (more than 0: the one on the right holds it higher)
      if (q.whole < 1) continue;
      q.since += seconds;
      if (q.since < s.ladybirdFlySeconds) continue;                         // (she's still flying in)
      this.walk(q, seconds);
    }
    this.pairs = this.pairs.filter((q) => q.on || q.whole > 0 || q.charge > 0);
    // (whose hands are in use: they don't turn to stone, and crows keep off that arm: fruit-world.js, crows.js)
    for (const p of players) p.bridge = null;
    for (const q of this.pairs) if (q.on) { (q.a.bridge = q.a.bridge || new Set()).add(1); (q.b.bridge = q.b.bridge || new Set()).add(-1); }
  }

  near(a, b, here, stretch) {
    const s = this.settings, dx = b.x - a.x, dz = Math.abs(b.z - a.z);
    if (dx < 0.6 || dx > s.ladybirdFar * stretch || dz > s.ladybirdDeep * stretch) return false;
    return !here.some((o) => o !== a && o !== b && o.x > a.x && o.x < b.x && Math.abs(o.z - (a.z + b.z) / 2) < 1);   // (nobody in between)
  }

  neighbour(a, here) {
    const s = this.settings;
    if (!Reaching.within(this.arms.get(a)[1].angle, s.ladybirdReach)) return null;
    return here.filter((b) => b !== a && this.near(a, b, here, 1) && Reaching.within(this.arms.get(b)[-1].angle, s.ladybirdReach))
      .sort((p, q) => p.x - q.x)[0] || null;
  }

  // She walks uphill: the bigger the difference between the two arms, the faster. About level: she waits.
  walk(q, seconds) {
    const s = this.settings;
    if (q.bird === null) { q.bird = 0.5; q.facing = q.lift < 0 ? -1 : 1; }
    const tip = q.lift * s.ladybirdClimbs, slope = Math.max(0, Math.min(1, (Math.abs(tip) - s.ladybirdLevel) / 0.5));
    const length = Math.max(0.4, q.b.x - q.a.x), step = Math.sign(tip) * (slope > 0 ? 0.35 + 0.65 * slope : 0) * s.ladybirdSpeed / length * seconds;
    const from = q.bird;
    q.bird = Math.max(0, Math.min(1, q.bird + step));
    q.walking = q.bird !== from;
    if (q.walking) { q.facing = Math.sign(step); q.trail.unshift(q.bird); if (q.trail.length > 400) q.trail.pop(); }
    const end = q.bird >= 1 ? 1 : q.bird <= 0 ? -1 : 0;
    if (end && end !== q.end) {                                              // (the first hand she reaches doesn't count as a crossing)
      if (q.end) q.crossings++;
      q.end = end;
      q.cheer = 1;
    }
    q.cheer = Math.max(0, (q.cheer || 0) - seconds);
  }
}

// Draws the bridges: all the grass in one draw, all the ladybirds in one, all their wings in one.
class LadybirdBridges {
  static MOST = 4;                 // bridges at once
  static PIECES = 20;              // short pieces of grass in one bridge
  static FLYING = 24;              // ladybirds that may be flying off at once

  constructor(THREE, scene, settings) {
    this.THREE = THREE;
    this.settings = settings;
    this.rules = new Reaching(settings);
    this.random = makeRandom(settings.seed + 404);
    this.time = 0;
    this.leaving = [];             // ladybirds flying off: { place, way, size, for }
    const list = (geometry, material, most) => {
      const mesh = new THREE.InstancedMesh(geometry, material, most);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.layers.set(LAYER_ACTORS);                      // (with the fruit, over the far scenery: landscape.js)
      scene.add(mesh);
      return mesh;
    };
    const birds = LadybirdBridges.MOST * (settings.ladybirdFamily + 1) + LadybirdBridges.FLYING;
    this.grass = list(new THREE.CylinderGeometry(1, 1, 1.1, 6), new THREE.MeshStandardMaterial({ color: "#c9ea5a", roughness: 0.6 }), LadybirdBridges.MOST * LadybirdBridges.PIECES);
    this.grass.castShadow = true;
    this.birds = list(this.birdShape(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }), birds);
    const wing = new THREE.SphereGeometry(1, 8, 5); wing.scale(0.42, 0.02, 0.2); wing.translate(-0.42, 0, 0);
    this.wings = list(wing, new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.6, depthWrite: false }), birds * 2);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.up = new THREE.Vector3(0, 1, 0);
  }

  // One ladybird, 1 long, walking along +x, her feet at y = 0: a red dome with black spots, a black head with white cheeks.
  birdShape() {
    const THREE = this.THREE, points = [], normals = [], colours = [];
    const add = (geometry, colour) => {
      const g = geometry.toNonIndexed(), c = new THREE.Color(colour);
      points.push(...g.attributes.position.array); normals.push(...g.attributes.normal.array);
      for (let i = 0; i < g.attributes.position.count; i++) colours.push(c.r, c.g, c.b);
    };
    const ball = (x, y, z, w, h, d, colour, fine = 10) => { const g = new THREE.SphereGeometry(1, fine, Math.ceil(fine * 0.7)); g.scale(w, h, d); g.translate(x, y, z); add(g, colour); };
    const dome = new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2); dome.scale(0.42, 0.42, 0.36); dome.translate(-0.08, 0.1, 0);
    add(dome, "#e3170f");
    ball(-0.08, 0.1, 0, 0.41, 0.06, 0.35, "#1a1414");
    ball(0.33, 0.2, 0, 0.17, 0.17, 0.2, "#1a1414");
    for (const side of [-1, 1]) {
      ball(0.4, 0.26, side * 0.12, 0.06, 0.07, 0.06, "#ffffff", 7);                                       // (eyes)
      for (const [x, y] of [[0.1, 0.24], [-0.14, 0.31], [-0.32, 0.2]]) {                                  // (spots, on the dome's skin)
        const z = side * 0.36 * Math.sqrt(Math.max(0, 1 - ((x + 0.08) / 0.42) ** 2 - ((y - 0.1) / 0.42) ** 2));
        ball(x, y, z, 0.075, 0.075, 0.03, "#1a1414", 7);
      }
      for (const x of [0.14, -0.08, -0.3]) ball(x, 0.05, side * 0.3, 0.03, 0.08, 0.05, "#1a1414", 5);     // (feet)
    }
    ball(-0.08, 0.5, 0, 0.09, 0.03, 0.09, "#1a1414", 7);
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    shape.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    shape.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
    return shape;
  }

  // Each frame, after the garlands (they reset everyone's smile).
  update(world, seconds, garlands = null) {
    if (this.settings.ladybirds === false) return;
    this.time += seconds;
    const before = this.rules.pairs.filter((q) => q.on && q.places);
    const inTime = (a, b) => !!garlands && garlands.rules.pairs.some((p) => ((p.a === a && p.b === b) || (p.a === b && p.b === a)) &&
      (p.grown >= GARLAND_JOINED || (p.together && this.rules.arms.get(a)[1].waving && this.rules.arms.get(b)[-1].waving)));
    this.rules.update([...world.players.values()], seconds, inTime);
    this.grass.count = this.birds.count = this.wings.count = 0;
    for (const q of before) if (!q.on) this.flyOff(q);
    const shown = this.rules.pairs.filter((q) => q.whole > 0).slice(0, LadybirdBridges.MOST);
    for (const q of shown) {
      if (q.on) for (const [p, other] of [[q.a, q.b], [q.b, q.a]]) {          // (they smile, and look at each other)
        p.character.joy = 1; p.watching = { player: other }; p.watchFor = 1;
      }
      this.drawBridge(q);
    }
    for (const l of this.leaving) {
      l.for += seconds;
      l.place.addScaledVector(l.way, seconds); l.way.y += seconds * 1.2;
      this.drawBird(l.place, l.way.x < 0 ? -1 : 1, 0.35, l.size, true);
    }
    this.leaving = this.leaving.filter((l) => l.for < 3);
    for (const mesh of [this.grass, this.birds, this.wings]) mesh.instanceMatrix.needsUpdate = true;
  }

  flyOff(q) {
    for (const [i, { place, size }] of q.places.entries()) {
      if (this.leaving.length >= LadybirdBridges.FLYING) return;
      this.leaving.push({ place, size, for: 0, way: new this.THREE.Vector3((i % 2 ? 1 : -1) * (0.4 + this.random() * 0.8), 0.9 + this.random() * 0.5, -0.3) });
    }
    q.places = null;
  }

  drawBridge(q) {
    const s = this.settings, THREE = this.THREE;
    for (const p of [q.a, q.b]) p.character.group.updateMatrixWorld(true);
    const from = q.a.character.handPosition(1), to = q.b.character.handPosition(-1);
    const spot = (t) => { const p = from.clone().lerp(to, t); p.y += 0.012 * Math.sin(this.time * 2 + t * 6) * 4 * t * (1 - t); return p; };
    // two blades, one from each hand, thinner towards their tips; whole = they overlap in the middle
    const half = LadybirdBridges.PIECES / 2, reach = 0.56 * q.whole;
    for (const end of [0, 1]) {
      let last = spot(end);
      for (let i = 1; i <= half; i++) {
        const t = (i / half) * reach, next = spot(end ? 1 - t : t);
        const way = next.clone().sub(last), long = way.length();
        if (long > 1e-5) {
          this.q.setFromUnitVectors(this.up, way.divideScalar(long));
          const thick = s.ladybirdGrass * (1 - 0.5 * i / half);
          this.put(this.grass, last.clone().lerp(next, 0.5), this.q, [thick, long, thick]);
        }
        last = next;
      }
    }
    q.places = [];
    if (!q.on || q.whole < 1) return;
    const slope = Math.atan2(to.y - from.y, Math.hypot(to.x - from.x, to.z - from.z)), top = s.ladybirdGrass * 0.6;
    if (q.bird === null) {                                                    // flying in, from above
      const left = 1 - Math.min(1, q.since / s.ladybirdFlySeconds), place = spot(0.5);
      place.y += top + left * left * 1.6; place.x += left * 1.2;
      this.drawBird(place, -1, 0.3 * left, s.ladybirdSize, true);
      q.places.push({ place, size: s.ladybirdSize });
      return;
    }
    const bird = (t, facing, size, hop) => {
      const place = spot(0.04 + 0.92 * t); place.y += top + hop;
      this.drawBird(place, facing, slope * facing, size, false);
      q.places.push({ place, size });
    };
    const hop = q.cheer > 0 ? 0.12 * Math.abs(Math.sin(q.cheer * Math.PI * 2)) : 0;
    bird(q.bird, q.facing, s.ladybirdSize, hop + (q.walking ? 0.012 * Math.abs(Math.sin(this.time * 16)) : 0));
    // the little ones follow in her footsteps: each so far behind her along the way she walked
    const length = from.distanceTo(to), family = Math.min(q.crossings, s.ladybirdFamily);
    let k = 0, walked = 0;
    for (let i = 1; i <= family; i++) {
      const behind = s.ladybirdSize * 0.55 + i * s.ladybirdSize * 0.62;
      while (k < q.trail.length - 1 && walked < behind) { walked += Math.abs(q.trail[k + 1] - q.trail[k]) * length; k++; }
      bird(q.trail[k], Math.sign(q.trail[Math.max(0, k - 1)] - q.trail[k]) || q.facing, s.ladybirdSize * 0.52, q.walking ? 0.01 * Math.abs(Math.sin(this.time * 18 + i)) : 0);
    }
  }

  drawBird(place, facing, tilt, size, flying) {
    const THREE = this.THREE;
    this.q.setFromEuler(new THREE.Euler(0, facing > 0 ? -0.35 : Math.PI + 0.35, tilt, "YXZ"));      // (turned a little to the camera)
    this.put(this.birds, place, this.q, [size, size, size]);
    if (!flying) return;
    for (const side of [-1, 1]) {
      const beat = new THREE.Quaternion().setFromEuler(new THREE.Euler(side * (0.5 + 0.7 * Math.sin(this.time * 40)), side * 0.8, 0));
      this.put(this.wings, place.clone().add(new THREE.Vector3(0, size * 0.42, 0)), this.q.clone().multiply(beat), [size * 1.3, size * 1.3, size * 1.3]);
    }
  }

  put(mesh, place, turn, size) {
    this.m.compose(place, turn, new this.THREE.Vector3(...size));
    mesh.setMatrixAt(mesh.count++, this.m);
  }
}
