// pretend-players.js — made-up people for trying the fruit meadow without the depth camera: three people (two
// grown-ups and a child) wander about the meadow, and now and then one stops long enough to turn into a rock.
// Also two pretend tables (which become rocks). Positions are on the floor in metres (x right, z towards camera).
//
// Like real people, each one is a "lump" for a few seconds when they arrive (no skeleton yet: hasSkeleton false,
// so butterflies follow them; butterflies.js), then becomes a fruit in a puff of smoke. Now and then one walks out
// of the picture and comes back later as someone new, and every so often a runner dashes across too fast to be
// caught (a lump the whole way: just butterflies).

const PRETEND_LUMP_SECONDS = [2.5, 5];   // how long a new arrival is a lump before the "skeleton" is found
const PRETEND_RUN_EVERY = [14, 24];      // seconds between runners dashing across
const PRETEND_RUN_SPEED = 2.6;           // metres a second (a running child)
const PRETEND_LEAVE_CHANCE = 0.12;       // after each stop, the chance a walker walks out of the picture for a while

class PretendPlayers {
  constructor() {
    this.walkers = [
      { id: 101, height: 1.75, x: -1.2, z: -3.5, speed: 0.6, seed: 1 },
      { id: 102, height: 1.62, x: 1.4, z: -5.0, speed: 0.45, seed: 2 },
      { id: 103, height: 1.15, x: 0.2, z: -2.6, speed: 0.75, seed: 3 }
    ];
    this.random = makeRandom(5);
    this.nextId = 200;
    for (const w of this.walkers) { w.goalX = w.x; w.goalZ = w.z; w.waitFor = 0; w.lumpFor = this.lumpTime(); }
    this.runner = null;
    this.runIn = 6;                                      // (the first runner comes soon, so it's seen in the demo)
    this.things = [{ x: -2.2, z: -4.8, width: 1.3, top: 0.75 }, { x: 2.3, z: -7.2, width: 0.6, top: 0.9 }];
  }

  lumpTime() { const [a, b] = PRETEND_LUMP_SECONDS; return a + this.random() * (b - a); }

  // People this moment: [{ id, x, z, height, hasSkeleton }]. Each walks to a random spot, then waits (sometimes long).
  update(seconds) {
    const r = this.random;
    for (const w of this.walkers) {
      w.lumpFor -= seconds;
      if (w.away > 0) {                                  // (out of the picture for a while)
        w.away -= seconds;
        if (w.away <= 0) {                               // back, as someone new, from the side
          w.id = this.nextId++; w.x = w.goalX = (r() < 0.5 ? -1 : 1) * 4.5; w.z = w.goalZ = -3 - r() * 4;
          w.goalX = (r() * 2 - 1) * 2; w.waitFor = 0; w.lumpFor = this.lumpTime();
        }
        continue;
      }
      const dx = w.goalX - w.x, dz = w.goalZ - w.z, far = Math.hypot(dx, dz);
      if (far < 0.05) {
        if (w.leaving) { w.leaving = false; w.away = 5 + r() * 8; continue; }
        w.waitFor -= seconds;
        if (w.waitFor <= 0) {
          if (r() < PRETEND_LEAVE_CHANCE) { w.leaving = true; w.goalX = (w.x < 0 ? -1 : 1) * 6; w.goalZ = w.z; }
          else {
            w.goalX = (r() * 2 - 1) * 2.6;
            w.goalZ = -2.2 - r() * 6;
            w.waitFor = r() < 0.35 ? 8 + r() * 4 : r() * 1.5;   // long waits = rocks
          }
        }
      } else {
        const step = Math.min(far, w.speed * seconds);
        w.x += (dx / far) * step;
        w.z += (dz / far) * step;
      }
    }
    // a runner now and then: straight across, never caught
    this.runIn -= seconds;
    if (!this.runner && this.runIn <= 0) {
      const from = r() < 0.5 ? -1 : 1;
      this.runner = { id: this.nextId++, height: 1.2 + r() * 0.3, x: from * 5.5, z: -3 - r() * 3, dir: -from, wiggle: r() * 6 };
      const [a, b] = PRETEND_RUN_EVERY;
      this.runIn = a + r() * (b - a);
    }
    const people = this.walkers.filter((w) => !(w.away > 0))
      .map((w) => ({ id: w.id, x: w.x, z: w.z, height: w.height, hasSkeleton: w.lumpFor <= 0 }));
    if (this.runner) {
      const run = this.runner;
      run.x += run.dir * PRETEND_RUN_SPEED * seconds;
      run.wiggle += seconds;
      people.push({ id: run.id, x: run.x, z: run.z + Math.sin(run.wiggle * 1.3) * 0.4, height: run.height, hasSkeleton: false });
      if (Math.abs(run.x) > 6) this.runner = null;
    }
    return people;
  }
}
