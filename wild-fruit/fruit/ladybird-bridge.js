// ladybird-bridge.js — a gesture that takes two people. When two neighbours each hold out the arm nearest the other,
// blades of grass grow from both hands and join into a bridge, and a ladybird lands on it.
//   - She always climbs, as real ladybirds do: she walks to whoever holds their arm HIGHER. Lift yours and she comes to you;
//     lower it (or your friend lifts theirs) and she walks back.
//   - Each time she has crossed from one hand to the other, a little ladybird joins the line behind her (up to ladybirdFamily).
//   - Somebody lets go: the bridge draws back into their hands and the ladybirds fly off.
//   - Three or more in a row: ONE ladybird for the whole row (a "line"). She goes to whoever is calling, flying over the heads in
//     between. A level bridge doesn't stop her when somebody further along is calling; one that slopes down does.
//     So the ones in the middle can let her by, or lift both arms and keep her for a while. Not for ever: after a few seconds
//     she gets restless, and flies off to whoever is calling and has waited longest, uphill or not. Everybody gets a turn.
//   - A row has something to finish together: everybody in it has a closed bud above their head, which opens when she comes to them.
//     When the last one opens the whole row bursts into flower; then the buds close, and they can do it again. Two people have no buds.
// One person alone can't make a bridge. Garlands (garlands.js) are for moving in the SAME way; this is for taking turns.
//
// Two parts: Reaching is the rules (no drawing in it, so it can be tested alone) and LadybirdBridges draws them.
// The settings are in fruit-settings.js, under "Ladybird bridge".

class Reaching {
  constructor(settings) {
    this.settings = settings;
    this.pairs = [];     // { a, b (a on the screen's left), charge, whole 0..1, on, letGo, lift }: one bridge
    this.lines = [];     // whole bridges hand in hand, with one ladybird: { links (pairs, left to right), at, crossings, trail, ... }
    // "at" is where she is along the line: 0 to 1 on the first bridge, 1 to 2 flying over the next person, 2 to 3 on the second bridge...
    this.ended = [];     // lines that stopped since the last frame (their ladybirds fly off)
    this.met = new Map();    // player → seconds out of a row: who has had her since the last flowering (their bud is open)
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
        this.pairs.push({ a, b, charge: 0, letGo: 0, whole: 0, on: false, lift: 0 });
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
      if (q.on && reaching) q.lift = right.angle - left.angle;              // (more than 0: the one on the right holds it higher)
    }
    this.joinUp();
    for (const [p, away] of this.met) if (away > s.ladybirdBudMemory || !here.includes(p)) this.met.delete(p); else this.met.set(p, away + seconds);
    for (const line of this.lines) {
      line.since += seconds;
      if (line.since >= s.ladybirdFlySeconds) this.walk(line, seconds);     // (before that she's still flying in)
      this.meet(line, seconds);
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

  // Which whole bridges hang together, and which ladybird belongs to them? Somebody joining or leaving doesn't cost the others theirs.
  joinUp() {
    const whole = this.pairs.filter((q) => q.on && q.whole >= 1), runs = [];
    for (const q of whole) {
      if (this.settings.ladybirdLine && whole.some((o) => o.b === q.a)) continue;       // (not the first of its row)
      const run = [q];
      for (let next = q; this.settings.ladybirdLine && (next = whole.find((o) => o.a === next.b)) && !run.includes(next);) run.push(next);
      runs.push(run);
    }
    // each line stays with the bridge she's on, or else with the longest part that's left of it
    const homes = new Map(runs.map((run) => [run, []]));
    for (const line of this.lines) {
      const her = line.links[Math.floor((line.at ?? 0) / 2)];
      const home = runs.find((run) => run.includes(her)) ||
        runs.filter((run) => run.some((q) => line.links.includes(q))).sort((p, q) => q.length - p.length)[0];
      if (home) homes.get(home).push(line); else this.ended.push(line);
    }
    this.lines = runs.map((run) => {
      const [line, ...others] = homes.get(run).sort((p, q) => q.crossings - p.crossings || q.since - p.since);
      if (!line) return { links: run, at: null, over: 0, hand: null, facing: 1, crossings: 0, trail: [], since: 0, cheer: 0, stayed: 0, rest: 0, goal: null, had: new Map(), bloom: 0, blooms: 0 };
      // two rows became one: the little ones all follow one ladybird now, and the other flies off
      for (const o of others) { line.crossings += o.crossings; this.ended.push(o); }
      this.moveTo(line, run);
      return line;
    });
  }

  // The same ladybird, on a row that has grown or shrunk: count her place from the new left end.
  moveTo(line, run) {
    const same = line.links.length === run.length && line.links.every((q, i) => q === run[i]);
    if (same) return;
    const kept = run.find((q) => line.links.includes(q)), shift = 2 * (run.indexOf(kept) - line.links.indexOf(kept)), end = run.length * 2 - 1;
    line.links = run;
    if (line.at === null) return;
    const inside = (v) => Math.max(0, Math.min(end, v + shift));
    if (line.at + shift < 0 || line.at + shift > end) {      // (her bridge has gone: she flies to one that's left)
      line.at = null; line.over = 0; line.hand = null; line.goal = null; line.stayed = line.rest = 0; line.trail = []; line.since = 0; line.from = line.places && line.places[0] ? line.places[0].place.clone() : null;
      return;
    }
    line.at += shift;
    line.trail = line.trail.map(inside);
    if (line.hand !== null) line.hand = inside(line.hand);
  }

  // How steep a bridge is, -1 to 1: more than 0 climbs to the right. About level: 0.
  slope(q) {
    const s = this.settings, tip = q.lift * s.ladybirdClimbs;
    return Math.sign(tip) * Math.max(0, Math.min(1, (Math.abs(tip) - s.ladybirdLevel) / 0.5));
  }

  // Is somebody calling, from bridge i onwards? Level bridges are passed over; the first that isn't decides.
  calling(line, i, way) {
    for (; i >= 0 && i < line.links.length; i += way) {
      const steep = this.slope(line.links[i]);
      if (steep) return Math.max(0, steep * way);
    }
    return 0;
  }

  // In a row: has she been with the same person long enough, and is somebody else calling? The one who has waited longest is next.
  restless(line, seconds) {
    const s = this.settings, { links } = line, people = [links[0].a, ...links.map((q) => q.b)];
    line.time = (line.time || 0) + seconds; line.stayed += seconds; line.rest = Math.max(0, line.rest - seconds);
    const at = !line.over && line.at % 1 === 0 ? people[Math.floor((line.at + 1) / 2)] : null;
    if (at) {
      if (at !== line.last) { line.last = at; line.stayed = 0; }
      line.had.set(at, line.time);
      if (at === line.goal) { line.goal = null; line.rest = s.ladybirdRestSeconds / 2; }      // (there: she stays a moment)
    }
    const calls = (p, i, most) => people.includes(p) && Math.max(i > 0 ? this.arms.get(p)[-1].angle : 0, i < links.length ? this.arms.get(p)[1].angle : 0) > most;
    if (line.rest && !(at && calls(at, people.indexOf(at), 1.57))) line.rest = 0;             // (they let her go: no need to stay)
    if (line.goal && !people.includes(line.goal)) line.goal = null;    // (once she's on her way she comes, even if they stop calling)
    if (!line.goal && line.stayed > s.ladybirdRestSeconds)
      line.goal = people.filter((p, i) => p !== line.last && calls(p, i, 1.57 + s.ladybirdLevel))
        .sort((p, q) => (line.had.get(p) ?? -1) - (line.had.get(q) ?? -1))[0] || null;
    return line.goal ? Math.sign(2 * people.indexOf(line.goal) - 0.5 - line.at) : 0;
  }

  static people(line) { return [line.links[0].a, ...line.links.map((q) => q.b)]; }

  // In a row: who has had her? (At their hand, or flying over their head.) When everybody has, the row flowers for a while.
  meet(line, seconds) {
    const people = Reaching.people(line), { met } = this;
    line.row = this.settings.ladybirdBuds && people.length > 2;
    if (!line.row) { line.bloom = 0; return; }
    for (const p of people) if (met.has(p)) met.set(p, 0);
    if (line.bloom > 0) {
      line.bloom = Math.max(0, line.bloom - seconds);
      if (!line.bloom) for (const p of people) met.delete(p);                     // (the buds close, and it starts again)
      return;
    }
    // (as good as at their hand counts: from across the room it looks as if she's there)
    if (line.at !== null && (line.over || Math.abs(line.at - Math.round(line.at)) < 0.06)) met.set(people[Math.floor(((line.over ? line.at : Math.round(line.at)) + 1) / 2)], 0);
    if (people.every((p) => met.has(p))) { line.bloom = this.settings.ladybirdBloomSeconds; line.blooms++; line.bloomFrom = line.at; }
  }

  // She walks uphill: the bigger the difference between the two arms, the faster. Nobody calling: she waits.
  walk(line, seconds) {
    const s = this.settings;
    if (line.at === null) {
      const i = Math.floor((line.links.length - 1) / 2);
      line.at = 2 * i + 0.5;
      line.facing = line.links[i].lift < 0 ? -1 : 1;
      for (let t = 0; t <= 0.5; t += 0.05) line.trail.push(line.at - line.facing * t);   // (a family that flew in with her lines up behind)
    }
    line.cheer = Math.max(0, line.cheer - seconds);
    const from = line.at, going = line.links.length > 1 ? this.restless(line, seconds) : 0;
    if (line.over) {                                                         // flying over someone, from one of their hands to the other
      const goal = line.over > 0 ? Math.floor(from) + 1 : Math.ceil(from) - 1;
      line.at = from + line.over * seconds / s.ladybirdHopSeconds;
      if ((goal - line.at) * line.over <= 0) { line.at = goal; line.over = 0; line.hand = goal; }
    } else {
      const i = Math.floor(from / 2), q = line.links[i], left = 2 * i, right = left + 1, own = this.slope(q);
      let pull = going ? going * Math.max(0.6, own * going) : line.rest > 0 ? 0 : own;
      if (!pull && !line.rest) {
        const r = this.calling(line, i + 1, 1), l = this.calling(line, i - 1, -1);
        pull = r && l ? (line.facing > 0 ? r : -l) : r - l;                  // (both sides are calling: she carries on the way she was going)
      }
      const length = Math.max(0.4, q.b.x - q.a.x);
      if (pull) line.at = Math.max(left, Math.min(right, from + Math.sign(pull) * (0.35 + 0.65 * Math.abs(pull)) * s.ladybirdSpeed / length * seconds));
      if (line.at !== from && (line.at === left || line.at === right)) {
        if (line.hand !== null && line.hand !== line.at && Math.floor(line.hand / 2) === i) line.crossings++;   // (the first hand she reaches doesn't count)
        line.hand = line.at; line.cheer = 1;
      }
      // at someone's hand, and there's a call from beyond them: over she goes
      const onward = (way) => (going ? going === way : !line.rest && this.calling(line, i + way, way) > 0);
      if (line.at === right && pull >= 0 && i + 1 < line.links.length && onward(1)) line.over = 1;
      else if (line.at === left && pull <= 0 && i > 0 && onward(-1)) line.over = -1;
    }
    line.walking = line.at !== from;
    if (line.walking) { line.facing = Math.sign(line.at - from); line.trail.unshift(line.at); if (line.trail.length > 600) line.trail.pop(); }
  }
}

// Draws the bridges: all the grass in one draw, all the ladybirds in one, all their wings in one.
class LadybirdBridges {
  static MOST = 4;                 // bridges at once
  static PIECES = 20;              // short pieces of grass in one bridge
  static STALK = 9;                // short pieces of grass in one bud and its stalk
  static FLYING = 24;              // ladybirds that may be flying off at once

  constructor(THREE, scene, settings) {
    this.THREE = THREE;
    this.settings = settings;
    this.rules = new Reaching(settings);
    this.random = makeRandom(settings.seed + 404);
    this.time = 0;
    this.buds = new Map();         // player → { up 0..1 (the stalk), open 0..1 }: the buds above a row's heads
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
    this.grass = list(new THREE.CylinderGeometry(1, 1, 1.1, 6), new THREE.MeshStandardMaterial({ color: "#c9ea5a", roughness: 0.6 }), LadybirdBridges.MOST * LadybirdBridges.PIECES + 2 * LadybirdBridges.MOST * LadybirdBridges.STALK);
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
  // camera: the big screen's view, so a bud can be put where it's seen.
  update(world, seconds, garlands = null, camera = null) {
    if (this.settings.ladybirds === false) return;
    this.time += seconds;
    const inTime = (a, b) => !!garlands && garlands.rules.pairs.some((p) => ((p.a === a && p.b === b) || (p.a === b && p.b === a)) &&
      (p.grown >= GARLAND_JOINED || (p.together && this.rules.arms.get(a)[1].waving && this.rules.arms.get(b)[-1].waving)));
    this.rules.update([...world.players.values()], seconds, inTime);
    this.grass.count = this.birds.count = this.wings.count = 0;
    for (const line of this.rules.ended) this.flyOff(line);
    this.rules.ended.length = 0;
    const shown = this.rules.pairs.filter((q) => q.whole > 0).slice(0, LadybirdBridges.MOST);
    for (const q of shown) {
      if (q.on) for (const [p, other] of [[q.a, q.b], [q.b, q.a]]) {          // (they smile, and look at each other)
        p.character.joy = 1; p.watching = { player: other }; p.watchFor = 1;
      }
      this.drawBridge(q);
    }
    for (const line of this.rules.lines) if (line.links.every((q) => shown.includes(q))) this.drawLine(line);
    this.drawBuds(seconds, garlands, camera);
    for (const l of this.leaving) {
      l.for += seconds;
      l.place.addScaledVector(l.way, seconds); l.way.y += seconds * 1.2;
      this.drawBird(l.place, l.way.x < 0 ? -1 : 1, 0.35, l.size, true);
    }
    this.leaving = this.leaving.filter((l) => l.for < 3);
    for (const mesh of [this.grass, this.birds, this.wings]) if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
    // (the row's flowers are put in the garlands' list, after the garlands themselves sent it)
    if (garlands && garlands.flowers.count) garlands.flowers.instanceMatrix.needsUpdate = garlands.flowers.instanceColor.needsUpdate = true;
  }

  flyOff(line) {
    for (const [i, { place, size }] of (line.places || []).entries()) {
      if (this.leaving.length >= LadybirdBridges.FLYING) return;
      this.leaving.push({ place, size, for: 0, way: new this.THREE.Vector3((i % 2 ? 1 : -1) * (0.4 + this.random() * 0.8), 0.9 + this.random() * 0.5, -0.3) });
    }
    line.places = null;
  }

  // A spot along a bridge: 0 = the left one's hand, 1 = the right one's.
  spot(q, t) {
    const p = q.from.clone().lerp(q.to, t);
    p.y += 0.012 * Math.sin(this.time * 2 + t * 6) * 4 * t * (1 - t);
    return p;
  }

  drawBridge(q) {
    const s = this.settings;
    for (const p of [q.a, q.b]) p.character.group.updateMatrixWorld(true);
    q.from = q.a.character.handPosition(1); q.to = q.b.character.handPosition(-1);
    const spot = (t) => this.spot(q, t);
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
  }

  // The ladybird of a line, and the little ones in her footsteps.
  drawLine(line) {
    const s = this.settings, { links } = line, top = s.ladybirdGrass * 0.6, family = Math.min(line.crossings, s.ladybirdFamily);
    line.places = [];
    const put = (place, facing, tilt, size, flying) => { this.drawBird(place, facing, tilt, size, flying); line.places.push({ place, size }); };
    if (line.at === null) {                                                   // flying in: from above, or from a bridge that's gone
      const goal = this.spot(links[Math.floor((links.length - 1) / 2)], 0.5);
      goal.y += top;
      for (let i = 0; i <= family; i++) {
        const left = 1 - Math.max(0, Math.min(1, line.since / s.ladybirdFlySeconds - i * 0.05)), place = goal.clone();
        if (line.from) { place.lerp(line.from, left); place.y += 1.6 * left * (1 - left); }
        else { place.y += left * left * 1.6; place.x += left * 1.2; }
        put(place, line.from && line.from.x < goal.x ? 1 : -1, 0.3 * left, s.ladybirdSize * (i ? 0.52 : 1), true);
      }
      return;
    }
    const draw = (at, facing, size, hop) => {
      const i = Math.min(links.length - 1, Math.floor(at / 2)), q = links[i], t = at - 2 * i;
      if (t > 1) {                                                            // over someone's head, from hand to hand
        const p = q.b, place = q.to.clone().lerp(links[i + 1].from, t - 1), head = p.character.group.position.y + p.height;
        place.y += top + Math.sin((t - 1) * Math.PI) * Math.max(0.3, head + 0.15 - place.y);
        return put(place, facing, 0, size, true);
      }
      const slope = Math.atan2(q.to.y - q.from.y, Math.hypot(q.to.x - q.from.x, q.to.z - q.from.z)), place = this.spot(q, 0.04 + 0.92 * t);
      place.y += top + hop;
      put(place, facing, slope * facing, size, false);
    };
    const hop = line.cheer > 0 ? 0.12 * Math.abs(Math.sin(line.cheer * Math.PI * 2)) : 0;
    draw(line.at, line.facing, s.ladybirdSize, hop + (line.walking ? 0.012 * Math.abs(Math.sin(this.time * 16)) : 0));
    // the little ones: each so far behind her along the way she came
    const { trail } = line, lengths = links.map((q) => q.from.distanceTo(q.to));
    let k = 0, walked = 0;
    for (let i = 1; i <= family; i++) {
      const behind = s.ladybirdSize * 0.55 + i * s.ladybirdSize * 0.62;
      while (k < trail.length - 1 && walked < behind) {
        const part = Math.floor(Math.min(trail[k], trail[k + 1]));
        walked += Math.abs(trail[k + 1] - trail[k]) * (part % 2 ? 1.5 : lengths[Math.min(links.length - 1, part / 2)]); k++;
      }
      draw(trail[k], Math.sign(trail[Math.max(0, k - 1)] - trail[k]) || line.facing, s.ladybirdSize * 0.52, line.walking ? 0.01 * Math.abs(Math.sin(this.time * 18 + i)) : 0);
    }
  }

  // A bud above everybody in a row, and its flower once she has been to them. The stalks and buds are drawn with the bridges' grass, and
  // the flowers with the garlands' flowers, so there's nothing new to draw. (Garlands.update has just started its count again.)
  // Somebody whose head is outside the picture (tall, close, or a camera that points far down) has their bud growing from the grass in front of them.
  drawBuds(seconds, garlands, camera) {
    const THREE = this.THREE, s = this.settings, wanted = new Map();
    for (const line of this.rules.lines) if (line.row) for (const p of Reaching.people(line)) wanted.set(p, line);
    for (const p of wanted.keys()) if (!this.buds.has(p)) {
      const top = p.character.group.position.clone();
      top.y += p.height + s.ladybirdBudTall + 0.15 + s.ladybirdBudFlower / 2;
      this.buds.set(p, { up: 0, open: 0, low: !!camera && top.project(camera).y > 1 });
    }
    if (garlands && this.settings.garlands === false) garlands.flowers.count = 0;
    const flower = (place, size, turn, player) => {
      if (!garlands || size < 0.01 || garlands.flowers.count >= Garlands.MOST * Garlands.FLOWERS) return;
      this.q.setFromEuler(new THREE.Euler(-0.15, 0, turn));
      garlands.flowers.setColorAt(garlands.flowers.count, garlands.colours[player.kind] || garlands.colours.apple);
      this.put(garlands.flowers, place, this.q, [size, size, size]);
    };
    for (const [p, bud] of this.buds) {
      const line = wanted.get(p), change = (now, goal, long) => now + Math.max(-seconds / long, Math.min(seconds / long, goal - now));
      bud.up = change(bud.up, line ? 1 : 0, 0.5);
      bud.open = change(bud.open, line && this.rules.met.has(p) ? 1 : 0, 0.4);
      if (!bud.up || p.leaving) { this.buds.delete(p); continue; }
      if (this.grass.count + LadybirdBridges.STALK > this.grass.instanceMatrix.count) continue;
      const tall = (bud.low ? s.ladybirdBudLow : s.ladybirdBudTall) * bud.up, foot = p.character.group.position.clone(), sway = 0.04 * Math.sin(this.time * 1.7 + p.x * 3);
      if (bud.low) foot.z += 0.35; else foot.y += p.height * p.size * 0.97;
      const spot = (t) => new THREE.Vector3(foot.x + sway * t * t, foot.y + tall * t, foot.z);
      // the stalk, then the bud: thick in the middle, a point at the top; it shrinks away as the flower opens
      const thick = [0.6, 0.55, 0.5, 0.5], closed = [1.5, 2.6, 2.7, 1.9, 0.8], size = s.ladybirdBudSize * bud.up * (1 - bud.open);
      let from = 0;
      thick.forEach((w, i) => { this.piece(spot(from), spot(from + 0.25), s.ladybirdGrass * w); from += 0.25; });
      if (size > 0.01) closed.forEach((w, i) => {
        const low = spot(1), high = spot(1); low.y += size * i / 5; high.y += size * (i + 1) / 5;
        this.piece(low, high, size * 0.13 * w);
      });
      // (the flower: a little pop as it opens, and it dances while the whole row is in flower)
      const party = line && line.bloom > 0, pop = 1 + 0.4 * Math.sin(bud.open * Math.PI), top = spot(1);
      top.z += 0.06; top.y += 0.06 + (party ? 0.05 * Math.abs(Math.sin(this.time * 5 + p.x * 2)) : 0);
      flower(top, s.ladybirdBudFlower * bud.open * pop, (party ? 0.5 : 0.15) * Math.sin(this.time * (party ? 5 : 1.5) + p.x), p);
    }
    // everybody has had her: flowers all along the bridges, opening from where she is towards the ends
    for (const line of this.rules.lines) {
      if (!line.bloom) continue;
      const since = s.ladybirdBloomSeconds - line.bloom;
      line.links.forEach((q, i) => {
        const each = Math.max(2, Math.min(5, Math.round(q.from.distanceTo(q.to) / 0.22)));      // (short bridges: fewer, so they don't clump)
        for (let k = 0; k < each; k++) {
          const t = (k + 0.5) / each, late = Math.abs(2 * i + t - line.bloomFrom) * 0.15;
          const open = Math.max(0, Math.min(1, (since - late) / 0.4, line.bloom / 0.5)), place = this.spot(q, t);
          place.y -= 0.06; place.z += 0.06;
          flower(place, s.garlandFlowerSize * open * (1 + 0.35 * Math.sin(open * Math.PI)), 0.3 * Math.sin(this.time * 3 + k * 2), k % 2 ? q.a : q.b);
        }
      });
    }
  }

  // One short piece of grass, from here to there.
  piece(from, to, thick) {
    const way = to.clone().sub(from), long = way.length();
    if (long < 1e-5) return;
    this.q.setFromUnitVectors(this.up, way.divideScalar(long));
    this.put(this.grass, from.lerp(to, 0.5), this.q, [thick, long, thick]);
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
