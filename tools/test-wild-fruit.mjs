// ============================================================================
// test-wild-fruit.mjs: the long test. Hours of pretend people in Wild Fruit, in a few minutes
// ----------------------------------------------------------------------------
// It runs the game's real page and code, but on a PRETEND CLOCK and without drawing, so time goes by many times faster.
// The people come from a pretend depth helper (messages in the real helper's format) and a pretend skeleton tracker
// (at most maxSkeletons bodies, a little late, as the real one). Every moment is checked, not just the pictures.
// The same seed gives the same people. (tools/try-wild-fruit.mjs is the quick look, in real time, with pictures.)
//
//   node tools/test-wild-fruit.mjs                 every test
//   node tools/test-wild-fruit.mjs --only crowd    one of: crowd, distance, hours, things, crossing
//
// Options:
//   --only NAME    just that test
//   --minutes N    how long "hours" and "things" last, in pretend minutes (default 60)
//   --seed N       different people (default 1)
//   --tilt N       how far down the camera points, in degrees (default 15, as the depth camera measured)
//   --pictures     save a picture or two from each test (default folder test-output/, or --out DIR)
//   --break NAME   put a fault in on purpose, to see the test catch it: fruit-from-things, never-leave, lag, keep-notes
//
// The tests:
//   crowd      1 to 10 people walk in, wander and stop, stand still together, and leave
//   distance   one person at a time, 1 to 9 m away, a small child and a grown-up
//   hours      long quiet spells broken by sudden crowds who run, sing and hold their arms out
//   things     chairs pushed about, flickering tables and a rolling ball, with nobody there
//   crossing   pairs walk past each other while the camera loses one or both for a moment
//
// Rules it checks are marked FAIL when broken, and end the run with an error. Lines marked "note" are measurements.
//
// NOT tested by this: the real camera, helper and skeleton tracker (how the pretend ones fail is a guess), real speed,
// how anything looks, and real people. The pretend tracker finds anyone whose shoulders are inside the camera's picture.
// ============================================================================
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { execSync, spawn } from "node:child_process";
import http from "node:http";
import path from "node:path";
import fs from "node:fs";

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require("playwright"); }
catch { playwright = require(path.join(execSync("npm root -g").toString().trim(), "playwright")); }

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf("--" + name); return i >= 0 ? args[i + 1] : fallback; };
const only = opt("only", null), minutes = Number(opt("minutes", "60")), seed = Number(opt("seed", "1"));
const tilt = Number(opt("tilt", "15")), fault = opt("break", null), pictures = args.includes("--pictures");
const outDir = opt("out", "test-output");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// ---- every test: each in its own process, side by side (so all of them take as long as the slowest) ----
if (!only) {
  const began = Date.now();
  const results = await Promise.all(["crowd", "distance", "hours", "things", "crossing"].map((name) => new Promise((done) => {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), ...args, "--only", name]);
    let text = "";
    child.stdout.on("data", (d) => { text += d; });
    child.stderr.on("data", (d) => { text += d; });
    child.on("close", (code) => { console.log(text.trimEnd()); done({ name, code }); });
  })));
  const bad = results.filter((r) => r.code !== 0).map((r) => r.name);
  console.log(`\n${bad.length ? "FAILED: " + bad.join(", ") : "OK: every test passed"} (${Math.round((Date.now() - began) / 1000)} s in all)`);
  process.exit(bad.length ? 1 : 0);
}

// ---- limits (the rules) ----
const LIMITS = {
  fruitWithin: 3,        // seconds from being found by the depth camera to being a fruit, when there's room in the tracker
  fruitDistance: 0.5,    // metres a fruit may be from its person
  emptyAfter: 30,        // seconds after everyone has left until nothing of them may be left
  memoryGrowth: 5        // MB the page may grow from the first busy spell to the last
};

// ============================================================================
// Inside the page, before the game's scripts: the pretend clock, camera, helper and people
// ============================================================================
function pretendRoom({ seed, tilt, limits }) {
  const FRAME = 1000 / 30;                             // (a frame of the pretend clock, ms)
  const W = 320, H = 180, HALF = Math.tan(37.5 * Math.PI / 180), CAMERA = 2.02;
  let state = seed * 7919 + 13;
  const random = () => { state = (state * 1664525 + 1013904223) % 4294967296; return state / 4294967296; };
  const between = (a, b) => a + random() * (b - a);

  // ---- the pretend clock: the game's frames only come when step() is called ----
  let now = 1000, waiting = [];
  performance.now = () => now;
  window.requestAnimationFrame = (callback) => { waiting.push(callback); return waiting.length; };

  // ---- where a spot in the room (across, up, away) falls in the camera's picture, 0 to 1 ----
  let T = tilt * Math.PI / 180;
  const inPicture = (x, y, z) => {
    const down = CAMERA - y, away = z * Math.cos(T) + down * Math.sin(T);
    if (away < 0.1) return null;
    return [0.5 + x / (away * 2 * HALF), 0.5 + (down * Math.cos(T) - z * Math.sin(T)) / (away * 2 * HALF * 9 / 16)];
  };

  const room = window.room = {
    shapes: [], furniture: [], random, between, draw: false,
    setTilt(degrees) { T = degrees * Math.PI / 180; },
    get now() { return now / 1000; }
  };
  let nextId = 1, nextKey = 1;

  // A person or a thing. think(shape, seconds) moves it. kind: "person" or "thing".
  room.add = (kind, more) => {
    const s = { kind, key: nextKey++, id: nextId++, x: 0, z: 4, top: 1.6, width: 0.5, deep: 0.35, arms: "down", stride: random() * 6, moving: 0, ...more };
    room.shapes.push(s);
    return s;
  };

  // The part of a shape inside the camera's picture: its highest visible point (0 = not seen at all).
  const seenTop = (s) => {
    for (let y = s.top; y > 0.2; y -= 0.05) {
      const p = inPicture(s.x, y, s.z);
      if (p && p[1] > 0 && p[1] < 1 && p[0] > 0 && p[0] < 1) return y;
    }
    return 0;
  };
  // What the depth helper would send (settings.py: play zone, smallest height, the nearest 10 shapes).
  room.found = () => room.shapes.filter((s) => !s.hidden && s.z > 0.8 && s.z < 10 && Math.abs(s.x) < 5)
    .map((s) => ({ s, top: seenTop(s) })).filter((f) => f.top >= 0.8)
    .sort((a, b) => a.s.z - b.s.z).slice(0, 10);

  function message() {
    const labels = new Uint8Array(W * H), found = room.found();
    const people = found.map(({ s, top }, i) => {
      const jitter = 0.004 * s.z;                      // (readings jiggle more far away)
      return { id: s.id, label: i + 1, box: [0, 0, 1, 1], floor: [s.x + between(-jitter, jitter), s.z + between(-jitter, jitter)],
               depth: s.z, top, area: 0.5, width: s.width, deep: s.deep };
    });
    for (let i = found.length - 1; i >= 0; i--) {      // (nearest painted last)
      const { s, top } = found[i];
      const a = inPicture(s.x - s.width / 2, top, s.z), b = inPicture(s.x + s.width / 2, 0.1, s.z);
      if (!a || !b) continue;
      for (let y = Math.max(0, a[1] * H | 0); y < Math.min(H, b[1] * H); y++)
        labels.fill(i + 1, y * W + Math.max(0, a[0] * W | 0), y * W + Math.min(W, Math.max(0, b[0] * W | 0)));
    }
    found.forEach(({ s }, i) => {
      const p = inPicture(s.x, s.top * 0.7, s.z);
      s.clear = !!p && labels[Math.floor(p[1] * H) * W + Math.floor(p[0] * W)] === i + 1;
    });
    const text = new TextEncoder().encode(JSON.stringify({ t: now / 1000, captured: now / 1000, width: 1280, height: 720, labelWidth: W,
      labelHeight: H, people, cameraHeight: CAMERA, floorDown: [0, Math.cos(T), Math.sin(T)], fovDegrees: 75, fps: 30, things: room.furniture }));
    const data = new Uint8Array(4 + text.length + labels.length);
    new DataView(data.buffer).setUint32(0, text.length, true);
    data.set(text, 4);
    data.set(labels, 4 + text.length);
    return data.buffer;
  }
  const RealWebSocket = window.WebSocket;
  let socket = null, asked = true;
  window.WebSocket = function (url, ...rest) {
    if (!String(url).includes(":8792")) return new RealWebSocket(url, ...rest);
    socket = { readyState: 0, close() {}, send(note) { if (JSON.parse(note).next) asked = true; } };
    setTimeout(() => { socket.readyState = 1; socket.onopen(); }, 0);
    return socket;
  };

  // ---- the pretend skeleton tracker: keeps the bodies it has, and looks for more only when it has room ----
  const ARMS = { down: [0.12, 0.12], out: [1.55, 1.55], up: [2.9, 2.9], one: [2.9, 0.12] };    // (angles from hanging down)
  let tracked = [], bodies = [], coming = [], lastLook = 0;
  const shouldersSeen = (s) => { const p = inPicture(s.x, s.top * 0.82, s.z); return p && p[0] > 0.02 && p[0] < 0.98 && p[1] > 0.02 && p[1] < 0.98; };
  room.canTrack = (s) => s.kind === "person" && !s.hidden && !!shouldersSeen(s);
  room.isTracked = (s) => tracked.includes(s);
  function body(s) {
    const points = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, v: 0 }));
    const put = (i, x, y) => { const p = inPicture(x, y, s.z); if (p) points[i] = { x: p[0], y: p[1], z: 0, v: p[0] > 0 && p[0] < 1 && p[1] > 0 && p[1] < 1 ? 0.95 : 0.1 }; };
    const unit = s.top * 0.17, swing = 0.3 * Math.sin(s.stride) * Math.min(1, s.moving);
    [[1, 11, 13, 15, 23], [-1, 12, 14, 16, 24]].forEach(([side, shoulder, elbow, wrist, hip], i) => {
      const angle = ARMS[s.arms][i] + (s.arms === "down" ? swing * side : 0);
      const sx = s.x + side * s.top * 0.12, sy = s.top * 0.82;
      const ex = sx + side * Math.sin(angle) * unit, ey = sy - Math.cos(angle) * unit;
      put(shoulder, sx, sy); put(elbow, ex, ey);
      put(wrist, ex + side * Math.sin(angle) * unit, ey - Math.cos(angle) * unit);
      put(hip, s.x + side * s.top * 0.07, s.top * 0.52);
    });
    return points;
  }
  function track() {
    const most = window.FRUIT_SETTINGS.maxSkeletons;
    tracked = tracked.filter((s) => room.shapes.includes(s) && room.canTrack(s));
    for (const s of room.shapes.filter(room.canTrack).sort((a, b) => a.z - b.z)) if (tracked.length < most && !tracked.includes(s)) tracked.push(s);
    coming.push({ at: now + 80, bodies: tracked.map(body) });          // (the answer comes 80 ms later)
  }
  const video = { videoWidth: 1280, videoHeight: 720, currentTime: 0, cameraName: "pretend camera", srcObject: { getVideoTracks: () => [{ readyState: "live" }], getTracks: () => [] } };
  // called by the page once the game's classes exist, and before the game starts
  room.plugIn = (fault) => {
    const settings = window.FRUIT_SETTINGS;
    settings.grassBlades = 3000; settings.flowerCount = 60; settings.rainDrops = 200;       // (looks only; quicker)
    settings.autoQuality = false; settings.startQuality = settings.qualityLevels.length - 1;
    SkeletonArms.start = async (s) => new SkeletonArms(video, { worker: true, delegate: "CPU", trackerMs: 80, quietFor: 0, detect: () => bodies }, s);
    const { renderTv, drawOnTop } = FinishPass.prototype;
    FinishPass.prototype.renderTv = function (...a) { if (room.draw) renderTv.apply(this, a); };
    FinishPass.prototype.drawOnTop = function (...a) { if (room.draw) drawOnTop.apply(this, a); };
    // faults put in on purpose
    if (fault === "fruit-from-things") settings.requireSkeleton = false;
    if (fault === "never-leave") { const u = FruitWorld.prototype.update; FruitWorld.prototype.update = function (...a) { u.apply(this, a); for (const p of this.players.values()) p.missingFor = Math.min(p.missingFor, 1); }; }
    if (fault === "lag") { const u = DepthPeople.prototype.update; DepthPeople.prototype.update = function (...a) { const people = u.apply(this, a); (this.old = this.old || []).push(people); return this.old.length > 45 ? this.old.shift() : []; }; }
    if (fault === "keep-notes") { const u = MusicNotes.prototype.update; MusicNotes.prototype.update = function (s) { u.call(this, s * 0.01); }; }
  };

  // ---- one frame, and everything that's checked in it ----
  const problems = room.problems = new Map();          // problem → { times, first }
  room.problem = (text, detail = "") => { const p = problems.get(text) || { times: 0, first: `at ${room.now.toFixed(1)} s ${detail}` }; p.times++; problems.set(text, p); };
  room.step = (seconds) => {
    const field = window.fruitField;
    for (let end = now + seconds * 1000 - 1; now < end;) {
      now += FRAME;
      for (const s of [...room.shapes]) {
        const x = s.x, z = s.z;
        if (s.think) s.think(s, FRAME / 1000);
        s.moving = Math.hypot(s.x - x, s.z - z) / (FRAME / 1000);
        s.stride += s.moving * FRAME / 1000 * 5;
      }
      video.currentTime += FRAME / 1000;
      if (now - lastLook >= 80) { lastLook = now; track(); }
      while (coming.length && coming[0].at <= now) bodies = coming.shift().bodies;
      for (const s of room.shapes) s.lostFor = (s.lostFor || 0) + FRAME / 1000;
      for (const { s } of room.found()) {              // (out of sight over a second: the helper gives them a new number)
        if (s.lostFor > 1 && s.foundFor) { s.id = nextId++; s.foundFor = s.trackedFor = 0; s.fruit = undefined; }
        s.lostFor = 0;
      }
      if (asked && socket.readyState === 1) { asked = false; socket.onmessage({ data: message() }); }
      const callbacks = waiting; waiting = [];
      for (const callback of callbacks) callback(now);
      if (field) check(field);
    }
  };
  function check({ world }) {
    const found = new Map(room.found().map((f) => [f.s.id, f.s]));
    for (const s of found.values()) {
      s.foundFor = (s.foundFor || 0) + FRAME / 1000;
      // (only counted while their chest isn't hidden behind someone nearer: then nobody could tell whose skeleton it is)
      if (room.isTracked(s) && s.clear) s.trackedFor = (s.trackedFor || 0) + FRAME / 1000;
      const player = world.players.get(s.id);
      if (s.kind === "thing" && player) room.problem("a thing became a fruit", `(${s.name || "thing"})`);
      if (s.kind !== "person") continue;
      if (!player) {
        if ((s.trackedFor || 0) > limits.fruitWithin) room.problem("someone the tracker sees isn't a fruit", `(person ${s.key}, ${s.z.toFixed(1)} m away)`);
        // has the game put a table's rock on them?
        if (world.stillShapes.some((o) => o.id === s.id && o.rock)) s.tableRock = true;
        continue;
      }
      if (s.fruitAfter === undefined) s.fruitAfter = s.foundFor;
      const far = Math.hypot(player.x + s.x, player.z + s.z);          // (the game is a mirror: its x is the other way)
      s.farthest = Math.max(s.farthest || 0, far);
      if (far > limits.fruitDistance) room.problem("a fruit is too far from its person", `(${far.toFixed(2)} m, person ${s.key})`);
      // still the same fruit? (it only changes inside a rock)
      if (s.fruit && s.fruit !== player.kind && s.wasRock < 0.9) { s.swaps = (s.swaps || 0) + 1; room.problem("someone's fruit changed while they weren't a rock", `(person ${s.key}: ${s.fruit} to ${player.kind})`); }
      s.fruit = player.kind; s.wasRock = player.rock;
      s.sang = s.sang || player.gesture === "bothUp";
      s.crows = Math.max(s.crows || 0, window.fruitField.crows.crows.filter((c) => c.perch && c.perch.spot && c.perch.player === player).length);
    }
    const here = [...world.players.values()].filter((p) => p.missingFor < 0.5);
    const present = room.shapes.filter((s) => s.kind === "person").length;
    if (here.length > present) {
      room.extraFor = (room.extraFor || 0) + FRAME / 1000;
      if (room.extraFor > 1) room.problem("more fruit than people", `(${here.length} fruit, ${present} people)`);
    } else room.extraFor = 0;
    for (const p of world.players.values()) if (![p.x, p.z, p.height, p.size, p.rock].every(Number.isFinite)) room.problem("a fruit's place isn't a number");
  }

  // What's left in the meadow of people (for after they've gone).
  room.left = () => {
    const { world, butterflies, crows, depth, skeletons, scene } = window.fruitField;
    return { fruit: world.players.size, lumps: world.stillShapes.length, butterflies: butterflies.flock.length, smoke: butterflies.puffs.length,
      notes: world.notes.notes.length, "remembered by the depth reader": depth.people.size,
      "crows on people": crows.crows.filter((c) => c.perch && c.perch.player && c.state !== "off").length, skeletons: skeletons ? skeletons.bodies.length : 0,
      rocks: world.thingRocks.length, sceneParts: scene.children.length };
  };

  // ---- ways to move ----
  // Walk to random spots; now and then stop, and hold a pose. area: [half width, nearest, farthest].
  room.wander = ({ speed = 0.8, area = [2, 2.2, 6], stop = 0.35, poses = ["down"] } = {}) => (s, seconds) => {
    if (s.leaving) { s.arms = "down"; s.x += Math.sign(s.x || 1) * 1.5 * seconds; if (Math.abs(s.x) > 6.5) room.shapes.splice(room.shapes.indexOf(s), 1); return; }
    if (s.pause > 0) { s.pause -= seconds; return; }
    if (!s.goal) { s.goal = [between(-area[0], area[0]), between(area[1], area[2])]; s.arms = "down"; }
    const dx = s.goal[0] - s.x, dz = s.goal[1] - s.z, far = Math.hypot(dx, dz), step = speed * (s.quick || 1) * seconds;
    if (far <= step) { s.goal = null; if (random() < stop) { s.pause = between(1, 12); s.arms = poses[Math.floor(random() * poses.length)]; } }
    else { s.x += dx / far * step; s.z += dz / far * step; }
  };
}

// ============================================================================
// Serve the game's folder, and open the page
// ============================================================================
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".jpg": "image/jpeg" };
const server = http.createServer((request, response) => {
  const file = path.join(root, decodeURIComponent(new URL(request.url, "http://x").pathname));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    response.writeHead(request.method === "POST" ? 204 : 404); response.end(); return;    // (POST: the game's health lines)
  }
  response.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
  if (path.basename(file) === "wild-fruit.html") {       // (plug the pretend room in just before the game starts)
    const start = '<script src="fruit/fruit-main.js"></script>', page = fs.readFileSync(file, "utf8");
    if (!page.includes(start)) throw new Error("wild-fruit.html no longer loads fruit/fruit-main.js the way this test expects");
    response.end(page.replace(start, `<script>room.plugIn(${JSON.stringify(fault)})</script>` + start));
  } else fs.createReadStream(file).pipe(response);
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const browser = await playwright.chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--enable-precise-memory-info"] });

let failures = 0;
const fail = (text) => { failures++; console.log("  FAIL  " + text); };
const note = (text) => console.log("  note  " + text);

async function openRoom(tiltNow = tilt, width = 640) {
  const context = await browser.newContext({ viewport: { width, height: width * 9 / 16 } });
  const page = await context.newPage();
  page.setDefaultTimeout(120000);
  page.errors = [];
  page.on("pageerror", (error) => page.errors.push(error.message));
  await page.addInitScript(pretendRoom, { seed, tilt: tiltNow, limits: LIMITS });
  await page.goto(`http://127.0.0.1:${server.address().port}/wild-fruit/wild-fruit.html`);
  await page.waitForFunction(() => window.fruitField, null, { polling: 100 });
  await page.evaluate(() => room.step(2));
  const live = await page.evaluate(() => ({ depth: !!fruitField.depth, skeletons: !!fruitField.skeletons }));
  if (!live.depth || !live.skeletons) throw new Error("the pretend helper or tracker didn't plug in: " + JSON.stringify(live));
  return page;
}
async function finish(page) {
  const problems = await page.evaluate(() => [...room.problems]);
  for (const [text, p] of problems) fail(`${text}: ${p.times} frames, first ${p.first}`);
  for (const error of new Set(page.errors)) fail("page error: " + error);
  await page.context().close();
}
async function picture(page, name) {
  if (!pictures) return;
  fs.mkdirSync(outDir, { recursive: true });
  await page.evaluate(() => { document.getElementById("help").classList.remove("visible"); document.getElementById("message").classList.remove("visible"); room.draw = true; room.step(0.034); room.draw = false; });
  // (read straight after drawing: the page has no frames of its own while the clock stands still)
  const data = await page.evaluate(() => { room.draw = true; room.step(0.034); room.draw = false; return fruitField.renderer.domElement.toDataURL("image/png"); });
  fs.writeFileSync(path.join(outDir, `test-${name}.png`), Buffer.from(data.split(",")[1], "base64"));
}
// Nothing of the people may be left (rocks and the scene's parts are reported, not judged here).
async function checkEmpty(page, when) {
  const left = await page.evaluate((wait) => { room.step(wait); return room.left(); }, LIMITS.emptyAfter);
  for (const [what, n] of Object.entries(left)) if (n && what !== "rocks" && what !== "sceneParts") fail(`${when}, ${LIMITS.emptyAfter} s after everyone left: ${n} ${what}`);
  return left;
}

// ============================================================================
// The tests
// ============================================================================
const tests = {
  async crowd() {
    for (const way of ["wander", "watch"]) {
      console.log(way === "wander" ? "\nCROWD, wandering: 1 to 10 people walk about in view for 60 s, stopping now and then, and leave"
                                   : "\nCROWD, watching: 1 to 10 people walk in, stop, and stand watching for 20 s, and leave");
      console.log("  people  became fruit  slowest  never fruit  drawn as a table's rock at some time  farthest from person");
      for (let n = 1; n <= 10; n++) {
        const page = await openRoom();
        await page.evaluate(({ n, way }) => {
          for (let i = 0; i < n; i++) {
            const z = 2.6 + (i % 5) * 0.8, side = i % 2 ? 1 : -1;
            const spot = side * (0.35 + (i % 3) * 0.55), sway = room.random() * 6;
            const watch = (s, seconds) => {
              if (s.leaving) return room.wander()(s, seconds);
              if (Math.abs(s.x - spot) > 0.05 && !s.there) s.x += Math.sign(spot - s.x) * seconds; else { s.there = true; s.x = spot + 0.04 * Math.sin(room.now + sway); }
            };
            room.add("person", { x: side * (4.5 + i * 0.1), z, top: 1.1 + (i % 4) * 0.2, think: way === "watch" ? watch : room.wander({ area: [1.4, 2.6, 6] }) });
          }
          window.all = [...room.shapes];
          room.step(way === "watch" ? 25 : 60);
        }, { n, way });
        if (n === 4 || n === 10) await picture(page, `crowd-${way}-${n}`);
        const r = await page.evaluate(() => ({ fruit: all.filter((s) => s.fruitAfter !== undefined).length, slowest: Math.max(0, ...all.map((s) => s.fruitAfter || 0)),
          never: all.filter((s) => s.fruitAfter === undefined).length, tables: all.filter((s) => s.tableRock).length, farthest: Math.max(0, ...all.map((s) => s.farthest || 0)) }));
        console.log(`  ${String(n).padStart(6)}  ${String(r.fruit).padStart(12)}  ${r.slowest.toFixed(1).padStart(5)} s  ${String(r.never).padStart(11)}  ${String(r.tables).padStart(37)}  ${r.farthest.toFixed(2)} m`);
        if (n <= 4 && r.never) fail(`${r.never} of ${n} people never became a fruit`);
        if (n <= 4 && r.slowest > LIMITS.fruitWithin) fail(`with ${n} people, one waited ${r.slowest.toFixed(1)} s to become a fruit`);
        await page.evaluate(() => { for (const s of room.shapes) s.leaving = true; room.step(8); });
        await checkEmpty(page, `${n} people`);
        await finish(page);
      }
    }
  },

  async distance() {
    console.log("\nDISTANCE: one person walks side to side for 15 s at each distance (camera 2.02 m up)");
    for (const down of [...new Set([tilt, 34])]) {
      console.log(`  camera pointing ${down} degrees down:`);
      const page = await openRoom(down);
      for (const [who, top] of [["child 1.0 m", 1.0], ["grown-up 1.7 m", 1.7]]) {
        const row = [];
        for (let z = 1; z <= 9; z++) {
          row.push(await page.evaluate(({ z, top }) => {
            const wide = Math.min(1.2, z * 0.3);
            const s = room.add("person", { x: -wide, z, top, think: (p) => { p.x = -wide * Math.cos(room.now * 0.7); } });
            room.step(15);
            const answer = s.fruitAfter !== undefined ? "fruit" : s.foundFor ? "lump" : "-";
            room.shapes.splice(room.shapes.indexOf(s), 1);
            room.step(20);
            return answer;
          }, { z, top }));
        }
        note(`${who.padEnd(14)} ${row.map((r, i) => `${i + 1} m ${r}`).join(", ")}`);
      }
      await finish(page);
    }
  },

  async hours() {
    const spells = Math.max(2, Math.round(minutes / 6));
    console.log(`\nHOURS: ${spells} times: 4 quiet minutes, then 8 people burst in for 2 minutes`);
    const page = await openRoom(tilt, 320);             // (small: it draws a frame now and then)
    const cdp = await page.context().newCDPSession(page);
    const began = Date.now(), sizes = [];
    let singers = 0, crows = 0, fruit = 0, last;
    for (let i = 0; i < spells; i++) {
      await page.evaluate(() => { for (let t = 0; t < 8; t++) { room.step(30); } });
      const busy = await page.evaluate(() => {
        for (let k = 0; k < 8; k++) room.add("person", { x: (k % 2 ? 1 : -1) * 4.8, z: room.between(2, 6), top: room.between(1, 1.8), quick: room.between(0.6, 3), think: room.wander({ stop: 0.6, poses: ["down", "out", "up", "one"] }) });
        window.all = [...room.shapes];
        for (let t = 0; t < 11; t++) { room.step(10); room.draw = true; room.step(0.034); room.draw = false; }    // (a drawn frame now and then, so the graphics card's share counts)
        const most = fruitField.world.players.size;
        for (const s of room.shapes) s.leaving = true;
        room.step(8);
        return { singers: all.filter((s) => s.sang).length, crows: Math.max(...all.map((s) => s.crows || 0)), fruit: all.filter((s) => s.fruitAfter !== undefined).length, most };
      });
      singers += busy.singers; crows = Math.max(crows, busy.crows); fruit += busy.fruit;
      last = await page.evaluate((wait) => { room.step(wait); room.draw = true; room.step(0.034); room.draw = false; return room.left(); }, LIMITS.emptyAfter);
      await cdp.send("HeapProfiler.collectGarbage");
      sizes.push(await page.evaluate(() => ({ memory: performance.memory.usedJSHeapSize / 1e6, shapes: fruitField.renderer.info.memory.geometries, pictures: fruitField.renderer.info.memory.textures, scene: fruitField.scene.children.length })));
    }
    for (const [what, n] of Object.entries(last)) if (n && what !== "rocks" && what !== "sceneParts") fail(`after the last crowd: ${n} ${what}`);
    const list = (k, digits = 0) => sizes.map((s) => s[k].toFixed(digits)).join(" ");
    note(`${fruit} people became fruit, ${singers} sang, up to ${crows} crows on one person (${Math.round((Date.now() - began) / 1000)} real seconds for ${spells * 6} pretend minutes)`);
    note(`memory after each crowd (MB): ${list("memory", 1)}`);
    note(`3D shapes: ${list("shapes")} | pictures: ${list("pictures")} | parts in the scene: ${list("scene")}`);
    const grown = sizes[sizes.length - 1].memory - sizes[0].memory;
    if (grown > LIMITS.memoryGrowth) fail(`memory grew ${grown.toFixed(1)} MB from the first crowd to the last`);
    if (spells >= 5 && (!singers || !crows)) fail("nobody sang, or no crow landed on anyone: this test isn't testing what it should");
    await finish(page);
  },

  async things() {
    console.log(`\nTHINGS: ${minutes} minutes of chairs pushed about, flickering tables and a rolling ball, with nobody there`);
    const page = await openRoom();
    const r = await page.evaluate((minutes) => {
      room.furniture = [{ floor: [-1.9, 4.6], width: 1.4, deep: 0.7, top: 0.75 }];
      const flicker = (s) => { s.hidden = Math.sin(room.now * 1.7 + s.key) > 0.6; s.x = s.homeX + 0.12 * Math.sin(room.now * 3 + s.key); };
      for (const x of [1.5, 3]) room.add("thing", { name: "table", x, homeX: x, z: 5, top: 0.9, width: 1.2, deep: 0.7, think: flicker });
      for (const x of [-0.8, 0.6]) room.add("thing", { name: "chair", x, z: 3.4, top: 0.95, think: (s, seconds) => {      // (pushed now and then)
        if (s.push > 0) { s.push -= seconds; s.x += s.dir * 0.8 * seconds; if (Math.abs(s.x) > 2.5) s.dir = -Math.sign(s.x); }
        else if (room.random() < seconds / 25) { s.push = room.between(0.5, 2); s.dir = room.random() < 0.5 ? -1 : 1; } } });
      room.add("thing", { name: "ball", x: -4, z: 2.8, top: 0.85, width: 0.8, think: (s, seconds) => { s.x += 1.6 * seconds; if (s.x > 14) s.x = -5; } });
      let mostRocks = 0, mostButterflies = 0, rocks = 0, looks = 0;
      for (let t = 0; t < minutes * 12; t++) {
        room.step(5);
        const left = room.left();
        mostRocks = Math.max(mostRocks, left.rocks); mostButterflies = Math.max(mostButterflies, left.butterflies); rocks += left.rocks; looks++;
      }
      return { mostRocks, mostButterflies, rocks: rocks / looks, fruit: fruitField.world.players.size };
    }, minutes);
    note(`rocks: ${r.rocks.toFixed(1)} on average, ${r.mostRocks} at most (6 things) | butterflies: ${r.mostButterflies} at most`);
    await picture(page, "things");
    await finish(page);
  },

  async crossing() {
    console.log("\nCROSSING: 60 pairs walk past each other while the camera loses one or both for a moment");
    const page = await openRoom();
    const r = await page.evaluate(() => {
      const tally = {};
      for (let i = 0; i < 60; i++) {
        const gap = [0.3, 0.5, 0.8][i % 3], both = i % 2 === 0, nearer = i % 4 < 2 ? 1 : -1, diagonal = i % 8 < 4;        // (nearer: which of the two is in front)
        const pair = [-1, 1].map((side) => room.add("person", { x: side * 2, z: 3.5 + side * nearer * gap / 2, top: 1.5, think: (s, seconds) => {
          if (Math.abs(s.x) < 2.6) s.x -= side * 0.8 * seconds;
          if (diagonal) s.z = 3.5 + side * nearer * gap / 2 * Math.max(-1, Math.min(1, 1 - side * s.x));      // (the one behind comes to the front as they meet)
        } }));
        room.step(2.2);
        const before = pair.map((s) => s.fruit);
        // lost as they meet, found again 0.7 s later under new numbers (as the helper does when it loses someone)
        for (const s of both ? pair : [pair[0]]) { s.hidden = true; }
        room.step(0.7);
        for (const s of pair) if (s.hidden) { s.hidden = false; const old = s.id; s.id = 100000 + old; s.trackedFor = 0; s.fruit = undefined; }
        room.step(2);
        const after = pair.map((s) => { const p = fruitField.world.players.get(s.id); return p ? p.kind : "none"; });
        const result = after.join() === before.join() ? "kept" : after.join() === [...before].reverse().join() ? "swapped" : "someone got a new fruit";
        const name = `${both ? "both" : "one"} lost, ${diagonal ? "changing who's in front" : "straight past"}`;
        (tally[name] = tally[name] || {})[result] = (tally[name][result] || 0) + 1;
        for (const s of pair) room.shapes.splice(room.shapes.indexOf(s), 1);
        room.step(12);
      }
      return tally;
    });
    for (const [name, t] of Object.entries(r)) note(`${name}: ${Object.entries(t).map(([k, n]) => `${n} ${k}`).join(", ")}`);
    await checkEmpty(page, "after the last pair");
    await finish(page);
  }
};

const began = Date.now();
if (only && !tests[only]) { console.log(`There's no test called "${only}". Choose from: ${Object.keys(tests).join(", ")}`); process.exit(2); }
if (fault) console.log(`A fault is put in on purpose: ${fault}. This run should FAIL.`);
for (const [name, test] of Object.entries(tests)) if (!only || only === name) await test();
await browser.close();
server.close();
console.log(`\n${failures ? `FAILED: ${failures} problems` : "OK: every rule held"} (${Math.round((Date.now() - began) / 1000)} s)`);
process.exit(failures ? 1 : 0);
