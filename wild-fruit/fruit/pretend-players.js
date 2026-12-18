// pretend-players.js — made-up people for trying the fruit meadow without the depth camera: three people (two
// grown-ups and a child) wander about the meadow, and now and then one stops long enough to turn into a rock.
// Also two pretend tables (which become rocks). Positions are on the floor in metres (x right, z towards camera).

class PretendPlayers {
  constructor() {
    this.walkers = [
      { id: 101, height: 1.75, x: -1.2, z: -3.5, speed: 0.6, seed: 1 },
      { id: 102, height: 1.62, x: 1.4, z: -5.0, speed: 0.45, seed: 2 },
      { id: 103, height: 1.15, x: 0.2, z: -2.6, speed: 0.75, seed: 3 }
    ];
    for (const w of this.walkers) { w.goalX = w.x; w.goalZ = w.z; w.waitFor = 0; }
    this.random = makeRandom(5);
    this.things = [{ x: -2.2, z: -4.8, width: 1.3, top: 0.75 }, { x: 2.3, z: -7.2, width: 0.6, top: 0.9 }];
  }

  // People this moment: [{ id, x, z, height }]. Each walks to a random spot, then waits (sometimes long).
  update(seconds) {
    for (const w of this.walkers) {
      const dx = w.goalX - w.x, dz = w.goalZ - w.z, far = Math.hypot(dx, dz);
      if (far < 0.05) {
        w.waitFor -= seconds;
        if (w.waitFor <= 0) {
          w.goalX = (this.random() * 2 - 1) * 2.6;
          w.goalZ = -2.2 - this.random() * 6;
          w.waitFor = this.random() < 0.35 ? 8 + this.random() * 4 : this.random() * 1.5;   // long waits = rocks
        }
      } else {
        const step = Math.min(far, w.speed * seconds);
        w.x += (dx / far) * step;
        w.z += (dz / far) * step;
      }
    }
    return this.walkers.map((w) => ({ id: w.id, x: w.x, z: w.z, height: w.height }));
  }
}
