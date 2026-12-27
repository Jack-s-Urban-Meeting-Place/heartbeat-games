// garland-show.js — while the meadow is empty, two pretend fruit show how a garland is made (garlands.js):
//   they walk in from both sides and wave in turns, one up, one down (only little shoots grow). They stop and look at each
//   other, then wave TOGETHER: the shoots meet and the flowers open. Then they slip out of step, and the flowers close;
//   together again, and they open again. Then they wander off, and come back a while later.
// It waits for dry weather, a storm waits for it, and crows keep away: when flowers opened just as the rain stopped, with a crow
// on the vine, someone who didn't know the game thought the sun or the bird had done it.
// They follow the same rules as everyone (their own InTime), so the show never promises something the game won't do.
// As soon as a real person is seen, even as a lump with butterflies, the pair stops and makes room.
//
// The pair isn't in the world's list of players on purpose: crows, counts, the health log and the quiet refresh go on as if
// the meadow were empty, and they can never join a garland with a real person.
// The settings are in fruit-settings.js, under "Garland show".

const SHOW = {
  gap: 1.7,                // metres between the two
  spots: [[0, 4], [0, 5.2], [-1.1, 4], [1.1, 4], [0, 3]],   // metres across and away from the camera: the first with no table's rock in the way
  edge: 5,                 // metres to the side where they come from and go to (outside the picture)
  walk: 1.1,               // metres a second, coming and going...
  hurry: 2.4,              // ...and when a real person has come
  makeRoom: 2.2,           // metres: closer than this to a real person (or with one in their way out), they vanish on the spot
  apart: 6,                // seconds they wave in turns
  look: 1.6,               // seconds they stop and look at each other
  together: 10,            // seconds they wave together
  slip: 5.5,               // seconds out of step again
  again: 12.5,             // seconds together again
  bow: 2,                  // seconds they stand and enjoy it
  tempo: 0.6,              // waves a second
  apartBehind: 0.5,        // how far the second one is behind the first (in waves) while they take turns...
  behind: 0,               // ...and while together (0 = exactly together; only the tests change these two)
  low: 0.35, high: 2.6     // how far the arms swing (radians from hanging down)
};

class GarlandShow {
  constructor(THREE, scene, settings, weather = null) {
    this.weather = weather;
    this.THREE = THREE;
    this.scene = scene;
    this.settings = settings;
    this.rules = new InTime(settings);
    this.pair = [];                // the two, while they're here (like FruitWorld's players, as far as InTime and Garlands need)
    this.arms = new Map();         // their arms, as the skeleton tracker would give them
    this.emptyFor = 0;             // seconds since a real person was seen
    this.someoneFor = 0;           // seconds a real person has been seen (one blink of the camera isn't a person)
    this.nextIn = settings.garlandShowAfter;
    this.shows = 0;
    this.part = "off";             // off, coming, apart, look, together, slip, again, bow, going
    this.partFor = 0;
  }

  // Real people here now: fruit, and lumps not known to be furniture. Returns their places.
  static people(world) {
    const lumps = world.stillShapes.filter((l) => !l.rock && l.missingFor < 0.5 && l.since < world.settings.blobToRockSeconds);
    return [...[...world.players.values()].filter((p) => p.missingFor < 0.5), ...lumps];
  }

  // Each frame, after the world's update.
  update(world, seconds) {
    const s = this.settings;
    if (s.garlandShow === false || s.garlands === false) return;
    const people = GarlandShow.people(world);
    this.someoneFor = people.length ? this.someoneFor + seconds : 0;
    this.emptyFor = people.length || world.players.size ? 0 : this.emptyFor + seconds;
    world.showOn = this.part !== "off";                  // (the crows keep away)
    if (this.part === "off") {
      if (this.emptyFor >= this.nextIn && (!this.weather || this.weather.step === "sunny")) this.begin(world);
      return;
    }
    const close = people.some((o) => this.pair.some((p) => Math.hypot(o.x - p.x, o.z - p.z) < SHOW.makeRoom));
    if ((this.someoneFor > 0.2 || close) && !this.interrupted) { this.interrupted = true; this.go("going"); }
    if (this.weather) this.weather.nextStormIn = Math.max(this.weather.nextStormIn, 3);
    this.partFor += seconds;
    this.act(people, seconds);
    this.rules.update(this.pair, this.arms, seconds);
  }

  // The two fruit for show number n: neighbours in the list, a different two each time.
  static two(list, n) { return [list[n % list.length], list[(n + 1) % list.length]]; }

  go(part) { this.part = part; this.partFor = 0; }

  begin(world) {
    const blocked = ([x, away]) => [-1, 1].some((side) => world.thingRocks.some((r) =>
      Math.abs(r.x - x - side * SHOW.gap / 2) < r.width / 2 + 0.4 && Math.abs(r.z + away) < r.depth / 2 + 0.4));
    const [middle, away] = SHOW.spots.find((spot) => !blocked(spot)) || [];
    if (middle === undefined) { this.nextIn = this.emptyFor + 5; return; }      // (furniture everywhere: look again later)
    const kinds = GarlandShow.two(this.settings.garlandShowFruits, this.shows);
    this.shows++;
    this.interrupted = false;
    this.pair = [-1, 1].map((side, i) => {
      const height = this.settings.fruitHeightShare * [1.5, 1.25][(i + this.shows) % 2];
      const character = new FruitCharacter(this.THREE, kinds[i], 9001 + i * 17 + this.shows % 5);
      this.scene.add(character.group);
      return { id: "show" + side, side, kind: kinds[i], character, height, x: side * SHOW.edge, z: -away, spot: middle + side * SHOW.gap / 2,
               size: 1, speed: 0, heading: 0, rock: 0, missingFor: 0, leaving: false };
    });
    this.go("coming");
  }

  act(people, seconds) {
    const t = this.partFor;
    if (this.part === "coming" && this.pair.every((p) => p.x === p.spot)) this.go("apart");
    else if (this.part === "apart" && t > SHOW.apart) this.go("look");
    else if (this.part === "look" && t > SHOW.look) this.go("together");
    else if (this.part === "together" && t > SHOW.together) this.go("slip");
    else if (this.part === "slip" && t > SHOW.slip) this.go("again");
    else if (this.part === "again" && t > SHOW.again) this.go("bow");
    else if (this.part === "bow" && t > SHOW.bow) this.go("going");
    const behind = { apart: SHOW.apartBehind, slip: SHOW.apartBehind, together: SHOW.behind, again: SHOW.behind }[this.part];
    this.pair.forEach((p, i) => {
      const angle = behind === undefined ? 0.3
        : (SHOW.low + SHOW.high) / 2 - (SHOW.high - SHOW.low) / 2 * Math.cos((this.partFor * SHOW.tempo - i * behind) * 2 * Math.PI);
      const walking = this.part === "coming" || this.part === "going";
      p.leaving = this.part === "going";                 // (their garland draws back in under a second)
      if (walking) this.arms.delete(p.id);
      else this.arms.set(p.id, { "-1": { upper: -angle, fore: -angle }, "1": { upper: angle, fore: angle } });
      // walk to the spot, or off to the side they came from
      const goal = this.part === "going" ? p.side * SHOW.edge : p.spot;
      const step = Math.min(Math.abs(goal - p.x), (this.interrupted ? SHOW.hurry : SHOW.walk) * seconds);
      p.x += Math.sign(goal - p.x) * step;
      p.speed += ((seconds > 0 ? step / seconds : 0) - p.speed) * Math.min(1, seconds * 8);
      p.heading = goal > p.x ? Math.PI / 2 : -Math.PI / 2;
      // (a real person close by, or coming from that side: vanish here rather than walk past them)
      const inTheWay = (o) => Math.hypot(o.x - p.x, o.z - p.z) < SHOW.makeRoom || ((o.x - p.x) * p.side > 0 && Math.abs(o.z - p.z) < SHOW.makeRoom);
      if (this.interrupted && people.some(inTheWay)) p.vanish = true;
      if (p.vanish) p.size = Math.max(0, p.size - seconds * 5);
    });
    this.pair.forEach((p, i) => {
      const other = this.pair[1 - i], c = p.character;
      c.group.position.set(p.x, 0, p.z);
      c.group.scale.setScalar(Math.max(0.001, p.height * p.size));
      c.update(seconds, { speed: p.speed, heading: p.heading, arms: this.arms.get(p.id) || null,
                          lookAt: other ? new this.THREE.Vector3(other.x, other.height * 0.62, other.z) : null });
      c.joy = 0;                                         // (Garlands sets it again, straight after this, once they're joined: they smile)
    });
    if (this.part === "going" && this.pair.every((p) => p.size <= 0 || Math.abs(p.x) >= SHOW.edge)) this.clear();
  }

  clear() {
    for (const p of this.pair) { this.scene.remove(p.character.group); p.character.dispose(); }
    this.pair.length = 0;
    this.arms.clear();
    this.rules = new InTime(this.settings);
    // (after a whole show, a rest; after a real person, the meadow has to be empty for the full time again)
    this.nextIn = this.interrupted ? this.settings.garlandShowAfter : this.emptyFor + this.settings.garlandShowEvery;
    this.go("off");
  }

  // Where they stand, for the grass to bend out of the way.
  pushers() { return this.pair.map((p) => ({ x: p.x, z: p.z, radius: 0.25 * p.height * p.size })); }
}
