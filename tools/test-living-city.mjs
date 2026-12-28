// ============================================================================
// test-living-city.mjs: Living City's rules, tested with pretend people, and pictures of how it looks
// ----------------------------------------------------------------------------
//   node tools/test-living-city.mjs                the rules only (about a second; needs nothing but Node.js)
//   node tools/test-living-city.mjs --pictures     then the page in a hidden browser: pictures at chosen moments
//   node tools/test-living-city.mjs --pictures --no-rules     the pictures alone (so both halves can run side by side)
//   node tools/test-living-city.mjs --layouts      also: ten random choices of where the spots are (measurements, a few seconds more)
//
// Options:
//   --break NAME    put a fault in on purpose, to see the test catch it: no-return, fast-sinking, chairs, slow-start, no-trips, no-duck (with --pictures),
//                   garden-on-road (gardens don't make way for roads), slow-farm (trees and road as slow as before run 10),
//                   still-trips (standing still counts as a trip), one-spot (one spot makes city everywhere)
//   --plan NAME     pictures of one plan only: drive, settle, race, one, still, leave, pair, four, city, share (city/pretend-builders.js)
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
if (fault === "one-spot") settings.cityReach = 99;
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

if (!args.includes("--no-rules")) {
{ // starting
  let first = null, three = null;
  play(40, walk([[-4, -5, 0], [-1, -5, 2], [-1, -5, 99]]), (r, t) => { if (first === null && r.spots.length && r.spots[0].level > 0.02) first = t - 2; });
  check(first !== null && first <= 2, `alone: something appears ${first === null ? "never" : first.toFixed(1) + " s"} after stopping (limit 2 s)`);
  play(60, plan("one"), (r, t) => { if (three === null && r.spots.filter((spot) => spot.level > 0.5).length >= 3) three = t; });
  check(three !== null && three <= 30, `alone: three spots growing after ${three === null ? "never" : three.toFixed(1) + " s"} (limit 30 s)`);
}
{ // standing still
  let top = null;
  const r = play(300, plan("still"), (r, t) => { if (top === null && r.spots[0] && r.spots[0].level >= 3) top = t; });
  check(r.spots.length === 1 && r.spots[0].level <= 3, `standing still 5 minutes: ${r.spots.length} spot, level ${levels(r)} (most: 3), reached after ${top && top.toFixed(0)} s`);
}
{ // coming back: two spots started the same way; afterwards one is run back through every 10 s, the other never
  const path = [[-4, -5, 0], [-2, -5, 2], [-2, -5, 10], [2, -5, 13], [2, -5, 21]];
  for (let t = 24; t < 84; t += 10) path.push([2, -7.5, t], [2, -5, t + 3], [3.6, -4, t + 6]);
  let most = 0;
  const r = play(80, walk(path), (r) => { most = Math.max(most, r.spots.length); });
  const at = (x) => r.spots.find((spot) => Math.abs(spot.x - x) < 0.3 && Math.abs(spot.z + 5) < 0.3), left = at(-2), visited = at(2);
  check(most === 2, `coming back: running and turning starts no spots by accident (${most} spots, 2 meant)`);
  check(visited && left && visited.level - left.level >= 1, `coming back: run through 6 times ${visited && visited.level.toFixed(2)}, left alone ${left && left.level.toFixed(2)} (must be 1 or more ahead)`);
}
{ // sinking: grow to the top, then leave
  const s = settings, r = new CityRules(settings), here = walk([[-4, -5, 0], [0, -5, 3], [0, -5, 99]]);
  let t = 0, grew = 0, wildest = 0, shrank = false;
  for (; !(r.spots[0] && r.spots[0].level >= 3) && t < 200; t += STEP) r.update(here(t), STEP);
  grew = t - 3;
  const spot = r.spots[0]; let trees = spot.trees, sank = 0;
  for (; spot.level > 0 && sank < 3000; sank += STEP) { r.update([], STEP); if (spot.trees < trees) shrank = true; trees = spot.trees; wildest = spot.wild; }
  check(sank > grew, `sinking: grew in ${grew.toFixed(0)} s, gone after ${sank.toFixed(0)} s`);
  check(!shrank && trees > 0.3 && r.spots.includes(spot), `trees stay when the house has gone (${trees.toFixed(2)} grown), garden wild ${wildest.toFixed(1)}`);
}
{ // things that aren't people, and the camera blinking
  const jiggle = (n) => (Math.sin(n * 12.9898) * 43758.5453 % 1) * 0.1;
  const r = play(300, (t) => [{ id: 7, x: 1 + jiggle(t), z: -6 + jiggle(t + 5) }]);
  check(!r.spots.length && ![...r.people.values()].some((p) => p.real), `a chair for 5 minutes: ${r.spots.length} spots`);
  const b = play(40, (t) => { const [p] = walk([[-4, -5, 0], [0, -5, 3], [0, -5, 99]])(t); return t > 15 && t < 17 ? [] : [{ ...p, id: t < 16 ? 1 : 2 }]; });
  check(b.spots.length === 1 && b.spots[0].people.size === 1, "the camera loses someone for 2 s at their house: it's still theirs");
}
{ // an hour of four busy people: nothing builds up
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
{ // the whole city (storyboard 4): only trips between spots make it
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
{ // storyboard 2: a house (not yet a hotel), two trees taller than it, a whole garden, a dirt road and its car, all at once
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
{ // measurements (no rule)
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
  const moments = { drive: [4.4, 9], settle: [8, 12, 16, 20, 24, 40], race: [6, 12], one: [2.2, 7, 12, 40, 100, 160], still: [120], leave: [54, 90, 150], pair: [90], four: [120], city: [40, 80, 140, 240, 242], share: [60, 120] };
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
