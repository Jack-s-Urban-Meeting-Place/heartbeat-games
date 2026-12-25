// ============================================================================
// test-living-city.mjs: Living City's rules, tested with pretend people, and pictures of how it looks
// ----------------------------------------------------------------------------
//   node tools/test-living-city.mjs                the rules only (about a second; needs nothing but Node.js)
//   node tools/test-living-city.mjs --pictures     then the page in a hidden browser: pictures at chosen moments
//
// Options:
//   --break NAME    put a fault in on purpose, to see the test catch it: no-return, fast-sinking, chairs, slow-start
//   --plan NAME     pictures of one plan only: one, still, leave, pair, four (city/pretend-builders.js)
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
const box = { window: {}, Math, Map, Set, console };
vm.createContext(box);
for (const file of ["city-settings.js", "city-rules.js", "pretend-builders.js"]) vm.runInContext(fs.readFileSync(path.join(root, "living-city/city", file), "utf8"), box);
const { CityRules, PretendBuilders } = vm.runInContext("({ CityRules, PretendBuilders })", box);
const settings = { ...box.window.CITY_RULES };
if (fault === "no-return") settings.spotReach = -1;
if (fault === "fast-sinking") settings.sinkSlower = 0.5;
if (fault === "chairs") settings.walkedDistance = -1;
if (fault === "slow-start") settings.stopSeconds = 4;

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
{ // measurements for B2 (no rule yet)
  for (const name of ["one", "still", "pair", "four"]) console.log(`note after 3 minutes, plan "${name}": levels ${levels(play(180, plan(name)))}`);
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
  const moments = { one: [2.2, 7, 12, 40, 100, 160], still: [120], leave: [54, 90, 150], pair: [90], four: [120] };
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
    check(!errors.length, `page errors, plan "${name}": ${errors.length ? errors.join(" | ") : "none"}`);
    await page.close();
  }));
  await browser.close();
  server.close();
}
console.log(failed ? `\nFAILED: ${failed}` : "\nOK");
process.exit(failed ? 1 : 0);
