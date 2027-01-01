// ============================================================================
// test-living-city.mjs: Living City's rules, tested with pretend people, and pictures of how it looks
// ----------------------------------------------------------------------------
//   node tools/test-living-city.mjs                the rules only (about 35 s; needs nothing but Node.js)
//   node tools/test-living-city.mjs --pictures     then the page in a hidden browser: pictures at chosen moments
//   node tools/test-living-city.mjs --pictures --no-rules     the pictures alone (so both halves can run side by side)
//   node tools/test-living-city.mjs --layouts      also: ten random choices of where the spots are (measurements, a few seconds more)
//
// Options:
//   --break NAME    put a fault in on purpose, to see the test catch it: no-return, fast-sinking, chairs, slow-start, no-trips, no-duck (with --pictures),
//                   garden-on-road (gardens don't make way for roads), slow-farm (trees and road as slow as before run 10),
//                   no-neighbours (no road grows between two people who stay), alone-neighbours (it grows with only one there), no-way (nothing makes way for roads),
//                   alone-floors (one person alone gets a tower's extra floor), many-floors (a floor again and again without going away), blink-floors (a camera blink makes you new),
//                   still-trips (standing still counts as a trip), one-spot (one spot makes city everywhere)
//                   deaf-call (the line stays when the second person is there), jumpy-call (it always turns to whoever is nearest), no-room (things stand on the parking places),
//                   wrong-parcel (somebody else carries the missing piece), stuck-parcel (it stays on the truck when the call is over), tiny-parcel (all three with --pictures),
//                   low-tower (people at a tower don't get parking places in front, so it ducks; with --pictures)
//   --part 1/4      only a quarter of the rules, so four of these can run side by side (then nearly four times as fast)
//   --plan NAME     pictures of one plan only: drive, settle, race, one, still, leave, pair, four, city, meet, share (city/pretend-builders.js)
//   --out DIR       where pictures go (default test-output/); --size WxH (default 640x360)
//
// NOT tested by this: the real camera and helper, real speed, and whether it's fun.
// ============================================================================
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";
import vm from "node:vm";
import http from "node:http";
import path from "node:path";
import fs from "node:fs";

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf("--" + name); return i >= 0 ? args[i + 1] : fallback; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fault = opt("break", null);

// ---- the rules ----
const box = { window: {}, Math, Map, Set, console, LAYER_ACTORS: 0 };
vm.createContext(box);
for (const file of ["living-city/city/city-settings.js", "living-city/city/city-rules.js", "living-city/city/pretend-builders.js", "wild-fruit/draw-helpers.js", "living-city/city/city-view.js"]) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), box);
}
const { CityRules, PretendBuilders, CityView } = vm.runInContext("({ CityRules, PretendBuilders, CityView })", box);
const settings = { ...box.window.CITY_RULES };
if (fault === "no-return") settings.spotReach = -1;
if (fault === "fast-sinking") settings.sinkSlower = 0.5;
if (fault === "chairs") settings.walkedDistance = -1;
if (fault === "slow-start") settings.stopSeconds = 4;
if (fault === "garden-on-road") CityView.ROAD_CLEAR = -1;
if (fault === "slow-farm") { settings.dirtSeconds = 25; settings.growSeconds = [4, 12, 24, 60]; }
if (fault === "no-trips") settings.buildPerMetre = 0;
if (fault === "no-neighbours") settings.neighbourReach = 0;
if (fault === "no-way") CityView.HALF_ROAD = -9;
if (fault === "alone-neighbours") {                      // (every spot counts as having somebody there)
  const join = CityRules.prototype.joinNeighbours;
  CityRules.prototype.joinNeighbours = function (seconds) {
    const really = this.spots.map((spot) => spot.people);
    for (const spot of this.spots) spot.people = new Set([1]);
    join.call(this, seconds);
    this.spots.forEach((spot, i) => { spot.people = really[i]; });
  };
}
if (fault === "one-spot") settings.cityReach = 99;
if (fault === "alone-floors" || fault === "many-floors") {
  const lay = CityRules.prototype.layFloors;
  CityRules.prototype.layFloors = function (spot, seconds) {
    if (fault === "many-floors") for (const p of this.people.values()) p.laid.clear();
    else if (spot.people.size === 1) { const [id] = spot.people, p = this.people.get(id); if (p && spot.level >= 4 && !p.laid.has(spot) && spot.floors.length < settings.mostFloors) { p.laid.add(spot); spot.floors.push({ mark: 0, grown: 0 }); } }
    lay.call(this, spot, seconds);
  };
}
if (fault === "deaf-call") { const lay = CityRules.prototype.layFloors; CityRules.prototype.layFloors = function (spot, seconds) { const before = spot.calling; lay.call(this, spot, seconds); if (spot.people.size) spot.calling ??= before; }; }
if (fault === "jumpy-call") settings.callSeconds = 0;
if (fault === "no-room") { CityView.onPlaces = () => false; settings.placeSide = 0; }
if (fault === "blink-floors") { const arrive = CityRules.prototype.arrive; CityRules.prototype.arrive = function (f) { const p = arrive.call(this, f); p.laid = new Set(); return p; }; }
if (fault === "still-trips") {
  const grow = CityRules.prototype.growSpot;
  CityRules.prototype.growSpot = function (spot, seconds) {
    grow.call(this, spot, seconds);
    if (spot.people.size && Math.floor(this.time / 3) !== Math.floor((this.time - seconds) / 3)) this.build(spot, spot, [{ x: spot.x - 1, z: spot.z }, { x: spot.x + 1, z: spot.z }]);
  };
}

const STEP = 1 / 30;
let failed = 0;
const check = (good, text) => { console.log(`${good ? "ok  " : "FAIL"} ${text}`); if (!good) failed++; };
const levels = (rules) => rules.spots.map((spot) => spot.level.toFixed(1)).join(", ");
// people(t): who's on the floor at this time; watch(rules, t): called after every step
function play(seconds, people, watch = () => {}) {
  const rules = new CityRules(settings);
  for (let t = 0; t < seconds; t += STEP) { rules.update(people(t), STEP); watch(rules, t); }
  return rules;
}
const plan = (name) => { const b = new PretendBuilders(name); return () => b.update(STEP); };
// one person walking a list of [x, z, arrive at this time]
const walk = (path) => (t) => {
  let i = path.findIndex((q) => q[2] > t);
  if (i < 0) i = path.length - 1;
  const b = path[i], a = path[Math.max(0, i - 1)], k = b[2] > a[2] ? Math.min(1, (t - a[2]) / (b[2] - a[2])) : 1;
  return [{ id: 1, x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k }];
};

// (--part 2/4: every fourth check, starting with the second, so that four of these can run side by side)
const [part, parts] = opt("part", "1/1").split("/").map(Number);
let block = 0;
const mine = () => block++ % parts === part - 1;

if (!args.includes("--no-rules")) {
if (mine()) { // starting
  let first = null, three = null;
  play(40, walk([[-4, -5, 0], [-1, -5, 2], [-1, -5, 99]]), (r, t) => { if (first === null && r.spots.length && r.spots[0].level > 0.02) first = t - 2; });
  check(first !== null && first <= 2, `alone: something appears ${first === null ? "never" : first.toFixed(1) + " s"} after stopping (limit 2 s)`);
  play(60, plan("one"), (r, t) => { if (three === null && r.spots.filter((spot) => spot.level > 0.5).length >= 3) three = t; });
  check(three !== null && three <= 30, `alone: three spots growing after ${three === null ? "never" : three.toFixed(1) + " s"} (limit 30 s)`);
}
if (mine()) { // standing still
  let top = null;
  const r = play(300, plan("still"), (r, t) => { if (top === null && r.spots[0] && r.spots[0].level >= 3) top = t; });
  check(r.spots.length === 1 && r.spots[0].level <= 3, `standing still 5 minutes: ${r.spots.length} spot, level ${levels(r)} (most: 3), reached after ${top && top.toFixed(0)} s`);
}
if (mine()) { // coming back: two spots started the same way; afterwards one is run back through every 10 s, the other never
  const path = [[-4, -5, 0], [-2, -5, 2], [-2, -5, 10], [2, -5, 13], [2, -5, 21]];
  for (let t = 24; t < 84; t += 10) path.push([2, -7.5, t], [2, -5, t + 3], [3.6, -4, t + 6]);
  let most = 0;
  const r = play(80, walk(path), (r) => { most = Math.max(most, r.spots.length); });
  const at = (x) => r.spots.find((spot) => Math.abs(spot.x - x) < 0.3 && Math.abs(spot.z + 5) < 0.3), left = at(-2), visited = at(2);
  check(most === 2, `coming back: running and turning starts no spots by accident (${most} spots, 2 meant)`);
  check(visited && left && visited.level - left.level >= 1, `coming back: run through 6 times ${visited && visited.level.toFixed(2)}, left alone ${left && left.level.toFixed(2)} (must be 1 or more ahead)`);
}
if (mine()) { // sinking: grow to the top, then leave
  const s = settings, r = new CityRules(settings), here = walk([[-4, -5, 0], [0, -5, 3], [0, -5, 99]]);
  let t = 0, grew = 0, wildest = 0, shrank = false;
  for (; !(r.spots[0] && r.spots[0].level >= 3) && t < 200; t += STEP) r.update(here(t), STEP);
  grew = t - 3;
  const spot = r.spots[0]; let trees = spot.trees, sank = 0;
  for (; spot.level > 0 && sank < 3000; sank += STEP) { r.update([], STEP); if (spot.trees < trees) shrank = true; trees = spot.trees; wildest = spot.wild; }
  check(sank > grew, `sinking: grew in ${grew.toFixed(0)} s, gone after ${sank.toFixed(0)} s`);
  check(!shrank && trees > 0.3 && r.spots.includes(spot), `trees stay when the house has gone (${trees.toFixed(2)} grown), garden wild ${wildest.toFixed(1)}`);
}
if (mine()) { // things that aren't people, and the camera blinking
  const jiggle = (n) => (Math.sin(n * 12.9898) * 43758.5453 % 1) * 0.1;
  const r = play(300, (t) => [{ id: 7, x: 1 + jiggle(t), z: -6 + jiggle(t + 5) }]);
  check(!r.spots.length && ![...r.people.values()].some((p) => p.real), `a chair for 5 minutes: ${r.spots.length} spots`);
  const b = play(40, (t) => { const [p] = walk([[-4, -5, 0], [0, -5, 3], [0, -5, 99]])(t); return t > 15 && t < 17 ? [] : [{ ...p, id: t < 16 ? 1 : 2 }]; });
  check(b.spots.length === 1 && b.spots[0].people.size === 1, "the camera loses someone for 2 s at their house: it's still theirs");
}
if (mine()) { // an hour of four busy people: nothing builds up
  let most = 0, points = 0, seed = 5;
  const random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const walkers = [1, 2, 3, 4].map((id) => ({ id, x: 0, z: -5, gx: 0, gz: -5, wait: 0 }));
  const r = play(3600, () => walkers.map((w) => {
    const far = Math.hypot(w.gx - w.x, w.gz - w.z), step = 1.5 * STEP;
    if (far > step) { w.x += (w.gx - w.x) / far * step; w.z += (w.gz - w.z) / far * step; }
    else if ((w.wait -= STEP) < 0) { w.gx = random() * 7 - 3.5; w.gz = -3 - random() * 6; w.wait = random() * 6; }
    return { id: w.id, x: w.x, z: w.z };
  }), (r) => { most = Math.max(most, r.spots.length); points = Math.max(points, r.trails.reduce((n, l) => n + l.points.length, 0)); });
  check(most <= settings.mostSpots && r.roads.length <= settings.mostRoads, `an hour with four people: at most ${most} spots, ${r.roads.length} roads, ${points} loose track pieces`);
  const bad = [...r.spots].some((spot) => !Number.isFinite(spot.level + spot.x + spot.z + spot.trees + spot.wild));
  check(!bad, "every number is a number");
}
if (mine()) { // the whole city (storyboard 4): only trips between spots make it
  const percent = (n) => `${Math.round(n * 100)}%`, FULL = 0.8, tall = (r) => r.spots.filter((spot) => spot.level > 3.05).length;
  const full = (name) => { let when = null; const r = play(300, plan(name), (r, t) => { if (when === null && r.cityShare() >= FULL) when = t; }); return { r, when, share: r.cityShare() }; };
  const one = full("city"), four = full("share"), say = (w) => (w === null ? "never" : `${w.toFixed(0)} s`);
  check(one.when !== null, `one person running round five spots: ${percent(FULL)} city after ${say(one.when)} (limit 300 s); at 5 minutes ${percent(one.share)}, ${tall(one.r)} towers`);
  check(one.when !== null && four.when !== null && four.when <= one.when / 2, `four people sharing the same five: after ${say(four.when)} (limit: half of one person's time)`);
  for (const [name, who] of [["still", "one person standing still"], ["four", "four people, each staying put"]]) {
    const r = play(300, plan(name)), between = r.lots.reduce((n, lot) => n + lot.fill, 0);
    check(between < 0.01 && !tall(r), `${who} 5 minutes: ${between.toFixed(1)} lots of city between the spots, ${tall(r)} towers (must be none)`);
  }
  let two = 0;                                           // (the best of several distances apart)
  for (const apart of [1, 1.6, 2.2, 2.8]) {
    const path = [[-5, -5.4, 0], [-apart, -5.4, 4], [-apart, -5.4, 20], [apart, -5.4, 24], [apart, -5.4, 40]];
    for (let t = 44; t < 340; t += 8) path.push([-apart, -5.4, t], [apart, -5.4, t + 4]);
    two = Math.max(two, play(330, walk(path)).cityShare());
  }
  check(two <= 0.6, `running between only two spots for 5 minutes: at most ${percent(two)} city (limit 60%)`);
  const s = one.r, top = s.cityShare(); let sank = 0;
  for (; s.cityShare() > top / 2 && sank < 3000; sank += STEP) s.update([], STEP);
  check(one.when !== null && sank > one.when / 2, `everyone leaves the whole city: half of it is gone after ${sank.toFixed(0)} s (it took ${say(one.when)} to grow)`);
}
if (mine()) { // storyboard 2: a house (not yet a hotel), two trees taller than it, a whole garden, a dirt road and its car, all at once
  const HOUSE = 0.56, isFarm = (r, spot) => {
    const trees = CityView.planFor(spot).trees.slice(0, 2);
    return spot.level >= 0.7 && CityView.bigGrown(spot) === 0 && trees.every((tree, i) => tree.tall * CityView.treeGrown(spot, i) > HOUSE + 0.04) &&
      CityView.gardens(spot).every((bed) => bed.grown > 0.9) && r.roads.some((road) => road.to === spot && road.worn >= CityView.CAR_FROM);
  };
  const farmTimes = (name, seconds) => {
    const lasted = new Map();
    play(seconds, plan(name), (r) => { for (const spot of r.spots) lasted.set(spot.id, (lasted.get(spot.id) || 0) + (isFarm(r, spot) ? STEP : 0)); });
    return [...lasted.values()];
  };
  const stay = farmTimes("settle", 60);
  check(stay.length === 2 && Math.min(...stay) >= 8, `storyboard 2: standing still, house, trees, garden, road and car are there together for ${stay.map((n) => n.toFixed(1)).join(" and ")} s (at least 8 s)`);
  for (const name of ["one", "city", "share"]) console.log(`note storyboard 2 in the first 2 minutes, plan "${name}" (running about): ${farmTimes(name, 120).map((n) => n.toFixed(1)).join(", ")} s at each spot`);
  // four people wandering from place to place, ten times: no vegetable stands on a road
  let looked = 0, onRoad = 0, left = [];
  for (let seed = 1; seed <= 10; seed++) {
    let n = seed * 7919;
    const random = () => { n = (n * 1664525 + 1013904223) % 4294967296; return n / 4294967296; };
    const walkers = [1, 2, 3, 4].map((id) => ({ id, x: id % 2 ? 5 : -5, z: -5, gx: 0, gz: -5, wait: 0 }));
    const r = play(60, () => walkers.map((w) => {
      const far = Math.hypot(w.gx - w.x, w.gz - w.z), step = 1.5 * STEP;
      if (far > step) { w.x += (w.gx - w.x) / far * step; w.z += (w.gz - w.z) / far * step; }
      else if ((w.wait -= STEP) < 0) { w.gx = random() * 6 - 3; w.gz = -3.4 - random() * 4; w.wait = random() * 6; }
      return { id: w.id, x: w.x, z: w.z };
    }));
    for (const spot of r.spots) {
      const plants = CityView.plants(spot, r);
      left.push(plants.length);
      for (const plant of plants) {
        looked++;
        // (the road's points are about 0.12 m apart, so the nearest of them is near enough)
        if (r.roads.some((road) => road.worn > 0 && r.farFrom(plant, road.points) < 0.24)) onRoad++;
      }
    }
  }
  check(looked > 500 && !onRoad, `gardens: ${onRoad} of ${looked} vegetables on a road, in ten random games (must be none)`);
  console.log(`note gardens: roads leave ${Math.round((left.reduce((a, b) => a + b, 0) / left.length / 36) * 100)}% of the vegetables; ${left.filter((k) => k < 9).length} of ${left.length} gardens have nearly none left`);
}
// what the drawing does between the pictures: houses and trees make way, fields are chosen (watch(rules, t) for play)
const drawn = () => { let next = 0; return (r, t) => { if (t < next) return; next = t + 0.25; r.keepClear = CityView.keepClear; for (const spot of r.spots) CityView.makeWay(spot, r, 0.25); }; };
const joined = (r) => r.roads.filter((road) => road.laid >= 1).length;
if (mine()) { // storyboard 3: two people stop and stay
  const see = drawn(), isTown = (r) => r.spots.length === 2 && joined(r) === 1 && r.roads.every((road) => road.worn > 1.9) && r.spots.every((spot) =>
    CityView.bigGrown(spot) > 0.95 && CityView.parking(spot).grown > 0.95 && CityView.parked(spot, r).length >= 2 && [0, 1, 2, 3].filter((i) => CityView.houseGrown(spot, i) > 0.95).length >= 2 &&
    (spot.fields || []).filter((field) => CityView.fieldGrown(spot, field) > 0.95).length >= 2);
  let when = null, met = null;
  play(90, plan("settle"), (r, t) => { see(r, t); if (met === null && joined(r)) met = t; if (when === null && isTown(r)) when = t; });
  const say = (w) => (w === null ? "never" : `after ${w.toFixed(0)} s`);
  check(when !== null && when <= 60, `storyboard 3: two people stay; their road joins ${say(met)}, and hotel, factory, highway, houses, parking lots and fields are all there ${say(when)} (limit 60 s)`);
}
if (mine()) { // the road between neighbours takes two people, there at the same time, until it's joined
  const stay = (id, x, from, to) => (t) => (t < from || t > to + 4 ? [] : [{ id, x: t < from + 2 ? x * (3 - (t - from)) : t < to ? x : x * (1 + (t - to)), z: -5 }]);
  const between = (...who) => {
    let most = 0;
    const see = drawn(), r = play(120, (t) => who.flatMap((w) => w(t)), (r, t) => { see(r, t); most = Math.max(most, ...r.roads.map((road) => road.laid || 0)); });
    return { most, joined: joined(r), left: r.roads.filter((road) => road.laid !== undefined).length };
  };
  const both = between(stay(1, -1.4, 0, 99), stay(2, 1.4, 0, 99)), one = between(stay(1, -1.4, 0, 99));
  const after = between(stay(1, -1.4, 0, 40), stay(2, 1.4, 46, 99)), soon = between(stay(1, -1.4, 0, 99), stay(2, 1.4, 0, 27)), far = between(stay(1, -2.4, 0, 99), stay(2, 2.4, 0, 99));
  check(both.joined === 1, `neighbours who both stay: ${both.joined} road joins them (must be 1)`);
  check(!one.most && !after.most, `a road by itself with one person: ${one.most}; with two who were never there together: ${after.most} (must be none)`);
  check(soon.most > 0.1 && soon.most < 1 && !soon.left, `one leaves too soon: it got ${Math.round(soon.most * 100)}% of the way, and shrank back (${soon.left} left)`);
  check(!far.most, `neighbours 4.8 m apart (too far): ${far.most}`);
}
if (mine()) { // sixty random pairs who walk in, stop and stay: does the road between them find a good way?
  let made = 0, near = 0, through = 0, park = 0, out = 0, whole = 0, longest = 0, seed = 77;
  const random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  for (let i = 0; i < 60; i++) {
    const at = [0, 1].map(() => { const z = -3.6 - random() * 3.6; return [(random() * 2 - 1) * 0.55 * -z, z]; }), apart = Math.hypot(at[0][0] - at[1][0], at[0][1] - at[1][1]);
    if (apart < 1.4 || apart > settings.neighbourReach - 0.2) continue;
    near++;
    const from = at.map(([x]) => (random() < 0.5 ? [x + random() - 0.5, -2.2] : [x < 0 ? -5 : 5, -4 - random() * 2])), see = drawn();
    const r = play(60, (t) => at.map(([x, z], n) => { const k = Math.min(1, t / 3), bend = Math.sin(k * Math.PI) * 0.4; return { id: n + 1, x: from[n][0] + (x - from[n][0]) * k + bend, z: from[n][1] + (z - from[n][1]) * k }; }), see);
    const road = r.roads.find((o) => o.laid !== undefined);
    if (!road || road.laid < 1) continue;
    made++; longest = Math.max(longest, road.long / apart);
    const middle = road.points.slice(1, -1);
    if (r.spots.some((spot) => r.farFrom(spot, middle) < 0.45)) through++;
    if (r.spots.some((spot) => CityView.parked(spot, r).length < 2)) park++;
    if (road.points.some((q) => q.z > -2.6)) out++;
    if (r.spots.every((spot) => [0, 1, 2, 3].filter((n) => CityView.houseGrown(spot, n) > 0.95).length >= 2 && (spot.fields || []).length >= 2)) whole++;
  }
  check(near > 20 && made === near && !through && !out, `${near} random pairs of neighbours who stay: ${made} joined, ${through} roads through a big building, ${out} out of the picture (must be all, none, none)`);
  console.log(`note the same pairs: ${park} lost most of a parking lot to a road; ${whole} of ${made} have two houses and two fields at both places; longest way round ${longest.toFixed(1)} times the distance`);
}
if (mine()) { // nothing stands on a road: people wander for 2 minutes and stop now and then (up to 25 s), twenty times
  let houses = 0, cars = 0, crops = 0, bad = { houses: 0, cars: 0, crops: 0 }, onPlace = 0, looked = 0, away = 0, roads = 0, through = 0, spots = 0, fields = 0;
  for (let seed = 1; seed <= 20; seed++) {
    let n = seed * 104729;
    const random = () => { n = (n * 1664525 + 1013904223) % 4294967296; return n / 4294967296; };
    const walkers = Array.from({ length: 2 + (seed % 3) }, (_, i) => ({ id: i + 1, x: i % 2 ? 5 : -5, z: -5, gx: 0, gz: -5, wait: 0 })), see = drawn();
    const r = play(120, () => walkers.map((w) => {
      const far = Math.hypot(w.gx - w.x, w.gz - w.z), step = 1.5 * STEP;
      if (far > step) { w.x += (w.gx - w.x) / far * step; w.z += (w.gz - w.z) / far * step; }
      else if ((w.wait -= STEP) < 0) { w.gz = -3.4 - random() * 4; w.gx = (random() * 2 - 1) * 0.6 * -w.gz; w.wait = random() * 25; }
      return { id: w.id, x: w.x, z: w.z };
    }), see);
    for (let i = 0; i < 4; i++) for (const spot of r.spots) CityView.makeWay(spot, r, 1);      // (time for the last ones to move)
    // the two parking places in front of a tower: if this spot became one now, would anything stand on them?
    for (const spot of r.spots.filter((o) => o.level > 2.9)) {
      const level = spot.level, on = (q) => [0, 1].some((n) => { const at = CityView.place(spot, n); return Math.abs(q.x - at.x) < 0.3 && Math.abs(q.z - at.z) < 0.4; });
      spot.level = 4; spot.wayFor = null;
      for (let i = 0; i < 4; i++) CityView.makeWay(spot, r, 1);
      const plan = CityView.planFor(spot);
      looked++;
      onPlace += plan.houses.filter((h) => !(h.away >= 1) && on({ x: spot.x + h.x, z: spot.z + h.z })).length + CityView.parked(spot, r).filter(on).length +
        plan.trees.filter((t) => !(t.away >= 1) && on({ x: spot.x + t.x, z: spot.z + t.z })).length + CityView.crops(spot, r).filter(on).length + CityView.plants(spot, r).filter((q) => CityView.gardens(spot)[q.bed].grown > 0 && on(q)).length;
      spot.level = level; spot.wayFor = null;
      for (let i = 0; i < 4; i++) CityView.makeWay(spot, r, 1);
    }
    const onRoad = (q, gap) => r.roads.some((road) => road.worn > 0 && r.farFrom(q, road.points) < gap);
    for (const spot of r.spots) {
      spots++; fields += (spot.fields || []).length;
      CityView.planFor(spot).houses.forEach((h, i) => {
        if (spot.level < 2.9) return;
        if (h.away) away++;
        if (CityView.houseGrown(spot, i) > 0) { houses++; if (onRoad({ x: spot.x + h.x, z: spot.z + h.z }, 0.42)) bad.houses++; }
      });
      if (CityView.parking(spot).grown > 0) for (const car of CityView.parked(spot, r)) { cars++; if (onRoad(car, 0.33)) bad.cars++; }
      for (const crop of CityView.crops(spot, r)) { crops++; if (onRoad(crop, 0.33)) bad.crops++; }
    }
    for (const road of r.roads) if (road.laid !== undefined) { roads++; if (r.spots.some((spot) => spot.level > 2.1 && r.farFrom(spot, road.points) < 0.5 && r.farFrom(spot, [road.points[0], road.points[road.points.length - 1]]) > 0.1)) through++; }
  }
  check(houses > 60 && cars > 60 && crops > 500 && !bad.houses && !bad.cars && !bad.crops, `on a road, in twenty random games: ${bad.houses} of ${houses} houses, ${bad.cars} of ${cars} parked cars, ${bad.crops} of ${crops} pieces of field (must be none)`);
  check(looked > 60 && !onPlace, `the parking places in front of ${looked} towers: ${onPlace} things stand on them (must be none)`);
  console.log(`note the same games: ${away} houses found no room; ${fields} fields at ${spots} spots; ${roads} roads between neighbours, ${through} of them through a big building`);
}
if (mine()) { // meeting at a finished tower: a floor for each person there, and only when there are two
  const towers = () => { const r = play(200, plan("city")); r.update([], STEP); r.lost = []; return r; };      // (one person's whole city, and they've gone)
  const [X, Z] = [-0.9, -4.0];
  const goOn = (r, seconds, ...who) => { for (let t = 0; t < seconds; t += STEP) r.update(who.flatMap((w) => w(t)), STEP); return r.spots.find((spot) => Math.hypot(spot.x - X, spot.z - Z) < 0.3); };
  // walks in from the side, stops beside the tower from "from" to "to", and goes off again
  const stop = (id, side, from, to) => (t) => (t < from - 2 || t > to + 2 ? [] : [{ id, x: X + side * (0.45 + 1.6 * Math.max(0, from - t, t - to)), z: Z }]);
  const floors = (spot) => spot.floors.filter((floor) => floor.grown >= 1).length;
  const solo = play(300, plan("city")), stood = towers(), waits = goOn(stood, 20, stop(1, -1, 3, 99));
  check(solo.spots.every((spot) => !spot.floors.length) && !waits.floors.length && waits.waiting === 1, `extra floors for one person alone: ${solo.spots.reduce((n, spot) => n + spot.floors.length, 0)} running about, ${waits.floors.length} standing there (must be none); their floor hangs from the crane: ${waits.waiting === 1}`);
  const apart = goOn(towers(), 40, stop(1, -1, 3, 12), stop(2, 1, 14, 24));
  check(!apart.floors.length, `two people at the same tower, one after the other: ${apart.floors.length} floors (must be none)`);
  let when = null;
  const r = towers(), one = stop(1, -1, 3, 99), two = stop(2, 1, 8, 99);
  let spot = null;
  for (let t = 0; t < 40; t += STEP) { r.update([...one(t), ...two(t)], STEP); spot = r.spots.find((o) => Math.hypot(o.x - X, o.z - Z) < 0.3); if (when === null && floors(spot) === 2) when = t - 8; }
  check(when !== null && when <= 5 && spot.floors.length === 2, `two people meet at a tower: both floors ${when === null ? "never" : when.toFixed(1) + " s"} after the second one stops (limit 5 s); after 30 s together, ${spot.floors.length} floors (must be 2)`);
  // (the camera loses the second one for a second, and finds them again under a new number)
  const blink = goOn(towers(), 30, stop(1, -1, 3, 99), (t) => (t > 15 && t < 16 ? [] : stop(2, 1, 5, 99)(t).map((p) => ({ ...p, id: t < 16 ? 2 : 9 }))));
  check(blink.floors.length === 2, `the same, and the camera loses one of them for a second: ${blink.floors.length} floors (must be 2)`);
  const again = goOn(towers(), 60, stop(1, -1, 3, 99), (t) => [5, 20, 35].flatMap((from) => stop(2, 1, from, from + 6)(t)));
  check(again.floors.length === 4, `the second one goes away and comes back twice: ${again.floors.length} floors (must be 4: one for whoever stayed, three for the other)`);
  const crowdRules = towers(), crowd = goOn(crowdRules, 90, stop(1, -1, 3, 99), (t) => [0, 1, 2, 3, 4, 5, 6].flatMap((n) => stop(2, 1, 5 + n * 11, 11 + n * 11)(t)));
  check(crowd.floors.length === settings.mostFloors, `coming back again and again: ${crowd.floors.length} floors (most: ${settings.mostFloors})`);
  let gone = 0;
  for (; crowd.floors.length && gone < 999; gone += STEP) crowdRules.update([], STEP);
  check(gone > 60 && gone < 300 && crowd.level > 3.9, `everyone leaves: the extra floors are gone after ${gone.toFixed(0)} s, and only then does the tower sink (level ${crowd.level.toFixed(1)})`);
  // while one waits, a line calls somebody: only while there's one waiting and somebody else to come; it stops when they're there
  {
    const rules = towers(), calls = (t, ...who) => { rules.update(who.flatMap((w) => w(t)), STEP); return rules.spots.find((o) => Math.hypot(o.x - X, o.z - Z) < 0.3).calling; };
    const far = (id, x) => (t) => [{ id, x: x + Math.sin(t), z: -5.5 + Math.cos(t) }];                    // (drives round and round over there)
    let t = 0, alone = 0, never = 0, wrong = 0, late = 0, idle = 0;
    for (; t < 10; t += STEP) if (calls(t, stop(1, -1, 3, 99)) !== null) alone++;
    for (; t < 20; t += STEP) { const who = calls(t, stop(1, -1, 3, 99), far(2, 3.4), far(3, -3.4)); if (t > 11) { if (who === null) never++; if (who === 2) wrong++; } }      // (3 is nearer)
    for (; t < 40; t += STEP) { const who = calls(t, stop(1, -1, 3, 99), stop(2, 1, 25, 99), far(3, -3.4)); if (t > 26 && who !== null) late += STEP; }                    // (2 stops at 25, and needs 1 s to count as standing)
    const empty = towers();
    for (t = 0; t < 20; t += STEP) { empty.update([...far(2, 3.4)(t), ...far(3, -3.4)(t)], STEP); if (empty.spots.some((spot) => spot.calling !== null)) idle++; }
    check(!alone && !idle && !never && !wrong && late <= 0.5, `the line that calls: with nobody to call ${alone}, with nobody waiting ${idle}, missing ${never}, to the wrong one ${wrong} pictures (must be none); still there ${late.toFixed(1)} s after the second one stands (limit 0.5 s)`);
  }
  const cities = [solo, stood, crowdRules], built = cities.reduce((n, o) => n + o.lots.filter((lot) => lot.fill > 0.3 && !lot.underRoad && o.spots.some((spot) => spot.level >= 4 && Math.abs(lot.x - spot.x) < 0.65 && Math.abs(lot.z - spot.z - CityView.PLACE.front) < 0.55)).length, 0);
  check(!built, `city built on the parking places of finished towers: ${built} lots (must be none)`);
  // by accident: four people wander round the finished city for 3 minutes, stopping now and then (up to 6 s); ten times
  const got = []; let calling = 0, turns = 0, loaded = 0;
  for (let seed = 1; seed <= 10; seed++) {
    let n = seed * 6151;
    const random = () => { n = (n * 1664525 + 1013904223) % 4294967296; return n / 4294967296; }, rules = towers();
    const walkers = [1, 2, 3, 4].map((id) => ({ id, x: id % 2 ? 5 : -5, z: -5, gx: 0, gz: -5, wait: 0 }));
    let most = 0; const was = new Map();
    for (let t = 0; t < 180; t += STEP) {
      rules.update(walkers.map((w) => {
        const far = Math.hypot(w.gx - w.x, w.gz - w.z), step = 1.5 * STEP;
        if (far > step) { w.x += (w.gx - w.x) / far * step; w.z += (w.gz - w.z) / far * step; }
        else if ((w.wait -= STEP) < 0) { w.gz = -3.4 - random() * 4; w.gx = (random() * 2 - 1) * 0.6 * -w.gz; w.wait = random() * 6; }
        return { id: w.id, x: w.x, z: w.z };
      }), STEP);
      most = Math.max(most, rules.spots.reduce((sum, spot) => sum + spot.floors.length, 0));
      for (const w of walkers) if (rules.spots.some((spot) => spot.calling === w.id)) loaded += STEP / walkers.length;
      for (const spot of rules.spots) {                  // (how often does a line turn from one person to another?)
        if (spot.calling === null) { was.delete(spot); continue; }
        calling += STEP;
        if (was.has(spot) && was.get(spot) !== spot.calling) turns++;
        was.set(spot, spot.calling);
      }
    }
    got.push(most);
  }
  console.log(`note four people wandering for 3 minutes in a finished city, ten games: ${got.join(", ")} extra floors by accident`);
  check(calling > 60 && turns / (calling / 60) <= 6, `the same games: lines for ${Math.round(calling / 30)}% of the time (all towers added up), and in each minute of line they turn to someone else ${(turns / (calling / 60)).toFixed(1)} times (limit 6)`);
  const share = Math.round(loaded / 18);                 // (ten games of 180 s, in %)
  check(share <= 40, `the same games: each person is being called, and carries a piece of tower, ${share}% of the time (limit 40%)`);
  const meet = play(240, plan("meet"));
  console.log(`note plan "meet" after 4 minutes: floors ${meet.spots.map((spot) => spot.floors.length).join(", ")}`);
}
if (mine()) { // measurements (no rule)
  const kept = play(1800, plan("city"));
  console.log(`note one person running for half an hour: ${Math.round(kept.cityShare() * 100)}% city, levels ${levels(kept)}`);
  for (const name of ["one", "still", "pair", "four"]) console.log(`note after 3 minutes, plan "${name}": levels ${levels(play(180, plan(name)))}`);
  const pace = (name) => [30, 60, 90, 120, 180, 240].map((t) => `${Math.round(play(t, plan(name)).cityShare() * 100)}%`).join(", ");
  for (const name of ["one", "city", "pair", "share"]) console.log(`note city after 30, 60, 90, 120, 180, 240 s, plan "${name}": ${pace(name)}`);
}
}

if (args.includes("--layouts")) {                        // (the plans' spots were picked by hand, which flatters the result)
  const random = (seed) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const place = (r) => { const z = -3.4 - r() * 4; return [(r() * 2 - 1) * 0.62 * -z, z]; };
  // so many people start so many spots (5 s each), then run between them; no spots: they wander, stopping now and then
  const go = (seed, people, howMany, speed) => {
    const r = random(seed * 7919 + 3), spots = []; let when = null;
    for (let i = 0; i < 5; i++) r();
    for (let tries = 0; spots.length < howMany && tries < 9999; tries++) { const q = place(r); if (spots.every((o) => Math.hypot(q[0] - o[0], q[1] - o[1]) > 1.5)) spots.push(q); }
    const walkers = Array.from({ length: people }, (_, i) => ({ id: i + 1, x: i % 2 ? 5 : -5, z: -5, goal: null, wait: 0, trips: 0, at: 0 }));
    const rules = play(300, () => walkers.map((w) => {
      if (!w.goal && !howMany) { w.goal = place(r); w.wait = r() < 0.3 ? r() * 4 : 0; }
      else if (!w.goal) {
        const first = w.trips++ * people + w.id - 1;
        w.at = first < howMany ? first : (w.at + 1 + Math.floor(r() * (howMany - 1))) % howMany;
        w.wait = first < howMany ? 5 : 0; w.goal = spots[w.at];
      }
      const dx = w.goal[0] - w.x, dz = w.goal[1] - w.z, far = Math.hypot(dx, dz), step = speed * STEP;
      if (far > step) { w.x += (dx / far) * step; w.z += (dz / far) * step; } else if ((w.wait -= STEP) <= 0) w.goal = null;
      return { id: w.id, x: w.x, z: w.z };
    }), (rules, t) => { if (when === null && rules.cityShare() >= 0.8) when = Math.round(t); });
    return { when: when === null ? "-" : when, share: Math.round(rules.cityShare() * 100) };
  };
  for (const [who, people, howMany, speed] of [["one, 3 spots", 1, 3, 1.6], ["one, 4 spots", 1, 4, 1.6], ["one, 5 spots", 1, 5, 1.6], ["one, 7 spots", 1, 7, 1.6],
    ["one, 5 spots, slow (0.8 m/s)", 1, 5, 0.8], ["four, 5 spots", 4, 5, 1.6], ["one wandering", 1, 0, 1.6], ["four wandering", 4, 0, 1.6]]) {
    const all = Array.from({ length: 10 }, (_, i) => go(i + 1, people, howMany, speed));
    console.log(`note ten layouts, ${who}: 80% city after ${all.map((a) => a.when).join(", ")} s; at 5 minutes ${all.map((a) => a.share).join(", ")}%`);
  }
}

// ---- pictures ----
if (args.includes("--pictures")) {
  const require = createRequire(import.meta.url);
  let playwright;
  try { playwright = require("playwright"); }
  catch { playwright = require(path.join(execSync("npm root -g").toString().trim(), "playwright")); }
  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
  const server = http.createServer((request, response) => {
    const file = path.join(root, decodeURIComponent(new URL(request.url, "http://x").pathname));
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { response.writeHead(request.method === "POST" ? 204 : 404); response.end(); return; }
    response.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(response);
  });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  const outDir = opt("out", "test-output"), [width, height] = opt("size", "640x360").split("x").map(Number);
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await playwright.chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const moments = { drive: [4.4, 9], settle: [16, 24, 30, 60], race: [6, 12], one: [2.2, 7, 12, 40, 100, 160], still: [120], leave: [54, 90, 150], pair: [90], four: [30, 120], city: [40, 80, 140, 240, 242], meet: [120, 180], share: [60, 120] };
  // (the plans side by side, so all of them take about as long as the longest)
  await Promise.all((opt("plan", null) ? [opt("plan")] : Object.keys(moments)).map(async (name) => {
    const page = await browser.newPage({ viewport: { width, height } }), errors = [];
    page.setDefaultTimeout(60000);
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/living-city/living-city.html?demo=${name}&hold`);
    // (an error while the page starts: say so straight away, instead of waiting for a page that never gets ready)
    let ready = false;
    for (let tries = 0; tries < 200 && !ready && !errors.length; tries++) { ready = await page.evaluate(() => !!window.livingCity); if (!ready) await page.waitForTimeout(200); }
    if (!ready) { check(false, `plan "${name}" didn't start: ${errors.join(" | ") || "not ready after 40 s"}`); await page.close(); return; }
    let at = 0;
    for (const moment of moments[name]) {
      const now = await page.evaluate((seconds) => window.livingCity.skip(seconds), moment - at);
      at = moment;
      const picture = path.join(outDir, `living-city-${name}-${moment}.png`);
      await page.screenshot({ path: picture });
      console.log(`${name} at ${moment} s`, JSON.stringify(now), picture);
    }
    if (name === "meet") {                               // while people stand at a tower: is it at its full height, and can their trucks be seen?
      const at = await page.evaluate(async (low) => {
        const THREE = await import(new URL("../wild-fruit/vendor/three/three.module.js", document.baseURI).href), { rules, view, skip, camera } = window.livingCity;
        if (low === "low-tower") view.givePlaces = () => {};
        const meshes = Object.values(view.kinds).map((kind) => kind.mesh), eye = camera.getWorldPosition(new THREE.Vector3()), ray = new THREE.Raycaster(), stood = new Map(), high = [];
        ray.layers.enableAll();
        let trucks = 0, seen = 0;
        // (the piece of tower that somebody who's called carries: who has it, which shapes it's made of, and for how long after the call)
        const boxes = view.kinds.box, pieces = new Map(), piece = { wrong: 0, late: 0, high: 0, looks: 0, seen: 0, cabs: 0, cabHidden: 0, small: 99 }, lateFor = new Map(), draw = view.parcel, drive = view.truck;
        if (low === "tiny-parcel") CityView.PARCEL = { wide: 0.12, tall: 0.06, long: 0.1 };
        view.parcel = function (id, p, t, ...rest) {
          const before = t.carry || 0, from = boxes.used, called = rules.spots.some((spot) => spot.calling === id);
          if (low === "stuck-parcel" && before > 0.9) this.called.set(id, rules.spots[0]);
          if (low === "wrong-parcel") this.called = new Map([...rules.people.keys()].filter((other) => !this.called.has(other)).map((other) => [other, rules.spots[0]]));
          draw.call(this, id, p, t, ...rest);
          const mine = p.spot && p.spot.floors.some((floor) => floor.mark === p.mark && floor.grown < 1);
          if (!called && !mine && t.carry > before) piece.wrong++;
          lateFor.set(id, t.carry > 0 && !called && !mine ? (lateFor.get(id) || 0) + rest[2] : 0);
          piece.late = Math.max(piece.late, lateFor.get(id));
          if (t.carry > 0.9 && boxes.used > from) pieces.set(id, { from, to: boxes.used, truck: t.boxesFrom, riding: !mine }); else pieces.delete(id);
          if (mine && boxes.used > from) { const m = new THREE.Matrix4(); boxes.mesh.getMatrixAt(from, m); piece.high = Math.max(piece.high, m.elements[13]); }
        };
        view.truck = function (id, p, seconds) { const t = this.trucks.get(id); if (t) t.boxesFrom = boxes.used; drive.call(this, id, p, seconds); };
        // how big some of the boxes are on the screen (width x height of the rectangle round them)
        const onScreen = (from, to) => {
          const m = new THREE.Matrix4(), v = new THREE.Vector3(), x = [], y = [];
          for (let i = from; i < to; i++) { boxes.mesh.getMatrixAt(i, m); for (let c = 0; c < 8; c++) { v.set(c & 1 ? 0.5 : -0.5, c & 2 ? 1 : 0, c & 4 ? 0.5 : -0.5).applyMatrix4(m).project(camera); x.push(v.x); y.push(v.y); } }
          return { size: (Math.max(...x) - Math.min(...x)) * (Math.max(...y) - Math.min(...y)), inside: Math.max(...x.map(Math.abs), ...y.map(Math.abs)) < 1 };
        };
        const lookAtPieces = () => {
          for (const [id, its] of pieces) {
            if (!its.riding) continue;
            const body = onScreen(its.from, its.to), truck = onScreen(its.truck, its.from), m = new THREE.Matrix4(), spot = new THREE.Vector3();
            if (!body.inside) continue;                  // (half out of the picture: so is the person)
            piece.looks++;
            piece.small = Math.min(piece.small, body.size / truck.size);
            boxes.mesh.getMatrixAt(its.from, m);
            const hits = (x, y, z) => { spot.set(x, y, z).applyMatrix4(m); ray.set(eye, spot.clone().sub(eye).normalize()); return ray.intersectObjects(meshes, false); };
            const own = (hit) => hit.object === boxes.mesh && hit.instanceId >= its.from && hit.instanceId < its.to;
            if ([[0, 0.5], [-0.35, 0.3], [0.35, 0.3], [-0.35, 0.8], [0.35, 0.8]].filter(([x, y]) => { const hit = hits(x, y, 0)[0]; return hit && own(hit); }).length >= 2) piece.seen++;
            // the cab (the truck's third box): could it be seen if the piece weren't there?
            boxes.mesh.getMatrixAt(its.truck + 2, m);
            const cab = hits(0, 0.8, 0), isCab = (hit) => hit && hit.object === boxes.mesh && hit.instanceId >= its.truck + 2 && hit.instanceId < its.truck + 4;
            if (isCab(cab.find((hit) => !own(hit)))) { piece.cabs++; if (!isCab(cab[0])) piece.cabHidden++; }
          }
        };
        const clearOf = (t) => [[0, 0.38], [-0.11, 0.3], [0.11, 0.3], [-0.11, 0.18], [0.11, 0.18]].filter(([x, y]) => {
          const spot = new THREE.Vector3(t.x + x, y, t.z), far = spot.distanceTo(eye);
          ray.set(eye, spot.sub(eye).normalize());
          const hit = ray.intersectObjects(meshes, false)[0];
          return !hit || hit.distance > far - 0.45;
        }).length;
        for (let i = 0; i < 400; i++) {
          skip(0.25, false);
          for (const mesh of meshes) mesh.boundingSphere = mesh.boundingBox = null;
          for (const [id, p] of rules.people) {
            stood.set(id, p.spot && p.spot.level >= 4 ? (stood.get(id) || 0) + 0.25 : 0);
            if (stood.get(id) < 1.5) continue;           // (time to park)
            const full = 2 + CityView.FLOOR * p.spot.floors.length, t = view.trucks.get(id);
            high.push(1 - (p.spot.duck || 0) / full);
            trucks++;
            if (!t || t.size < 0.9) continue;
            if (clearOf(t) >= 2) seen++;
          }
        }
        high.sort((a, b) => a - b);
        // then the busiest case: one waits at the front tower, which stays up, while three others drive all over the field
        let n = 99, t = 0, drove = 0, hid = 0, longest = 0;
        const random = () => { n = (n * 1664525 + 1013904223) % 4294967296; return n / 4294967296; }, away = new Map();
        const drivers = [2, 3, 4].map((id) => ({ id, x: id % 2 ? 5 : -5, z: -6, gx: 0, gz: -6 }));
        rules.update([], 1 / 30); rules.lost = [];
        for (const spot of rules.spots) spot.floors = [];        // (a tower with no room for another floor calls nobody)
        PretendBuilders.prototype.update = (seconds) => {
          t += seconds;
          return [{ id: 1, x: -1.2 - 3 * Math.max(0, 1 - t), z: -3.5 }, ...drivers.map((w) => {
            const far = Math.hypot(w.gx - w.x, w.gz - w.z), step = 1.5 * seconds;
            if (far > step) { w.x += (w.gx - w.x) / far * step; w.z += (w.gz - w.z) / far * step; } else { w.gz = -3.4 - random() * 4; w.gx = (random() * 2 - 1) * 0.6 * -w.gz; }
            return { id: w.id, x: w.x, z: w.z };
          })];
        };
        skip(3);
        for (let i = 0; i < 360; i++) {
          skip(0.25, false);
          for (const mesh of meshes) mesh.boundingSphere = mesh.boundingBox = null;
          lookAtPieces();
          for (const [id, other] of view.trucks) {
            if (id === 1 || other.size < 0.9) continue;
            drove++;
            const hidden = clearOf(other) < 2 ? (away.get(id) || 0) + 0.25 : 0;
            if (hidden) hid++;
            away.set(id, hidden); longest = Math.max(longest, hidden);
          }
        }
        return { piece, drove, hid: Math.round((hid / drove) * 100), longest, trucks, seen: Math.round((seen / trucks) * 100), low: Math.round(high[0] * 100), enough: Math.round((high.filter((h) => h >= 0.85).length / high.length) * 100) };
      }, fault);
      check(at.trucks > 100 && at.enough >= 95 && at.seen >= 90, `people standing at a tower: it's at 85% of its height or more in ${at.enough}% of ${at.trucks} looks (limit 95%; lowest ${at.low}%), and their trucks can be seen in ${at.seen}% (limit 90%)`);
      check(at.hid <= 10 && at.longest <= 1, `one waits at the front tower while three drive about: the drivers are hidden in ${at.hid}% of ${at.drove} looks, for at most ${at.longest} s at once (limits 10%, 1 s)`);
      const c = at.piece, seen = Math.round((c.seen / c.looks) * 100), cab = Math.round((c.cabHidden / Math.max(1, c.cabs)) * 100);
      check(!c.wrong && c.late > 0 && c.late <= 0.5, `whoever is called carries the missing piece: picked up by somebody who isn't called ${c.wrong} times (must be 0), still there ${c.late.toFixed(2)} s after the call (limit 0.5 s)`);
      check(c.looks > 100 && seen >= 90 && cab <= 10 && c.small >= 1, `the piece can be seen in ${seen}% of ${c.looks} looks (limit 90%), hides its own truck's cab in ${cab}% of ${c.cabs} (limit 10%), and is at least ${c.small.toFixed(1)} times as big as the truck on the screen (limit 1)`);
      check(c.high > 1.9, `when the two have met, the piece goes up to ${c.high.toFixed(1)} m (the tower's top is at 2 m or more)`);
    }
    if (name === "meet") {                               // every tower with all its floors: does its top stay in the picture? (spots 4 m away or more)
      const top = await page.evaluate(async () => {
        const THREE = await import(new URL("../wild-fruit/vendor/three/three.module.js", document.baseURI).href), { rules, view, skip, camera } = window.livingCity;
        view.trucks.clear(); rules.update([], 1 / 30);
        for (const spot of rules.spots) { spot.level = 4; spot.floors = Array.from({ length: rules.s.mostFloors }, (_, i) => ({ mark: i, grown: 1 })); }
        view.mostTall = () => Infinity;
        for (let i = 0; i < 90; i++) view.update(rules, 1 / 30);
        // (the highest corner of any shape standing within 0.3 m of a tower's middle)
        let top = -9; const m = new THREE.Matrix4(), v = new THREE.Vector3();
        const { mesh, used } = view.kinds.box;
        for (let i = 0; i < used; i++) {
          mesh.getMatrixAt(i, m); v.setFromMatrixPosition(m);
          if (!rules.spots.some((spot) => Math.hypot(spot.x - v.x, spot.z - v.z) < 0.3)) continue;
          for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) top = Math.max(top, v.set(x, 1, z).applyMatrix4(m).project(camera).y);
        }
        return top;
      });
      check(top > 0.5 && top <= 1, `the highest tower with all its floors reaches ${Math.round((top + 1) * 50)}% of the way up the picture (limit 100%)`);
    }
    if (name === "city" || name === "share") {           // in the full city, how much of the time can each truck be seen?
      const seen = await page.evaluate(async (ducking) => {
        const THREE = await import(new URL("../wild-fruit/vendor/three/three.module.js", document.baseURI).href);
        const { view, rules, skip, camera } = window.livingCity, eye = camera.getWorldPosition(new THREE.Vector3()), ray = new THREE.Raycaster();
        ray.layers.enableAll();
        if (!ducking) view.mostTall = () => Infinity;
        const meshes = Object.values(view.kinds).map((kind) => kind.mesh);
        let trucks = 0, seen = 0, hiddenFor = new Map(), longest = 0;
        skip(3);
        for (let i = 0; i < 160; i++) {
          skip(0.25, false);
          for (const mesh of meshes) mesh.boundingSphere = mesh.boundingBox = null;
          for (const [id, t] of view.trucks) {
            if (t.size < 0.9) continue;
            // five points on the truck's load and cab: seen if at least two have nothing in front
            let clear = 0;
            for (const [x, y] of [[0, 0.38], [-0.11, 0.3], [0.11, 0.3], [-0.11, 0.18], [0.11, 0.18]]) {
              const spot = new THREE.Vector3(t.x + x, y, t.z), far = spot.distanceTo(eye);
              ray.set(eye, spot.sub(eye).normalize());
              const hit = ray.intersectObjects(meshes, false)[0];
              if (!hit || hit.distance > far - 0.45) clear++;
            }
            trucks++;
            const hidden = clear < 2 ? (hiddenFor.get(id) || 0) + 0.25 : 0;
            hiddenFor.set(id, hidden); longest = Math.max(longest, hidden);
            if (clear >= 2) seen++;
          }
        }
        return { percent: Math.round((seen / trucks) * 100), longest, trucks };
      }, fault !== "no-duck");
      check(seen.percent >= 90 && seen.longest <= 1, `trucks in the full city, plan "${name}": seen ${seen.percent}% of the time, hidden for at most ${seen.longest} s at once (limits 90%, 1 s; ${seen.trucks} looks)`);
    }
    check(!errors.length, `page errors, plan "${name}": ${errors.length ? errors.join(" | ") : "none"}`);
    await page.close();
  }));
  await browser.close();
  server.close();
}
console.log(failed ? `\nFAILED: ${failed}` : "\nOK");
process.exit(failed ? 1 : 0);
