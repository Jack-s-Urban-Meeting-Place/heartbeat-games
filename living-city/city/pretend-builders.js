// pretend-builders.js: made-up people for trying Living City without the depth camera. Each follows a plan:
// walk to a spot, hold still for so many seconds, walk to the next, and round again from "loop".
//   living-city.html?demo          one person: three spots, then running round them all
//   ?demo=drive | race      storyboard 1: two people on winding ways, never stopping | four people running about
//   ?demo=settle            storyboard 2: two people drive in, stop and stay
//   ?demo=still | leave | pair | four      one standing still | two spots, one of them left alone | two sharing three spots | four, each staying put
//   ?demo=meet             two people build the five together, then meet at one tower after another (the second one always a little late)
//   ?demo=city | share      one person: five spots, then running round them | four people sharing the same five

const CITY_FIVE = [[-2.6, -5.4], [-0.9, -4.0], [1.1, -4.5], [2.8, -5.8], [0.1, -6.7]];
const BUILDER_PLANS = {
  drive: [
    { speed: 0.85, from: [-1.75, -2.4], loop: 1, stops: [[-1.95, -3.3], [-1.6, -4.1], [-0.9, -4.8], [-0.2, -5.6], [-1.2, -6.6], [-2.8, -5.8], [-3, -4.4]] },
    { speed: 1.6, from: [1.7, -2.4], loop: 1, stops: [[1.0, -3.1], [0.85, -3.8], [1.5, -4.5], [2.5, -4.9], [2.7, -5.6], [2.0, -6.3], [1.0, -6.6], [0.6, -5.4], [1.6, -3.6]] }
  ].map((w) => ({ ...w, stops: w.stops.map((stop) => [...stop, 0]) })),
  // storyboard 2: the same two drive in along bends, stop on the left and on the right, and stay
  settle: [
    { speed: 1.2, from: [-1.9, -2.3], loop: 3, stops: [[-1.6, -3.1, 0], [-0.75, -3.9, 0], [-0.75, -4.6, 0], [-1.5, -5.0, 1e9]] },
    { speed: 1.2, from: [1.7, -2.3], loop: 3, stops: [[0.75, -3.0, 0], [1.0, -3.6, 0], [2.1, -4.3, 0], [1.4, -5.1, 1e9]] }
  ],
  race: [0, 1, 2, 3].map((i) => ({ speed: 1.5 + i * 0.15, from: [i % 2 ? 4 : -4, -3.5 - i], loop: 0,
    stops: Array.from({ length: 9 }, (_, n) => [Math.sin(n * 2.4 + i * 1.6) * 2.6, -5 - Math.cos(n * 1.9 + i * 2.1) * 1.7, 0]) })),
  one: [{ speed: 1.6, from: [-4.5, -5], loop: 3, stops: [[-1.5, -5, 6], [1.7, -5.8, 6], [0.3, -3.9, 6], [-1.5, -5, 0], [1.7, -5.8, 0], [0.3, -3.9, 0]] }],
  // storyboard 4, alone: five spots, then round and round them (criss-cross, not always the same way)
  city: [{ speed: 1.6, from: [-5, -5.4], loop: 5, stops: [...CITY_FIVE.map(([x, z]) => [x, z, 5]), ...[0, 1, 2, 3, 4, 2, 0, 3, 1, 4].map((i) => [...CITY_FIVE[i], 0])] }],
  // the same five, shared: two start two each, the others one each, and everyone runs to the others' spots
  share: [[0, 4, 2, 1, 3], [1, 3, 0, 2, 4], [2, 0, 3, 4, 1], [3, 1, 4, 0, 2]].map((way, i) => (
    { speed: 1.6, from: [i % 2 ? 5 : -5, -4 - i * 0.8], loop: 2, stops: way.map((k, n) => [...CITY_FIVE[k], n < 2 ? 5 : 0]) })),
  // two people, the same five; once the towers are up they stop at the same ones together, one on each side
  meet: [-0.45, 0.45].map((side, i) => ({ speed: 1.6, from: [i ? 5 : -5, -4.4], loop: 42, stops: [
    ...(i ? [3, 2, 4] : [0, 1, 4]).map((k) => [...CITY_FIVE[k], 5]), ...Array.from({ length: 39 }, (_, n) => [...CITY_FIVE[(n * (i ? 3 : 2) + i) % 5], i && n === 38 ? 4 : 0]),
    ...[1, 0, 4, 3, 2].map((k) => [CITY_FIVE[k][0] + side, CITY_FIVE[k][1] + 0.1, 8])] })),
  // starts two, then only ever goes back to the second (what does the first look like, left alone?)
  leave: [{ speed: 1.6, from: [-4.5, -5], loop: 2, stops: [[-1.5, -5, 26], [1.5, -5, 26], [2.6, -6.6, 0], [1.5, -5, 0]] }],
  still: [{ speed: 1.2, from: [-4.5, -5], loop: 0, stops: [[-0.6, -5, 1e9]] }],
  pair: [
    { speed: 1.4, from: [-4.5, -5], loop: 0, stops: [[-1.5, -5, 6], [0.3, -3.9, 4]] },
    { speed: 1.4, from: [4.8, -6], loop: 0, stops: [[1.7, -5.8, 6], [0.3, -3.9, 0], [-1.5, -5, 2]] }
  ],
  four: [[-2.2, -5.4], [-0.6, -4.2], [1.1, -5.6], [2.5, -4.4]].map(([x, z], i) => (
    { speed: 1.2, from: [i < 2 ? -5 : 5, z - 0.5], loop: 0, stops: [[x, z, 1e9]] }))
};

class PretendBuilders {
  constructor(plan = "one") {
    this.walkers = (BUILDER_PLANS[plan] || BUILDER_PLANS.one).map((w, i) => ({
      ...w, id: 101 + i, x: w.from[0], z: w.from[1], next: 0, waited: 0, sway: i * 2 }));
  }
  update(seconds) {
    for (const w of this.walkers) {
      const [gx, gz, wait] = w.stops[w.next], dx = gx - w.x, dz = gz - w.z, far = Math.hypot(dx, dz), step = w.speed * seconds;
      if (far > step) {                                  // (a little curve in the way they walk: nobody goes dead straight)
        const bend = Math.min(0.5, far * 0.35);
        const ax = dx / far - (dz / far) * bend, az = dz / far + (dx / far) * bend, long = Math.hypot(ax, az);
        w.x += (ax / long) * step; w.z += (az / long) * step;
      } else {
        w.waited += seconds;
        if (w.waited >= wait) { w.waited = 0; w.next = w.next + 1 < w.stops.length ? w.next + 1 : w.loop; }
      }
      w.sway += seconds;
    }
    // (nobody stands perfectly still, and the camera's readings jiggle)
    return this.walkers.map((w) => ({ id: w.id, x: w.x + Math.sin(w.sway * 1.7) * 0.04, z: w.z + Math.sin(w.sway * 1.1) * 0.05 }));
  }
}
