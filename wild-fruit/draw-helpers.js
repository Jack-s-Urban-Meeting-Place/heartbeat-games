// draw-helpers.js — a small tool shared by Wild Fruit's files.

// A random-number maker that gives the SAME numbers every time for the same seed.
// The meadow uses it so its flowers, rocks and clouds are in the same places every time.
function makeRandom(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
