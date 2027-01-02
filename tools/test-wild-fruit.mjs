// ============================================================================
// test-wild-fruit.mjs: the long test. Hours of pretend people in Wild Fruit, in a few minutes
// ----------------------------------------------------------------------------
// It runs the game's real page and code, but on a PRETEND CLOCK and without drawing, so time goes by many times faster.
// The people come from a pretend depth helper (messages in the real helper's format) and a pretend skeleton tracker
// (at most maxSkeletons bodies, a little late, as the real one). Every moment is checked, not just the pictures.
// The same seed gives the same people. (tools/try-wild-fruit.mjs is the quick look, in real time, with pictures.)
//
//   node tools/test-wild-fruit.mjs                 every test
//   node tools/test-wild-fruit.mjs --only crowd    one of: crowd, distance, hours, things, crossing, arms, together, reach, row, goal, show, kinds
//
// Options:
//   --only NAME    just that test
//   --minutes N    how long "hours" and "things" last, in pretend minutes (default 60)
//   --seed N       different people (default 1)
//   --tilt N       how far down the camera points, in degrees (default 15, as the depth camera measured)
//   --set NAME=N   try another number for one of the game's settings (fruit-settings.js), e.g. --set armJumpDegrees=60
//   --pictures     save a picture or two from each test (default folder test-output/, or --out DIR)
//   --break NAME   put a fault in on purpose, to see the test catch it: fruit-from-things, never-leave, lag, keep-notes,
//                  no-arm-filter, slow-arms, any-movement, never-in-time, show-stays, show-counts, show-keeps, ladybird-down, any-reach,
//                  one-each, stops-level, forgets-family, never-restless, hidden-arms, blooms-early, keeps-gone, forgets-buds,
//                  no-waiting, anyone
//
// The tests:
//   crowd      1 to 10 people walk in, wander and stop, stand still together, and leave
//   distance   one person at a time, 1 to 9 m away, a small child and a grown-up
//   hours      long quiet spells broken by sudden crowds who run, sing and hold their arms out
//   together   two or more people moving their arms in time, or not, and whether a garland joins them (garlands.js)
//   reach      neighbours holding out an arm to each other: the ladybird's bridge (ladybird-bridge.js), and that it leaves crows and garlands alone
//   row        three or four people in a row: one ladybird for all of them, from end to end, and what happens when someone joins or leaves
//   goal       the buds above a row's heads: does each open when she comes, and does the row flower when, and only when, everybody has had her?
//   show       the pretend pair in an empty meadow (garland-show.js): does it show the right thing, and make room for real people?
//   kinds      every fruit and vegetable: can its arms be seen, is it too wide or too costly, does it turn into the same stone as the others?
//              (--pictures also saves a sheet of close-ups and a mixed sheet of small ones, for asking someone to name them)
//   things     chairs pushed about, flickering tables and a rolling ball, with nobody there
//   crossing   pairs walk past each other (or turn back) while the camera loses one or both for a moment; somebody hidden behind a friend;
//              somebody who leaves. (What the real depth helper does with two people: tools/test-who-is-who.py)
//   arms       known arm movements, with jitter and glitches added: how wrong and how late are the fruit's arms?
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
const tilt = Number(opt("tilt", "15")), fault = opt("break", null), change = opt("set", null), pictures = args.includes("--pictures");
const outDir = opt("out", "test-output");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// ---- every test: each in its own process, side by side (so all of them take as long as the slowest) ----
if (!only) {
  const began = Date.now();
  const results = await Promise.all(["crowd", "distance", "hours", "things", "crossing", "arms", "together", "reach", "row", "goal", "show", "kinds"].map((name) => new Promise((done) => {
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
  crossedWrong: 0.1,     // the share of crossing pairs who may come out with another fruit than they had
  fruitGone: 3.5,        // seconds a fruit may stay when its person has left for good
  emptyAfter: 30,        // seconds after everyone has left until nothing of them may be left
  memoryGrowth: 2,       // MB the page may grow from the third busy spell to the last (the first two are warming up: it levels off after)
  armExtraDelay: 40,     // ms later a real arm movement may reach the fruit because of the arm filter
  gestureExtraDelay: 0.1,// seconds later a gesture may start because of it
  glitchesRemoved: 0.5,  // the share of the time an arm is clearly wrong (over 45 degrees) that the filter must remove
                         // (it removes about 0.65; the first goal, 0.8, couldn't be had without making quick arms late)
  joinedWithin: 6,       // seconds two people moving in time may wait until their garland joins them...
  bloomWithin: 15,       // ...and until every flower is open
  keepsJoined: 0.9,      // the share of the next 20 s it must stay joined while they keep going
  joinedByChance: 0.05,  // the share of the time two people who aren't together may be joined anyway
  bridgeWithin: 2,       // seconds from two people reaching out to a whole bridge...
  ladybirdWithin: 5,     // ...and to a ladybird walking on it
  crossWithin: 4,        // seconds she may take to come to a hand that's just been lifted
  familyWithin: 40,      // seconds until all five little ones, for two people taking turns
  bridgeByChance: 0.05,  // the share of the time there may be a bridge for people who aren't reaching for each other
  rowTwoBirds: 1,        // seconds a row may have two ladybirds walking
  rowEndToEnd: { 3: 7, 4: 10 },  // seconds she may take from one end of a row to the other, by the number of people
  rowVisits: 2,          // times everyone in a row of four must get her in a minute of lifting at random
  rowTurn: 30,           // seconds anyone in a row who keeps calling may wait for her
  rowDraws: 7,           // more draws a row may cost: 5, and 2 for the wings while any of them flies
  rowWithout: 3,         // seconds a row may be without her after somebody joins or leaves
  goalLate: 1,           // seconds between the last one getting her and the whole row flowering
  goalEnds: 17,          // seconds until a row of four flowers, once the two ends begin to take turns
  goalDraws: { closed: 0, open: 3 },  // more draws for buds, and for flowers (the same flowers as the garlands')
  bridgeDraws: 5,        // more draws a bridge may cost
  kindWidth: 1.25,       // how many times the apple's width any kind may be
  kindParts: 5,          // how many more shapes to draw than the plainest kind any may have (the carrot has 5 leaves)
  kindArms: { up: 0.5, out: 0.75 },  // the share of its arms that must show from the TV, raised or held out (the first five fruit are let off "up")
  showGoneWithin: 6,     // seconds after a real person is found until the pretend pair must be gone
  showMemory: 5,         // MB that 40 more shows may leave behind (about 2.6 comes with the hours passing, show or no show; keeping the fruit is 70)
  showApart: 0.8,        // metres a pretend fruit must keep from real people
  realWrong: 0.01        // the share of the time an arm may be clearly wrong when the tracker makes no mistakes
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
      const known = s.angles && s.angles[i];           // (the arms test: [upper arm, forearm], from hanging down)
      const angle = known ? known[0] : ARMS[s.arms][i] + (s.arms === "down" ? swing * side : 0);
      const fore = known ? known[1] : angle;
      const sx = s.x + side * s.top * 0.12, sy = s.top * 0.82;
      const ex = sx + side * Math.sin(angle) * unit, ey = sy - Math.cos(angle) * unit;
      put(shoulder, sx, sy); put(elbow, ex, ey);
      put(wrist, ex + side * Math.sin(fore) * unit, ey - Math.cos(fore) * unit);
      put(hip, s.x + side * s.top * 0.07, s.top * 0.52);
    });
    if (s.spoil) s.spoil(points);                      // (the arms test: the tracker's mistakes)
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
  room.plugIn = (fault, change) => {
    const settings = window.FRUIT_SETTINGS;
    for (const one of change ? change.split(",") : []) {
      const [name, value] = one.split("=");
      if (typeof settings[name] !== "number" || !Number.isFinite(Number(value))) throw new Error("--set: no such number in the settings: " + one);
      settings[name] = Number(value);
    }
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
    if (fault === "no-arm-filter") Object.defineProperty(settings, "armFilter", { get: () => false, set() {} });
    if (fault === "slow-arms") { const u = SkeletonArms.prototype.update; SkeletonArms.prototype.update = function (...a) { const now = u.apply(this, a); if (!settings.armFilter) return now; (this.old = this.old || []).push(now); return this.old.length > 3 ? this.old.shift() : now; }; }
    if (fault === "any-movement") { const c = InTime.compare; InTime.compare = (...a) => { const r = c(...a); return { ...r, match: r.both ? 1 : 0 }; }; }
    if (fault === "never-in-time") { const c = InTime.compare; InTime.compare = (...a) => ({ ...c(...a), match: 0 }); }
    if (fault === "no-waiting") settings.hiddenSeconds = 0;
    if (fault === "anyone") FruitWorld.prototype.behind = () => true;
    if (fault === "ladybird-down") settings.ladybirdClimbs = -1;
    if (fault === "any-reach") { settings.ladybirdReach = [0.3, 3.1]; settings.ladybirdKeep = [0.2, 3.1]; settings.ladybirdSteady = 99; }
    if (fault === "hidden-arms") for (const look of Object.values(FRUIT_LOOKS)) look.shoulderOut = 0.3;
    if (fault === "blooms-early") { const m = Reaching.prototype.meet; Reaching.prototype.meet = function (line, s) { for (const p of Reaching.people(line)) if (line.links.length > 2 && !line.bloom && line.time > 9) this.met.set(p, 0); m.call(this, line, s); }; }
    if (fault === "keeps-gone") { const p = Reaching.people; Reaching.people = (line) => { const now = p(line); for (const one of now) (line.all = line.all || new Set()).add(one); return now.length > 2 ? [...line.all] : now; }; }
    if (fault === "forgets-buds") settings.ladybirdBudMemory = 0;
    if (fault === "never-restless") settings.ladybirdRestSeconds = 999;
    if (fault === "one-each") settings.ladybirdLine = false;
    if (fault === "stops-level") Reaching.prototype.calling = function (line, i, way) { const q = line.links[i]; return q ? Math.max(0, this.slope(q) * way) : 0; };
    if (fault === "forgets-family") { const m = Reaching.prototype.moveTo; Reaching.prototype.moveTo = function (line, run) { if (line.links.length !== run.length) line.crossings = 0; m.call(this, line, run); }; }
    if (fault === "show-stays") GarlandShow.people = () => [];
    if (fault === "show-keeps") { const b = GarlandShow.prototype.begin; GarlandShow.prototype.begin = function (world) { b.call(this, world); (window.kept = window.kept || []).push(...this.pair); }; }
    if (fault === "show-counts") { const b = GarlandShow.prototype.begin; GarlandShow.prototype.begin = function (world) { b.call(this, world); for (const p of this.pair) world.players.set(p.id, p); }; }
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
      // (somebody who was hidden and comes out on the other side: their fruit slides over to them first)
      if (far > limits.fruitDistance && s.foundFor > 0.3) room.problem("a fruit is too far from its person", `(${far.toFixed(2)} m, person ${s.key})`);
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
    const { world, butterflies, crows, depth, skeletons, scene, garlands } = window.fruitField;
    return { fruit: world.players.size, lumps: world.stillShapes.length, butterflies: butterflies.flock.length, smoke: butterflies.puffs.length,
      notes: world.notes.notes.length, garlands: garlands.rules.pairs.length, bridges: window.fruitField.bridges.rules.pairs.length, "ladybirds flying off": window.fruitField.bridges.leaving.length, "arms remembered": window.fruitField.bridges.rules.arms.size, "people whose movements are remembered": garlands.rules.moves.size, "remembered by the depth reader": depth.people.size,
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
    response.end(page.replace(start, `<script>room.plugIn(${JSON.stringify(fault)}, ${JSON.stringify(change)})</script>` + start));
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
// Many small pictures on one numbered sheet (shots: data addresses).
async function sheetOf(page, shots, across, name) {
  const sheet = await page.evaluate(async ({ shots, across }) => {
    const w = 384, h = 216, canvas = Object.assign(document.createElement("canvas"), { width: w * across, height: h * Math.ceil(shots.length / across) }), ctx = canvas.getContext("2d");
    for (const [i, src] of shots.entries()) {
      const img = new Image(); img.src = src; await img.decode();
      const x = i % across * w, y = Math.floor(i / across) * h;
      ctx.drawImage(img, x, y, w, h); ctx.strokeStyle = "#fff"; ctx.lineWidth = 4; ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = "#000"; ctx.fillRect(x + 4, y + 4, 34, 26); ctx.fillStyle = "#fff"; ctx.font = "bold 18px sans-serif"; ctx.fillText(i + 1, x + 10, y + 23);
    }
    return canvas.toDataURL("image/png");
  }, { shots, across });
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, name + ".png"), Buffer.from(sheet.split(",")[1], "base64"));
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
    const grown = sizes[sizes.length - 1].memory - sizes[Math.min(2, sizes.length - 2)].memory;
    if (grown > LIMITS.memoryGrowth) fail(`memory grew ${grown.toFixed(1)} MB from the third crowd to the last`);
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
        const gap = [0.3, 0.5, 0.8][i % 3], both = i % 2 === 0, nearer = i % 4 < 2 ? 1 : -1, diagonal = i % 8 < 4, back = i % 5 === 4;        // (back: they turn round while lost. nearer: which of the two is in front)
        const pair = [-1, 1].map((side) => room.add("person", { x: side * 2, z: 3.5 + side * nearer * gap / 2, top: 1.5, think: (s, seconds) => {
          if (s.back) s.x += side * 0.8 * seconds; else if (Math.abs(s.x) < 2.6) s.x -= side * 0.8 * seconds;
          if (diagonal) s.z = 3.5 + side * nearer * gap / 2 * Math.max(-1, Math.min(1, 1 - side * s.x));      // (the one behind comes to the front as they meet)
        } }));
        room.step(2.2);
        const before = pair.map((s) => s.fruit);
        // lost as they meet, found again 0.7 s later under new numbers (as the helper does when it loses someone)
        for (const s of both ? pair : [pair[0]]) { s.hidden = true; }
        if (back) for (const s of pair) s.back = true;
        room.step(0.7);
        for (const s of pair) if (s.hidden) { s.hidden = false; const old = s.id; s.id = 100000 + old; s.trackedFor = 0; s.fruit = undefined; }
        room.step(2);
        const after = pair.map((s) => { const p = fruitField.world.players.get(s.id); return p ? p.kind : "none"; });
        const result = after.join() === before.join() ? "kept" : after.join() === [...before].reverse().join() ? "swapped" : "someone got a new fruit";
        const name = `${both ? "both" : "one"} lost, ${diagonal ? "changing who's in front" : "straight past"}${back ? ", and turning back" : ""}`;
        (tally[name] = tally[name] || {})[result] = (tally[name][result] || 0) + 1;
        for (const s of pair) room.shapes.splice(room.shapes.indexOf(s), 1);
        room.step(12);
      }
      return tally;
    });
    for (const [name, t] of Object.entries(r)) {
      const all = Object.values(t).reduce((a, b) => a + b, 0), wrong = all - (t.kept || 0), line = `${name}: ${Object.entries(t).map(([k, n]) => `${n} ${k}`).join(", ")}`;
      // (both lost at once is only reported: nothing tells two people who walk on from two who turn back. The real helper keeps the nearer one in view.)
      if (name.startsWith("one") && wrong > all * LIMITS.crossedWrong) fail(line); else note(line);
    }
    await checkEmpty(page, "after the last pair");

    // Somebody stands hidden behind a friend; meanwhile a third person walks up. And somebody who really leaves.
    const h = await page.evaluate(() => {
      const kindOf = (s) => { const p = fruitField.world.players.get(s.id); return p ? p.character : null; };
      const clear = () => { room.shapes.length = 0; room.step(20); };
      const found = (s) => { s.hidden = false; s.id = 200000 + s.id; s.trackedFor = s.foundFor = 0; s.fruit = undefined; };
      const out = { hidden: {}, third: {}, left: [], behindLeft: [] };
      const add = (to, k) => { to[k] = (to[k] || 0) + 1; };
      for (let i = 0; i < 16; i++) {
        const way = i % 2 ? 1 : -1, long = [1, 2, 3.5, 5][i % 4], third = i % 8 >= 4;
        const sway = (s) => { s.x = s.home + 0.25 * Math.sin(room.now * 1.5 + i); };           // (nobody stands like a post: that's a rock)
        const front = room.add("person", { x: 0, home: 0, z: 2.8, top: 1.6, think: sway }), back = room.add("person", { x: way * 1.2, home: way * 1.2, z: 3.5, top: 1.5, think: sway });
        room.step(1.5);
        back.think = (s, sec) => { s.x -= Math.sign(s.x) * Math.min(Math.abs(s.x), 0.9 * sec); if (Math.abs(s.x) < 0.3) s.hidden = true; };
        room.step(1.5);
        const mine = kindOf(front), theirs = [...fruitField.world.players.values()].find((p) => p.character !== mine);
        back.think = null;
        const other = third ? room.add("person", { x: way * 2.6, z: 3.1, top: 1.6, think: (s, sec) => { if (Math.abs(s.x) > 0.9) s.x -= way * 1.2 * sec; else s.x = way * (0.9 - 0.15 * (1 + Math.sin(room.now * 1.5))); } }) : null;
        room.step(long);
        back.x = -way * 0.35; found(back);
        back.think = (s, sec) => { if (Math.abs(s.x) < 1.3) s.x -= way * 0.9 * sec; };
        room.step(1.5);
        add(out.hidden, `${long} s`, 0);
        const got = fruitField.world.players.get(back.id) === theirs;
        out.hidden[`${long} s`] -= got ? 1 : 0;
        if (other) add(out.third, fruitField.world.players.get(other.id) === theirs ? "got the hidden one's fruit" : fruitField.world.players.get(other.id) ? "got their own" : "got none");
        clear();
      }
      // gone for good: how long does a fruit stay, with nobody in front, and with somebody standing in front who then walks off?
      for (const friend of [false, true]) {
        const s = room.add("person", { x: 1.4, z: 3.5, top: 1.5, think: (q) => { q.x = Math.max(0.1, q.x - 0.8 / 30); } });
        const f = friend ? room.add("person", { x: 0, z: 2.6, top: 1.6, think: (q) => { q.x += q.off ? 1 / 30 : 0; } }) : null;
        room.step(1.9);
        const p = fruitField.world.players.get(s.id);
        room.shapes.splice(room.shapes.indexOf(s), 1);
        if (!p) throw new Error("nobody became a fruit");
        if (f) { room.step(2); if (!fruitField.world.players.has(p.id)) out.tooSoon = true; f.off = true; }
        let t = 0; while ([...fruitField.world.players.values()].includes(p) && t < 20) { room.step(0.1); t += 0.1; }
        out[friend ? "behindLeft" : "left"].push(t);
        clear();
      }
      return out;
    });
    if (pictures) {                                      // (two friends; one goes behind the other and stays there 4 s; and comes out again)
      const go = (code) => page.evaluate(code);
      await go(() => {
        room.shapes.length = 0; room.step(3);
        window.front = room.add("person", { x: 0.2, z: 2.9, top: 1.7, think: (s) => { s.x = 0.2 + 0.2 * Math.sin(room.now * 1.5); } });
        window.back = room.add("person", { x: 1.3, z: 3.7, top: 1.5, think: (s) => { s.x = Math.max(1.3 - 0.9 * Math.max(0, room.now - window.from), 0.45); if (s.x < 0.6) s.hidden = true; } });
        window.from = room.now + 2; room.step(2);
      });
      await picture(page, "hidden-1-before");
      await go(() => room.step(5)); await picture(page, "hidden-2-behind-4s");
      await go(() => { back.hidden = false; back.id = 999999; back.trackedFor = 0; back.fruit = undefined; back.x = -0.2; back.think = (s, sec) => { s.x = Math.max(-1.2, s.x - 0.9 * sec); }; room.step(1.5); });
      await picture(page, "hidden-3-out-again");
      await go(() => { room.shapes.length = 0; room.step(10); });
    }
    const lost = Object.entries(h.hidden).filter(([, n]) => n);
    if (lost.length) fail(`hidden behind a friend, they came out as a new fruit: ${lost.map(([k, n]) => `${n} of 4 after ${k}`).join(", ")}`); else note("hidden behind a friend for 1 to 5 s: all 16 kept their fruit");
    if (h.third["got their own"] !== 8) fail(`a third person who walks up meanwhile: ${JSON.stringify(h.third)}`); else note("a third person who walks up meanwhile: 8 of 8 got their own fruit");
    for (const [name, list] of [["with nobody in front of them", h.left], ["behind a friend, who then walks off", h.behindLeft]]) {
      const line = `somebody leaves for good, ${name}: their fruit is gone ${list[0].toFixed(1)} s later`;
      if (list[0] > LIMITS.fruitGone) fail(line); else note(line);
    }
    if (h.tooSoon) fail("a hidden person's fruit didn't wait 2 s");
    await checkEmpty(page, "after somebody hidden has left");
    await finish(page);
  },

  async together() {
    console.log("\nTOGETHER: people moving their arms in time, or not: does a garland join them? (each person's timing wobbles)");
    const page = await openRoom();
    const results = await page.evaluate((seed) => {
      let state = 977 + seed * 31;
      const random = () => { state = (state * 1664525 + 1013904223) % 4294967296; return state / 4294967296; };
      const between = (a, b) => a + random() * (b - a);
      const jiggle = () => (random() + random() + random() - 1.5) * 2;
      const beat = (t) => 0.5 - 0.5 * Math.cos(2 * Math.PI * t);                 // (0 to 1 and back, once a beat)
      // What arms can do, at beat t: [[upper, fore] of the person's right side, then left], from hanging down
      const both = (low, high) => (t) => { const a = low + (high - low) * beat(t); return [[a, a], [a, a]]; };
      const raise = both(0.15, 2.9), flap = both(1.2, 1.9), wave = (t) => [[2.4, 2 + 1.1 * beat(t)], [0.15, 0.15]];
      const mirrored = (move) => (t) => [...move(t)].reverse();
      const still = () => [[0.15, 0.15], [0.15, 0.15]], heldUp = () => [[2.9, 2.9], [2.9, 2.9]];
      // A person's own clock: beats at a tempo (a second), late by so many seconds, and never quite steady (about 0.08 s)
      const clock = (tempo, late = 0, wobble = 0.08) => { let off = 0; return { tempo, at: (t) => (t - late + (off = off * 0.97 + wobble / 4 * jiggle())) * tempo }; };
      // Someone raising and lowering their arms at moments of their own
      const ownMoments = () => { const moments = []; for (let t = 0; t < 80;) { t += between(0.3, 2.5); const long = between(0.6, 2); moments.push([t, long, between(0.8, 2.9)]); t += long; }
        return (t) => { const m = moments.find(([at, long]) => t >= at && t < at + long); const a = m ? 0.15 + (m[2] - 0.15) * beat((t - m[0]) / m[1]) : 0.15; return [[a, a], [a, a]]; }; };

      // Put people in, side by side, and watch their garlands. who: [{ move(beat), clock }] or { free(t) }
      const run = (who, seconds = 40, gap = 1.3, walk = false) => {
        const began = room.now + 3;
        const people = who.map((w, i) => {
          const angles = () => { const t = room.now - began; return t < 0 && !w.always ? still() : w.free ? w.free(t) : w.move(w.clock.at(t)); };
          const s = room.add("person", { x: (i - (who.length - 1) / 2) * gap, z: 3.4, top: 1.5, angles: still(), think: (p, sec) => { if (walk) room.wander({ area: [1.2, 2.8, 4] })(p, sec); else p.angles = angles(); } });
          if (walk) s.angles = null;
          s.spoil = (points) => { for (const k of [13, 14, 15, 16]) { points[k].x += 0.0018 * jiggle(); points[k].y += 0.0032 * jiggle(); } };
          return s;
        });
        room.step(3);
        let joinedAt = null, bloomAt = null, joined = 0, after = 0, kept = 0, most = 0, frames = 0, matches = 0, compared = 0, least = 1, pairs = 0;
        for (let i = 0; i < seconds * 30; i++) {
          room.step(1 / 30);
          const t = room.now - began, list = fruitField.garlands.rules.pairs, grown = Math.max(0, ...list.map((p) => p.grown));
          frames++; most = Math.max(most, grown);
          pairs = Math.max(pairs, list.filter((p) => p.grown >= 0.5).length);
          if (grown >= 0.5) { joined++; if (joinedAt === null) joinedAt = t; }
          if (grown >= 0.999 && bloomAt === null) bloomAt = t;
          if (joinedAt !== null && t < joinedAt + 20) { after++; if (grown >= 0.5) kept++; }
          for (const p of list) if (p.both) { matches += p.match; compared++; least = Math.min(least, p.match); }
        }
        const fruit = fruitField.world.players.size;
        for (const s of people) { s.think = room.wander(); s.leaving = true; s.angles = null; s.spoil = null; }
        room.step(14);
        return { joinedAt, bloomAt, joined: joined / frames, kept: after ? kept / after : 0, most, fruit, people: who.length, match: compared ? matches / compared : null, pairs };
      };
      const table = [], add = (name, want, r) => table.push({ name, want, ...r });
      const moves = { "raising both arms": raise, "flapping, arms out": flap, "waving one hand": wave };
      for (const [name, move] of Object.entries(moves)) {
        for (const tempo of [0.4, 0.8]) add(`${name}, ${tempo} a second, in time`, "yes", run([{ move, clock: clock(tempo) }, { move, clock: clock(tempo, 0.1) }]));
        // (quick: judged with people who keep time to about 0.04 s. At 0.08 s, only told: it works about half the time)
        add(`${name}, 1.5 a second, in time`, "yes", run([{ move, clock: clock(1.5, 0, 0.04) }, { move, clock: clock(1.5, 0.1, 0.04) }]));
        add(`${name}, 1.5 a second, wobbling more`, "tell", run([{ move, clock: clock(1.5) }, { move, clock: clock(1.5, 0.1) }]));
      }
      add("waving hands as in a mirror, 0.8 a second", "yes", run([{ move: wave, clock: clock(0.8) }, { move: mirrored(wave), clock: clock(0.8) }]));
      add("three people raising arms in time", "yes", run([0, 1, 2].map(() => ({ move: raise, clock: clock(0.7) }))));
      add("four people raising arms in time", "yes", run([0, 1, 2, 3].map(() => ({ move: raise, clock: clock(0.7) })), 40, 1));
      add("one copying the other, 0.3 s late, 0.5 a second", "tell", run([{ move: raise, clock: clock(0.5) }, { move: raise, clock: clock(0.5, 0.3) }]));
      add("one copying the other, 0.5 s late, 0.5 a second", "tell", run([{ move: raise, clock: clock(0.5) }, { move: raise, clock: clock(0.5, 0.5) }]));
      add("a big raise with a small flap, in time", "tell", run([{ move: raise, clock: clock(0.7) }, { move: flap, clock: clock(0.7) }]));
      // not together
      for (const [p, q] of [[0.4, 0.7], [0.6, 0.85], [0.8, 1.1], [1, 1.5]]) add(`raising arms at ${p} and ${q} a second`, "no", run([{ move: raise, clock: clock(p) }, { move: raise, clock: clock(q) }], 60));
      for (const tempo of [0.4, 0.8]) add(`taking turns, ${tempo} a second`, "no", run([{ move: raise, clock: clock(tempo) }, { move: raise, clock: clock(tempo, 0.5 / tempo) }], 60));
      for (let i = 1; i <= 8; i++) add(`each at their own moments, pair ${i}`, "random", run([{ free: ownMoments() }, { free: ownMoments() }], 60));
      add("in time, but 4.5 m apart", "nothing", run([{ move: raise, clock: clock(0.8) }, { move: raise, clock: clock(0.8) }], 20, 4.5 ));
      add("one person alone", "nothing", run([{ move: raise, clock: clock(0.8) }], 30));
      add("one moving, one still", "nothing", run([{ move: raise, clock: clock(0.8) }, { free: still }], 30));
      add("one moving, one holding arms up", "nothing", run([{ move: raise, clock: clock(0.8) }, { free: heldUp, always: true }], 30));
      add("two people walking about", "nothing", run([{ free: still }, { free: still }], 60, 1.3, true));
      return table;
    }, seed);
    const chance = { no: [], random: [] };
    for (const r of results) {
      const at = (t) => (t === null ? "never" : t.toFixed(1) + " s");
      console.log(`  ${r.name.padEnd(48)} joined ${at(r.joinedAt).padStart(6)}, all flowers ${at(r.bloomAt).padStart(6)}, joined ${(r.joined * 100).toFixed(0).padStart(3)}% of the time, most ${r.most.toFixed(2)}${r.match === null ? "" : `, alike ${r.match.toFixed(2)}`}${r.pairs > 1 ? `, ${r.pairs} garlands` : ""}`);
      if (r.fruit !== r.people) fail(`${r.name}: ${r.fruit} fruit for ${r.people} people, so nothing was measured`);
      if (r.want === "yes") {
        if (r.joinedAt === null || r.joinedAt > LIMITS.joinedWithin) fail(`${r.name}: joined after ${at(r.joinedAt)}`);
        if (r.bloomAt === null || r.bloomAt > LIMITS.bloomWithin) fail(`${r.name}: every flower after ${at(r.bloomAt)}`);
        if (r.kept < LIMITS.keepsJoined) fail(`${r.name}: stayed joined only ${(r.kept * 100).toFixed(0)}% of the next 20 s`);
      }
      if (chance[r.want]) chance[r.want].push(r.joined);
      if (r.want === "nothing" && r.most > 0) fail(`${r.name}: a shoot grew (${r.most.toFixed(2)})`);
    }
    // (judged apart: random moments are much harder to tell from "together" than other tempos or taking turns)
    for (const [what, list] of [["other tempos or taking turns", chance.no], ["random moments", chance.random]]) {
      const share = list.reduce((t, v) => t + v, 0) / list.length;
      note(`${what}: joined by chance ${(share * 100).toFixed(1)}% of the time`);
      if (share > LIMITS.joinedByChance) fail(`${what}: joined too often by chance`);
    }
    if (pictures) for (const [name, wait, n] of [["shoots", 2.4, 2], ["reaching", 4.4, 2], ["joined", 7.5, 2], ["flowers", 13, 2], ["three", 13, 3], ["four", 13, 4]]) {
      await page.evaluate(({ wait, n }) => {
        const began = room.now + 3;
        for (let i = 0; i < n; i++) room.add("person", { x: (i - (n - 1) / 2) * (n > 3 ? 1.05 : 1.5), z: 3.3 + (i % 2) * 0.5, top: 1.2 + (i % 3) * 0.2, think: (p) => { const t = room.now - began, a = t < 0 ? 0.15 : 1.6 - 0.9 * Math.cos(t * 4.4); p.angles = [[a, a], [a, a]]; } });
        room.step(3 + wait);
      }, { wait, n });
      await picture(page, "together-" + name);
      await page.evaluate(() => { for (const s of room.shapes) { s.think = room.wander(); s.leaving = true; s.angles = null; } room.step(16); });
    }
    await checkEmpty(page, "after the last pair");
    await finish(page);
  },

  async reach() {
    console.log("\nREACH: neighbours holding out the arm nearest the other: is there a bridge, and does the ladybird go to the higher hand?");
    const page = await openRoom();
    await page.waitForFunction(() => fruitField.crows.ready, null, { polling: 100 });      // (the crow loads in real time)
    const results = await page.evaluate((seed) => {
      let state = 1709 + seed * 37;
      const random = () => { state = (state * 1664525 + 1013904223) % 4294967296; return state / 4294967296; };
      const between = (a, b) => a + random() * (b - a), jiggle = () => (random() + random() + random() - 1.5) * 2;
      const down = 0.15, out = 1.57, step = (a, goal, most) => a + Math.sign(goal - a) * Math.min(Math.abs(goal - a), most);
      // arms(t, i): the angles wanted at t, [the arm on the person's +x side, the other]. People stand along x; arms move at 2.5 radians a second
      const run = (n, arms, { seconds = 30, gap = 1.4, tops = [1.5, 1.5, 1.5, 1.5], walk = false, exact = false, deep = 0 } = {}) => {
        const began = room.now + 3, { bridges, crows, garlands, world } = fruitField;
        const people = Array.from({ length: n }, (_, i) => {
          const now = [down, down];
          const s = room.add("person", { x: (i - (n - 1) / 2) * gap, z: 3.3 + i * deep, top: tops[i], angles: null, think: (p, sec) => {
            if (walk) return room.wander({ area: [1.2, 2.8, 4], poses: ["down"] })(p, sec);
            const want = room.now < began ? [down, down] : arms(room.now - began, i);
            for (const k of [0, 1]) now[k] = exact ? want[k] : step(now[k], want[k], 2.5 * sec);
            p.angles = now.map((a) => [a, a]);
          } });
          s.spoil = (points) => { for (const k of [13, 14, 15, 16]) { points[k].x += 0.0018 * jiggle(); points[k].y += 0.0032 * jiggle(); } };
          return s;
        });
        room.step(3);
        const r = { joinedAt: null, walkAt: null, familyAt: null, share: 0, crossings: 0, bridges: 0, garland: 0, rock: 0, crowOnBridge: 0, crows: 0, ends: [], draws: 0 };
        let frames = 0, end = 0;
        for (let i = 0; i < seconds * 30; i++) {
          room.step(1 / 30); frames++;
          const t = room.now - began, on = bridges.rules.pairs.filter((q) => q.on), whole = on.filter((q) => q.whole >= 1);
          if (on.length) r.share++;
          r.bridges = Math.max(r.bridges, whole.length);
          if (whole.length && r.joinedAt === null) r.joinedAt = t;
          for (const line of bridges.rules.lines) {
            if (line.at !== null && r.walkAt === null) r.walkAt = t;
            r.crossings = Math.max(r.crossings, line.crossings);
            if (line.crossings >= 5 && r.familyAt === null) r.familyAt = t;
            const at = line.hand === null ? 0 : line.hand ? 1 : -1;
            if (at !== end) { end = at; if (end) r.ends.push([t, end]); }
          }
          r.garland = Math.max(r.garland, 0, ...garlands.rules.pairs.map((p) => p.grown));
          if (t > 2) for (const p of world.players.values()) r.rock = Math.max(r.rock, p.rock);
          for (const c of crows.crows) if (crows.onBody(c) && c.state === "landed") {
            r.crows++;
            const side = c.perch.spot.side, held = on.some((q) => (q.a === c.perch.player && side === 1) || (q.b === c.perch.player && side === -1));
            if (held && c.perch.spot.part !== "head") { c.heldFor = (c.heldFor || 0) + 1 / 30; r.crowOnBridge = Math.max(r.crowOnBridge, c.heldFor); }
          }
        }
        r.fruit = world.players.size; r.people = n; r.share /= frames;
        for (const s of people) { s.think = room.wander(); s.leaving = true; s.angles = null; s.spoil = null; }
        room.step(14);
        return r;
      };
      const table = [], add = (name, want, r) => table.push({ name, want, ...r });
      // person 0 (person's x lower) reaches with the +x arm, person 1 with the other
      const pair = (a, b) => (t, i) => (i === 0 ? [a(t), down] : [down, b(t)]);
      const hold = (angle) => () => angle;
      const turns = (every, first) => (t) => (Math.floor(t / every) % 2 === first ? 2.15 : 1);
      add("both reach, level", "bridge", run(2, pair(hold(out), hold(out))));
      add("both reach, one higher", "bridge", run(2, pair(hold(2.1), hold(1.2))));
      add("taking turns to lift, every 4 s", "turns", run(2, pair(turns(4, 0), turns(4, 1)), { seconds: 40 }));
      add("the same, a small child and a grown-up", "turns", run(2, pair(turns(4, 0), turns(4, 1)), { seconds: 40, tops: [1.05, 1.8] }));
      add("the same, 2.4 m apart", "turns", run(2, pair(turns(4, 0), turns(4, 1)), { seconds: 40, gap: 2.4 }));
      add("the same, one 1 m further away", "turns", run(2, pair(turns(4, 0), turns(4, 1)), { seconds: 40, deep: 1 }));
      add("three in a row, arms out", "two bridges", run(3, () => [out, out], { gap: 1.2 }));
      add("four in a row, arms out", "three bridges", run(4, () => [out, out], { gap: 1.05 }));
      // not for each other
      const beat = (t) => 0.5 - 0.5 * Math.cos(2 * Math.PI * t);
      const moments = () => { const list = []; for (let t = 0; t < 80;) { t += between(0.3, 2.5); const long = between(0.6, 2); list.push([t, long, between(0.8, 2.9)]); t += long; }
        return (t) => { const m = list.find(([at, long]) => t >= at && t < at + long); return m ? down + (m[2] - down) * beat((t - m[0]) / m[1]) : down; }; };
      for (let i = 1; i <= 8; i++) { const own = [moments(), moments()]; add(`random arm movements, pair ${i}`, "chance", run(2, (t, k) => [own[k](t), own[k](t)], { seconds: 60, exact: true })); }
      add("two people walking about", "chance", run(2, null, { seconds: 60, walk: true }));
      for (const tempo of [0.4, 0.8]) {
        add(`raising arms in time, ${tempo} a second`, "garland", run(2, (t) => { const a = down + 2.75 * beat(t * tempo); return [a, a]; }, { exact: true }));
        add(`flapping in time, arms out, ${tempo} a second`, "garland", run(2, (t) => { const a = 1.2 + 0.7 * beat(t * tempo); return [a, a]; }, { exact: true }));
      }
      add("one person alone, arms out", "alone", run(1, () => [out, out]));
      add("one reaching, the other not", "none", run(2, pair(hold(out), hold(down))));
      add("both reaching away from each other", "none", run(2, (t, i) => (i === 0 ? [down, out] : [out, down])));
      add("both reaching, but 3.6 m apart", "none", run(2, pair(hold(out), hold(out)), { gap: 3.6 }));
      return table;
    }, seed);
    const chance = [];
    for (const r of results) {
      const at = (t) => (t === null ? "never" : t.toFixed(1) + " s");
      const gaps = r.ends.slice(1).map(([t], i) => t - r.ends[i][0]);
      console.log(`  ${r.name.padEnd(44)} joined ${at(r.joinedAt).padStart(6)}, she walks from ${at(r.walkAt).padStart(6)}, crossings ${String(r.crossings).padStart(2)}, all five ${at(r.familyAt).padStart(6)}, bridge ${(r.share * 100).toFixed(0).padStart(3)}% of the time${r.bridges > 1 ? `, ${r.bridges} bridges` : ""}${r.garland > 0.08 ? `, garland ${r.garland.toFixed(2)}` : ""}${r.crows ? ", crows came" : ""}`);
      if (r.fruit !== r.people) fail(`${r.name}: ${r.fruit} fruit for ${r.people} people, so nothing was measured`);
      if (r.crowOnBridge > 1) fail(`${r.name}: a crow stood on an arm that holds a bridge for ${r.crowOnBridge.toFixed(1)} s`);
      const wants = { bridge: 1, turns: 1, "two bridges": 2, "three bridges": 3 }[r.want];
      if (wants) {
        if (r.joinedAt === null || r.joinedAt > LIMITS.bridgeWithin) fail(`${r.name}: joined after ${at(r.joinedAt)}`);
        if (r.walkAt === null || r.walkAt > LIMITS.ladybirdWithin) fail(`${r.name}: the ladybird was there after ${at(r.walkAt)}`);
        if (r.bridges !== wants) fail(`${r.name}: ${r.bridges} bridges, not ${wants}`);
        if (r.rock > 0) fail(`${r.name}: someone began turning to stone (${r.rock.toFixed(2)})`);
      }
      if (r.want === "turns") {
        if (r.familyAt === null || r.familyAt > LIMITS.familyWithin) fail(`${r.name}: all five little ones after ${at(r.familyAt)}`);
        // every arrival: at the hand that's higher then (person 0 lifts first; the game is a mirror, so they're on the right: 1), and soon after it was lifted.
        // (half a second is allowed for the tracker and the arms to swap over: she may already be arriving at the other hand)
        for (const [t, end] of r.ends) {
          const turn = Math.floor((t - 0.5) / 4), higher = turn % 2 ? -1 : 1, took = t - turn * 4;
          if (end !== higher) { fail(`${r.name}: at ${t.toFixed(1)} s she reached the LOWER hand`); break; }
          if (turn > 1 && took > LIMITS.crossWithin) fail(`${r.name}: she took ${took.toFixed(1)} s to come`);
        }
        if (gaps.length) note(`${r.name}: she arrives ${(r.ends.slice(1).reduce((s, [t]) => s + t % 4, 0) / gaps.length).toFixed(1)} s after an arm is lifted`);
      }
      if (r.want === "chance") chance.push(r.share);
      if (["none", "alone"].includes(r.want) && r.share > 0) fail(`${r.name}: there was a bridge ${(r.share * 100).toFixed(0)}% of the time`);
      if (r.want === "alone" && !r.crows) fail(`${r.name}: no crows came`);
      if (r.want === "garland") { if (r.garland < 0.999) fail(`${r.name}: lost their garland (${r.garland.toFixed(2)})`); if (r.share > LIMITS.bridgeByChance) fail(`${r.name}: a bridge ${(r.share * 100).toFixed(0)}% of the time`); }
    }
    const share = chance.reduce((t, v) => t + v, 0) / chance.length;
    note(`not reaching for each other: a bridge ${(share * 100).toFixed(1)}% of the time, at most ${(Math.max(...chance) * 100).toFixed(1)}%`);
    if (Math.max(...chance) > LIMITS.bridgeByChance) fail("too many bridges by accident");
    await checkEmpty(page, "after the last pair");
    if (pictures) {
      // rows of pictures for someone who hasn't seen the game: the true rule, and a false one where she goes to the LOWER hand
      const act = () => page.evaluate(() => {
        // (fair weather and no crows, so nothing else could seem to be the cause)
        fruitField.landscape.weather.nextStormIn = 999; fruitField.crows.ready = false;
        room.shapes.length = 0; room.step(18);
        const began = room.now + 3, now = {};
        [0, 1].forEach((i) => room.add("person", { x: (i - 0.5) * 1.5, z: 3.2, top: [1.55, 1.3][i], think: (p, sec) => {
          const t = room.now - began, down = 0.15;
          const mine = t < [0, 2.5][i] ? down : t > 21 && i ? down : t < 5 ? 1.57 : Math.floor((t - 5) / 4) % 2 === i ? 2.15 : 1;
          now[i] = (now[i] ?? down) + Math.max(-2.5 * sec, Math.min(2.5 * sec, mine - (now[i] ?? down)));
          p.angles = i === 0 ? [[now[i], now[i]], [down, down]] : [[down, down], [now[i], now[i]]];
        } }));
        room.step(3.5);
      });
      for (const [name, climbs] of [["true", 1], ["false", -1]]) {
        await page.evaluate((c) => { FRUIT_SETTINGS.ladybirdClimbs = c; }, climbs);
        await act();
        const shots = [];
        for (let n = 0; n < 24; n++) shots.push(await page.evaluate(() => { room.step(0.93); room.draw = true; room.step(0.034); room.draw = false; return fruitField.renderer.domElement.toDataURL("image/jpeg", 0.92); }));
        await sheetOf(page, shots, 4, `reach-${name}`);
      }
      await page.evaluate(() => { FRUIT_SETTINGS.ladybirdClimbs = 1; fruitField.crows.ready = true; room.shapes.length = 0; room.step(18); });
      for (const n of [2, 3]) {
        await page.evaluate((n) => { for (let i = 0; i < n; i++) room.add("person", { x: (i - (n - 1) / 2) * 1.4, z: 3, top: 1.2 + (i % 2) * 0.4, angles: [[1.3 + i * 0.3, 1.3 + i * 0.3], [1.57, 1.57]] }); room.step(9); }, n);
        await picture(page, `reach-${n}`);
        await page.evaluate(() => { room.shapes.length = 0; room.step(18); });
      }
      // can the reaching arm be seen on every fruit?
      const kinds = await page.evaluate(() => FRUIT_SETTINGS.fruits);
      for (const kind of kinds) {
        await page.evaluate((kind) => { fruitField.world.pickFruit = () => kind; [0, 1].forEach((i) => room.add("person", { x: (i - 0.5) * 1.5, z: 3.2, top: 1.5, angles: i ? [[0.15, 0.15], [2, 2]] : [[1.2, 1.2], [0.15, 0.15]] })); room.step(6); }, kind);
        await picture(page, `reach-${kind}`);
        await page.evaluate(() => { room.shapes.length = 0; room.step(18); });
      }
      const draws = await page.evaluate(() => {
        const { renderer, bridges } = fruitField, count = () => { renderer.info.autoReset = false; renderer.info.reset(); room.draw = true; room.step(0.034); room.draw = false; return [renderer.info.render.calls, renderer.info.render.triangles]; };
        for (const i of [0, 1]) room.add("person", { x: (i - 0.5) * 1.4, z: 3, top: 1.4, angles: [[1.57, 1.57], [1.57, 1.57]] });
        room.step(8); const on = count();
        for (const m of [bridges.grass, bridges.birds, bridges.wings]) m.visible = false;
        const off = count();
        for (const m of [bridges.grass, bridges.birds, bridges.wings]) m.visible = true;
        return { on, off };
      });
      note(`a bridge costs ${draws.on[0] - draws.off[0]} draws and ${((draws.on[1] / draws.off[1] - 1) * 100).toFixed(1)}% more triangles`);
      if (draws.on[0] - draws.off[0] > LIMITS.bridgeDraws) fail("a bridge costs too many draws");
    }
    await finish(page);
  },

  async row() {
    console.log("\nROW: three or four people in a row, each holding an arm out to the next: does ONE ladybird go along the whole row?");
    const page = await openRoom();
    await page.waitForFunction(() => fruitField.crows.ready, null, { polling: 100 });      // (the crow loads in real time)
    const results = await page.evaluate((seed) => {
      let state = 2203 + seed * 41;
      const random = () => { state = (state * 1664525 + 1013904223) % 4294967296; return state / 4294967296; };
      const between = (a, b) => a + random() * (b - a), jiggle = () => (random() + random() + random() - 1.5) * 2;
      const down = 0.15, out = 1.57, high = 2.15, low = 1, step = (a, goal, most) => a + Math.sign(goal - a) * Math.min(Math.abs(goal - a), most);
      const { bridges, world } = fruitField;
      // arms(t, i): [the arm towards the next person, the arm towards the one before]. What comes back: every moment, who has her
      const run = (n, arms, seconds, gap = n > 3 ? 1.05 : 1.3) => {
        const began = room.now + 3;
        const people = Array.from({ length: n }, (_, i) => {
          const now = [down, down];
          const s = room.add("person", { x: (i - (n - 1) / 2) * gap, z: 3.3, top: [1.6, 1.2, 1.5, 1.3][i], angles: null, think: (p, sec) => {
            const want = room.now < began ? [down, down] : arms(room.now - began, i);
            for (const k of [0, 1]) now[k] = step(now[k], want[k], 2.5 * sec);
            p.angles = now.map((a) => [a, a]);
          } });
          s.spoil = (points) => { for (const k of [13, 14, 15, 16]) { points[k].x += 0.0018 * jiggle(); points[k].y += 0.0032 * jiggle(); } };
          return s;
        });
        room.step(3);
        const moments = [];
        for (let i = 0; i < seconds * 30; i++) {
          room.step(1 / 30);
          const lines = bridges.rules.lines, line = lines.find((l) => l.at !== null);
          // (at a hand, or flying over someone: she's theirs. The game is a mirror, so person 0 is on the right)
          const holder = line && (line.over || line.at % 1 === 0) ? line.links.flatMap((q, k) => (k ? [q.b] : [q.a, q.b]))[Math.floor((line.at + 1) / 2)] : null;
          const who = holder ? people.findIndex((s) => world.players.get(s.id) === holder) : -1;
          moments.push({ t: room.now - began, birds: lines.filter((l) => l.at !== null).length, who, family: line ? line.crossings : 0, bridges: bridges.rules.pairs.filter((q) => q.on && q.whole >= 1).length,
                         rock: Math.max(...[...world.players.values()].map((p) => p.rock)) });
        }
        const fruit = world.players.size;
        for (const s of people) { s.think = room.wander(); s.leaving = true; s.angles = null; s.spoil = null; }
        room.step(14);
        return { n, fruit, moments };
      };
      const both = (a) => [a, a], table = {};
      // the two ends take turns to call; the ones in the middle just hold their arms out
      // (every 8 s, so she hasn't been with anyone long enough to get restless: it's the call that brings her)
      for (const [n, every] of [[3, 8], [4, 8]]) table[`ends${n}`] = { every, ...run(n, (t, i) => { const mine = Math.floor(t / every) % 2 ? n - 1 : 0; return both(i === mine ? high : i === 0 || i === n - 1 ? low : out); }, every * 6) };
      // the middle one keeps her while nobody else calls; then (20 s) both ends call too, less high, and must get a turn
      table.keep = run(3, (t, i) => both(t < 5 ? out : i === 1 ? 2.55 : t < 20 ? out : 2.05), 50);
      // everybody holds their arms up as high as each other, and nobody gives way
      table.all = run(4, (t) => both(t < 3 ? out : 2.3), 60);
      // four people who lift and lower at random moments
      const moods = Array.from({ length: 4 }, () => { const list = []; for (let t = 4; t < 70; t += between(2, 5)) list.push([t, [high, high, out, low][Math.floor(random() * 4)]]); return list; });
      table.random = run(4, (t, i) => both((moods[i].filter(([at]) => at <= t).at(-1) || [0, out])[1]), 64);
      // two people have a family; a third joins (24 s), the first leaves (34 s), and comes back (42 s)
      table.change = run(3, (t, i) => {
        const turn = Math.floor(t / 4) % 2 === i % 2 ? high : low;
        if (i === 2 && t < 24) return both(down);
        if (i === 0 && t > 34 && t < 42) return both(down);
        return both(turn);
      }, 52);
      // two pairs, each with a ladybird, take each other's hand (20 s), and the middle lets go again (32 s)
      table.merge = run(4, (t, i) => {
        const turn = Math.floor(t / 4) % 2 === i % 2 ? high : low, apart = t < 20 || t > 32;
        return [i === 1 && apart ? down : turn, i === 2 && apart ? down : turn];
      }, 44);
      return table;
    }, seed);
    const longest = (moments, test) => { let most = 0, now = 0; for (const m of moments) { now = test(m) ? now + 1 / 30 : 0; most = Math.max(most, now); } return most; };
    for (const [name, r] of Object.entries(results)) if (r.fruit !== r.n) fail(`${name}: ${r.fruit} fruit for ${r.n} people, so nothing was measured`);
    for (const name of ["ends3", "ends4", "keep", "all", "random"]) {
      const { moments, n } = results[name], two = longest(moments, (m) => m.birds > 1);
      if (Math.max(...moments.map((m) => m.bridges)) !== n - 1) fail(`${name}: there weren't ${n - 1} bridges`);
      if (two > LIMITS.rowTwoBirds) fail(`${name}: two ladybirds in one row for ${two.toFixed(1)} s`);
      if (Math.max(...moments.filter((m) => m.t > 2).map((m) => m.rock)) > 0) fail(`${name}: someone began turning to stone`);
    }
    for (const n of [3, 4]) {
      const { moments, every } = results[`ends${n}`], took = [];
      for (let turn = 1; turn < 6; turn++) {
        const caller = turn % 2 ? n - 1 : 0, came = moments.find((m) => m.t > turn * every + 0.3 && m.t < (turn + 1) * every && m.who === caller);
        took.push(came ? came.t - turn * every : null);
      }
      note(`${n} people, the ends calling in turn: from end to end in ${took.map((t) => (t === null ? "never" : t.toFixed(1))).join(", ")} s; ${Math.max(...moments.map((m) => m.family))} crossings`);
      if (took.some((t) => t === null || t > LIMITS.rowEndToEnd[n])) fail(`${n} people: she doesn't get from end to end in ${LIMITS.rowEndToEnd[n]} s`);
    }
    const kept = results.keep.moments.filter((m) => m.t > 9 && m.t < 20);
    note(`the middle one lifts both arms, nobody else calls: they keep her ${(kept.filter((m) => m.who === 1).length / kept.length * 100).toFixed(0)}% of the time`);
    if (kept.some((m) => m.who !== 1)) fail("the middle one can't keep her");
    for (const [name, from] of [["keep", 20], ["all", 3]]) {
      const { n, moments } = results[name], after = moments.filter((m) => m.t > from), waits = Array.from({ length: n }, (_, i) => longest(after, (m) => m.who !== i));
      note(`${name === "all" ? "all four hold their arms equally high" : "then the ends call too, less high"}: the longest wait of each ${waits.map((w) => w.toFixed(0)).join(", ")} s`);
      if (Math.max(...waits) > LIMITS.rowTurn) fail(`${name}: someone waited ${Math.max(...waits).toFixed(0)} s for her`);
    }
    const visits = [0, 0, 0, 0], waits = [0, 1, 2, 3].map((i) => longest(results.random.moments.filter((m) => m.t > 4), (m) => m.who !== i));
    let last = -1;
    for (const m of results.random.moments) if (m.who >= 0 && m.who !== last) { last = m.who; visits[last]++; }
    note(`four people lifting at random for a minute: she comes to them ${visits.join(", ")} times; the longest wait of each ${waits.map((w) => w.toFixed(0)).join(", ")} s`);
    if (Math.min(...visits) < LIMITS.rowVisits) fail(`someone in the row got her only ${Math.min(...visits)} times in a minute`);
    for (const [name, from, until] of [["change", 22, 52], ["merge", 18, 44]]) {
      const part = results[name].moments.filter((m) => m.t > from && m.t < until), first = part[0].family, without = longest(part, (m) => !m.birds);
      const lost = part.find((m, i) => i && m.birds && name === "change" && m.family < first);
      note(`${name}: ${first} crossings before, ${part.at(-1).family} at the end; at most ${without.toFixed(1)} s without a ladybird`);
      if (first < 2) fail(`${name}: there was no family to lose, so nothing was measured`);
      if (lost) fail(`${name}: they lost their little ones at ${lost.t.toFixed(1)} s`);
      if (without > LIMITS.rowWithout) fail(`${name}: ${without.toFixed(1)} s without a ladybird`);
    }
    const joined = results.merge.moments.filter((m) => m.t > 23 && m.t < 31), apart = results.merge.moments.filter((m) => m.t > 37);
    if (longest(joined, (m) => m.birds !== 1) > LIMITS.rowTwoBirds) fail("merge: two rows became one, but not with one ladybird");
    if (!apart.every((m) => m.birds === 2)) fail("merge: after they let go again, each pair should have a ladybird");
    await checkEmpty(page, "after the last row");
    if (pictures) {
      // the same four people doing the same things: with one ladybird for the row, and (the old game) with one on each bridge
      for (const [name, together] of [["true", true], ["false", false]]) {
        await page.evaluate((together) => {
          FRUIT_SETTINGS.ladybirdLine = together;
          fruitField.landscape.weather.nextStormIn = 999; fruitField.crows.ready = false;
          room.shapes.length = 0; room.step(18);
          const kinds = ["pear", "carrot", "banana", "apple"]; fruitField.world.pickFruit = () => kinds.shift() || "apple";
          const began = room.now + 3, now = {};
          [0, 1, 2, 3].forEach((i) => room.add("person", { x: (i - 1.5) * 1.1, z: 3.4, top: [1.5, 1.25, 1.45, 1.3][i], think: (p, sec) => {
            const t = room.now - began, caller = t < 4 ? -1 : t < 11 ? 0 : t < 19 ? 3 : 1;
            const mine = t < 0 ? 0.15 : i === caller ? 2.2 : caller >= 0 && (i === 0 || i === 3) ? 1.05 : 1.57;
            now[i] = (now[i] ?? 0.15) + Math.max(-2.5 * sec, Math.min(2.5 * sec, mine - (now[i] ?? 0.15)));
            p.angles = [[now[i], now[i]], [now[i], now[i]]];
          } }));
          room.step(5);
        }, together);
        const shots = [];
        for (let n = 0; n < 24; n++) shots.push(await page.evaluate(() => { room.step(0.93); room.draw = true; room.step(0.034); room.draw = false; return fruitField.renderer.domElement.toDataURL("image/jpeg", 0.92); }));
        await sheetOf(page, shots, 4, `row-${name}`);
        // (counted twice at the same moment: as it is, and with the ladybirds and grass hidden)
        const extra = await page.evaluate(() => {
          const { renderer, bridges } = fruitField, count = () => { renderer.info.autoReset = false; renderer.info.reset(); room.draw = true; room.step(0.034); room.draw = false; return renderer.info.render.calls; };
          const on = count(), parts = [bridges.grass, bridges.birds, bridges.wings];
          for (const m of parts) m.visible = false;
          const off = count();
          for (const m of parts) m.visible = true;
          return on - off;
        });
        note(`${together ? "one ladybird for the row" : "one on each bridge"}: ${extra} draws more than none`);
        if (extra > LIMITS.rowDraws) fail("a row costs too many draws");
      }
    }
    await finish(page);
  },

  async goal() {
    console.log("\nGOAL: a row's buds: does each open when she comes, and does the row flower when, and only when, everybody has had her?");
    const page = await openRoom();
    const play = (part) => page.evaluate(({ seed, part }) => {
      let state = 3301 + seed * 43;
      const random = () => { state = (state * 1664525 + 1013904223) % 4294967296; return state / 4294967296; };
      const between = (a, b) => a + random() * (b - a), jiggle = () => (random() + random() + random() - 1.5) * 2;
      const down = 0.15, out = 1.57, high = 2.15, low = 1, step = (a, goal, most) => a + Math.sign(goal - a) * Math.min(Math.abs(goal - a), most);
      const { bridges, world } = fruitField;
      const run = (n, arms, seconds, gap = n > 3 ? 1.05 : 1.3) => {
        const began = room.now + 3;
        const people = Array.from({ length: n }, (_, i) => {
          const now = [down, down];
          const s = room.add("person", { x: (i - (n - 1) / 2) * gap, z: 3.3, top: [1.6, 1.2, 1.5, 1.3][i], angles: null, think: (p, sec) => {
            const want = room.now < began ? [down, down] : arms(room.now - began, i);
            for (const k of [0, 1]) now[k] = step(now[k], want[k], 2.5 * sec);
            p.angles = now.map((a) => [a, a]);
          } });
          s.spoil = (points) => { for (const k of [13, 14, 15, 16]) { points[k].x += 0.0018 * jiggle(); points[k].y += 0.0032 * jiggle(); } };
          return s;
        });
        room.step(3);
        const moments = [];
        for (let i = 0; i < seconds * 30; i++) {
          room.step(1 / 30);
          const line = bridges.rules.lines.find((l) => l.at !== null), fruit = people.map((s) => world.players.get(s.id));
          // (who has her is worked out here, from where the picture shows her: not asked of the rules)
          const bird = line && line.places && line.places[0].place;
          const row = line ? new Set(line.links.flatMap((q) => [q.a, q.b])) : new Set();
          const near = (p, share) => !!bird && row.has(p) && (Math.abs(bird.x - p.x) < 0.12 && bird.y > p.height || line.links.some((q) => {
            // (at their end of a bridge: when hands nearly touch, being close to one isn't enough, so it's her share of the way across)
            if (q.a !== p && q.b !== p || line.over) return false;
            const across = (bird.x - q.from.x) / (q.to.x - q.from.x), near = q.from.distanceTo(bird) + q.to.distanceTo(bird) < q.from.distanceTo(q.to) + 0.15;
            return near && (q.a === p ? across < share : across > 1 - share);
          }));
          moments.push({ t: room.now - began, has: fruit.map((p) => near(p, 0.08)), about: fruit.map((p) => near(p, 0.13)), row: fruit.map((p) => row.has(p)), size: row.size, bloom: line ? line.bloom > 0 : false,
                         buds: fruit.map((p) => (bridges.buds.has(p) ? bridges.buds.get(p).open : null)), who: line ? line.at : null });
        }
        for (const s of people) { s.think = room.wander(); s.leaving = true; s.angles = null; s.spoil = null; }
        room.step(14);
        return { n, moments };
      };
      const both = (a) => [a, a], table = {};
      const ends = (n, every) => (t, i) => { const mine = Math.floor(t / every) % 2 ? n - 1 : 0; return both(i === mine ? high : i === 0 || i === n - 1 ? low : out); };
      if (part === "rules") {
        table.ends3 = run(3, ends(3, 8), 40); table.ends4 = run(4, ends(4, 8), 40);
        table.keep = run(3, (t, i) => both(t < 5 ? out : i === 1 ? 2.55 : out), 30);                       // (nobody else calls)
        table.pair = run(2, (t, i) => both(Math.floor(t / 4) % 2 === i ? high : low), 30);
        // three in a row; a fourth joins at 12 s; the first one, who hasn't had her yet, leaves at 24 s
        table.join = run(4, (t, i) => both((i === 3 && t < 12) || (i === 0 && t > 24) ? down : i === (t < 12 ? 1 : 3) ? high : i === 0 ? low : out), 40);
        // the end one gets her, and lets go for two seconds: their flower must still be open
        table.tired = run(3, (t, i) => both(i === 0 && t > 9 && t < 11 ? down : i === 0 && t < 8 ? high : i === 2 ? low : i === 1 && t >= 8 ? high : out), 20);
      } else table["random" + part] = (() => {
        state = 5501 + part * 97;
        const moods = Array.from({ length: 4 }, () => { const list = []; for (let t = 4; t < 70; t += between(2, 5)) list.push([t, [high, high, out, low][Math.floor(random() * 4)]]); return list; });
        return run(4, (t, i) => both((moods[i].filter(([at]) => at <= t).at(-1) || [0, out])[1]), 64);
      })();
      return table;
    }, { seed, part });
    const results = await play("rules");
    for (let k = 1; k <= 8; k++) Object.assign(results, await play(k + (seed - 1) * 8));
    const every = [];
    for (const [name, { moments }] of Object.entries(results)) {
      // everybody who has had her since the last flowering, as seen in the picture
      // (two measures: clearly at their hand, so the row MUST flower; and about there, so it MAY)
      let had = new Set(), nearly = new Set(), full = null, was = false; const blooms = [];
      for (const m of moments) {
        const row = m.row.flatMap((r, i) => (r ? [i] : []));
        m.about.forEach((h, i) => { if (h && row.length > 2) nearly.add(i); });
        if (m.bloom && !was) {
          blooms.push(m.t);
          const missing = row.filter((i) => !nearly.has(i));
          if (missing.length) fail(`${name}: the row flowered at ${m.t.toFixed(1)} s, but person ${missing.join(", ")} hadn't had her`);
        }
        if (was && !m.bloom) { had = new Set(); nearly = new Set(); }
        was = m.bloom;
        m.has.forEach((h, i) => { if (h && row.length > 2) had.add(i); });
        full = row.length > 2 && !m.bloom && row.every((i) => had.has(i)) ? full ?? m.t : null;
        if (full !== null && m.t - full > LIMITS.goalLate) { fail(`${name}: everybody had her by ${full.toFixed(1)} s, but the row didn't flower`); full = Infinity; }
      }
      every.push([name, blooms]);
      if (name.startsWith("random") && !blooms.length) fail(`${name}: no flowering in a minute`);
    }
    const blooms = Object.fromEntries(every), say = (list) => (list.length ? list.map((t) => t.toFixed(0)).join(", ") + " s" : "never");
    note(`the two ends take turns: three people flower at ${say(blooms.ends3)}; four at ${say(blooms.ends4)}`);
    if (!(blooms.ends4[0] <= LIMITS.goalEnds)) fail("four people: the row flowers too late");
    note(`four people lifting at random, eight games of a minute: ${every.filter(([n]) => n.startsWith("random")).map(([, b]) => b.length).join(", ")} flowerings; the first at ${every.filter(([n, b]) => n.startsWith("random") && b.length).map(([, b]) => b[0].toFixed(0)).join(", ")} s`);
    note(`one person keeps her: flowers ${say(blooms.keep)}; two people: ${say(blooms.pair)}`);
    if (blooms.keep.length) fail("one person made the row flower alone");
    if (blooms.pair.length || results.pair.moments.some((m) => m.buds.some((b) => b !== null))) fail("two people got buds");
    const at = (r, t) => r.moments.find((m) => m.t >= t);
    note(`a fourth joins at 12 s, their bud is ${at(results.join, 15).buds[3] === null ? "missing" : "there"}; the first leaves at 24 s; flowers at ${say(blooms.join)}`);
    if (at(results.join, 15).buds[3] === null) fail("somebody joined and got no bud");
    if (!blooms.join.some((t) => t > 24)) fail("somebody left, and the others never flowered");
    const before = at(results.tired, 8.9).buds[0], after = at(results.tired, 14).buds[0];
    note(`a tired arm: their flower was ${before} open before they let go, and is ${after} when they're back`);
    if (!(before > 0.9)) fail("tired: they hadn't got her, so nothing was measured");
    if (!(after > 0.9)) fail("a tired arm cost somebody their flower");
    await checkEmpty(page, "after the last row");
    if (pictures) {
      const start = (look, kinds, tops, z = 3.4) => page.evaluate(({ look, kinds, tops, z }) => {
        fruitField.landscape.weather.nextStormIn = 999; fruitField.crows.ready = false;
        FRUIT_SETTINGS.ladybirdBuds = look !== "old";
        const rules = Reaching.prototype; window.realMeet = window.realMeet || rules.meet;
        // (the false row: the buds open one by one by the clock, whatever she does)
        rules.meet = look !== "false" ? window.realMeet : function (line, s) {
          const people = Reaching.people(line); line.row = people.length > 2; line.clock = (line.clock || 0) + s;
          const order = [people[2], people[0], people[3], people[1]].filter(Boolean), t = line.clock % 21;
          order.forEach((p, i) => { if (t > 1 + i * 3.6) this.met.set(p, 0); else this.met.delete(p); });
          line.bloom = Math.max(0, t > 1 + 3 * 3.6 ? Math.min(6, 18 - t) : 0); line.bloomFrom = line.at ?? 0;
        };
        room.shapes.length = 0; room.step(18);
        const list = [...kinds]; fruitField.world.pickFruit = () => list.shift() || "apple";
        const began = room.now + 3, now = {};
        kinds.forEach((_, i) => room.add("person", { x: (i - (kinds.length - 1) / 2) * 1.1, z, top: tops[i], think: (p, sec) => {
          const t = room.now - began, caller = t < 5 ? 2 : t < 10 ? 0 : t < 26 ? 3 : 0;
          const mine = t < 0 ? 0.15 : i === caller ? 2.2 : i === 0 || i === 3 ? 1.05 : 1.57;
          now[i] = (now[i] ?? 0.15) + Math.max(-2.5 * sec, Math.min(2.5 * sec, mine - (now[i] ?? 0.15)));
          p.angles = [[now[i], now[i]], [now[i], now[i]]];
        } }));
        room.step(5);
      }, { look, kinds, tops, z });
      for (const look of ["true", "old", "false"]) {
        await start(look, ["pear", "carrot", "banana", "apple"], [1.5, 1.25, 1.45, 1.3]);
        const shots = [];
        for (let n = 0; n < 24; n++) shots.push(await page.evaluate(() => { room.step(0.93); room.draw = true; room.step(0.034); room.draw = false; return fruitField.renderer.domElement.toDataURL("image/jpeg", 0.92); }));
        await sheetOf(page, shots, 4, `goal-${look}`);
      }
      // the other kinds, and a tall grown-up near the screen: are buds and flowers inside the picture? What do they cost?
      const all = [["strawberry", "pineapple", "watermelon", "aubergine"], ["corn", "broccoli", "pumpkin", "grapes"]], shots = [];
      for (const kinds of all) {
        await start("true", kinds, [1.8, 1.2, 1.8, 1.3], 3);
        const seen = await page.evaluate(() => {
          const { bridges, renderer, world } = fruitField, shots = [], cost = {}; let highest = -9, lowest = 9, low = 0;
          const shoot = () => { room.draw = true; room.step(0.034); room.draw = false; return renderer.domElement.toDataURL("image/jpeg", 0.92); };
          const count = () => { renderer.info.autoReset = false; renderer.info.reset(); room.draw = true; room.step(0.034); room.draw = false; return renderer.info.render.calls; };
          for (let i = 0; i < 40; i++) {
            room.step(0.5);
            for (const [p, bud] of bridges.buds) if (bud.up === 1) {
              const top = p.character.group.position.clone(); if (bud.low) { low++; top.z += 0.35; } top.y += (bud.low ? FRUIT_SETTINGS.ladybirdBudLow : p.height * 0.97 + FRUIT_SETTINGS.ladybirdBudTall) + (bud.open ? 0.06 + 0.05 + FRUIT_SETTINGS.ladybirdBudFlower * 0.51 : FRUIT_SETTINGS.ladybirdBudSize);
              const base = p.character.group.position.clone(); if (bud.low) { base.z += 0.35; base.y += FRUIT_SETTINGS.ladybirdBudLow; lowest = Math.min(lowest, base.project(fruitField.tv.near).y); }
              highest = Math.max(highest, top.project(fruitField.tv.near).y);
            }
            const open = [...bridges.buds.values()].filter((b) => b.open === 1).length, blooming = bridges.rules.lines.some((l) => l.bloom && l.bloom < 4 && l.bloom > 1);
            const name = bridges.buds.size === 4 && !open && [...bridges.buds.values()].every((b) => b.up === 1 && !b.open) ? "closed" : blooming ? "open" : null;
            if (name && !cost[name]) {
              shots.push(shoot());
              const on = count(); FRUIT_SETTINGS.ladybirdBuds = false;
              const drawn = bridges.drawBuds; bridges.drawBuds = () => {}; const off = count(); bridges.drawBuds = drawn; FRUIT_SETTINGS.ladybirdBuds = true;
              cost[name] = on - off;
            }
          }
          return { shots, cost, highest, lowest, low };
        });
        shots.push(...seen.shots);
        note(`${kinds.join(", ")}: buds and flowers reach ${((seen.highest + 1) * 50).toFixed(0)}% of the way up the picture${seen.low ? " (some grow from the grass)" : ""}; more draws: closed ${seen.cost.closed}, open ${seen.cost.open}`);
        if (seen.highest > 1 || seen.lowest < -1) fail("a bud or flower is outside the picture");
        for (const k of ["closed", "open"]) if (!(seen.cost[k] <= LIMITS.goalDraws[k])) fail(`${k} buds: ${seen.cost[k]} more draws`);
      }
      await sheetOf(page, shots, 2, "goal-kinds");
    }
    await finish(page);
  },

  async show() {
    console.log("\nSHOW: the pretend pair in the empty meadow: what does it show, and does it make room for real people?");
    const page = await openRoom();
    // (each show from its start to its end, or until a real person has chased it off)
    const whole = await page.evaluate(() => {
      const { show, world, scene } = fruitField, parts = {}, began = room.now;
      while (show.part === "off" && room.now - began < 150) room.step(1 / 30);
      const startedAfter = room.now - began + 2, order = [];
      let slipped = 1, crowsNear = 0, wet = 0, bloomedAgain = false;
      let shootMost = 0, joinedAt = null, bloomAt = null, players = 0;
      for (let from = room.now; show.part !== "off" && room.now - from < 90;) {
        if (order.at(-1) !== show.part) { order.push(show.part); parts[show.part] = room.now; }
        const grown = Math.max(0, ...show.rules.pairs.map((p) => p.grown));
        if (["coming", "apart", "look"].includes(show.part)) shootMost = Math.max(shootMost, grown);
        if (grown >= 0.5 && joinedAt === null) joinedAt = room.now - parts.together;
        if (grown >= 0.999 && bloomAt === null) bloomAt = room.now - parts.together;
        if (show.part === "slip") slipped = Math.min(slipped, grown);
        if (show.part === "again" && grown >= 0.999) bloomedAgain = true;
        if (show.part === "together" && fruitField.crows.crows.length) crowsNear++;
        if (fruitField.landscape.weather.step !== "sunny") wet++;
        players = Math.max(players, world.players.size);
        room.step(1 / 30);
      }
      FRUIT_SETTINGS.weather = false;                    // (from here on no storms: the shows come sooner)
      const partsAfterOne = scene.children.length;
      let shows = 1;
      for (let last = show.shows, i = 0; shows < 20 && i < 3000; i++) { room.step(1); if (show.shows !== last) { last = show.shows; shows++; } }
      while (show.part !== "off") room.step(1);
      return { startedAfter, order, shootMost, joinedAt, bloomAt, players, slipped, bloomedAgain, crowsNear, wet, partsAfterOne, shows, partsAfterAll: scene.children.length };
    });
    note(`starts after ${whole.startedAfter.toFixed(0)} s; ${whole.order.join(", ")}; most while apart ${whole.shootMost.toFixed(2)}; joined ${whole.joinedAt?.toFixed(1)} s and all flowers ${whole.bloomAt?.toFixed(1)} s after they start together`);
    if (whole.order.join() !== "coming,apart,look,together,slip,again,bow,going") fail("the show's parts are wrong: " + whole.order.join());
    if (!(whole.shootMost > 0 && whole.shootMost < 0.2)) fail(`while each waves alone there should be shoots and no more (${whole.shootMost.toFixed(2)})`);
    note(`out of step again it shrinks to ${whole.slipped.toFixed(2)}, then ${whole.bloomedAgain ? "every flower opens" : "NOT every flower opens"} again`);
    if (whole.slipped > 0.5 || !whole.bloomedAgain) fail("the flowers should close when they slip out of step, and open again");
    if (whole.crowsNear || whole.wet) fail(`crows (${whole.crowsNear} frames) or a storm (${whole.wet} frames) got into the show`);
    if (whole.bloomAt === null) fail("the flowers never all opened");
    if (whole.players) fail("the pretend pair counts as people (the quiet refresh would wait for them)");
    note(`after ${whole.shows} shows the scene has ${whole.partsAfterAll} parts (${whole.partsAfterOne} after the first)`);
    if (whole.shows < 20 || whole.partsAfterAll > whole.partsAfterOne) fail("shows left something behind, or stopped coming");

    // Memory: is anything kept from each show? (it climbs a little for the first two hours or so, show or no show, then levels off)
    const cdp = await page.context().newCDPSession(page), sizes = [];
    for (const more of [40, 20, 20]) {
      await page.evaluate((more) => { const { show } = fruitField, goal = show.shows + more; for (let i = 0; (show.shows < goal || show.part !== "off") && i < 4000; i++) room.step(1); }, more);
      await cdp.send("HeapProfiler.collectGarbage");
      sizes.push(await page.evaluate(() => performance.memory.usedJSHeapSize / 1e6));
    }
    note(`memory after 60, 80 and 100 shows (MB): ${sizes.map((v) => v.toFixed(1)).join(" ")}`);
    if (sizes[2] - sizes[0] > LIMITS.showMemory) fail(`40 shows left ${(sizes[2] - sizes[0]).toFixed(1)} MB behind`);

    // Real people coming in at every part of it, from both sides and from the back, walking and running
    const visits = await page.evaluate(() => {
      const { show } = fruitField, out = [];
      for (const part of ["coming", "apart", "look", "together", "slip", "again", "bow", "going"]) for (const from of ["left", "right", "back"]) for (const speed of [0.8, 2.6]) {
        for (let i = 0; !(show.part === part && show.partFor > 0.8) && i < 9000; i++) room.step(1 / 30);
        if (show.part !== part) { out.push({ part, from, speed, missed: true }); continue; }
        const start = from === "back" ? [0.3, 9.5] : [from === "left" ? 4.9 : -4.9, 4];
        const s = room.add("person", { x: start[0], z: start[1], top: 1.4, think: (p, sec) => {      // (straight to the middle of the pair)
          const dx = 0 - p.x, dz = 4 - p.z, far = Math.hypot(dx, dz); if (far > 0.05) { p.x += dx / far * Math.min(far, speed * sec); p.z += dz / far * Math.min(far, speed * sec); } } });
        let foundAt = null, goneAt = null, nearest = 99, unseen = 99, mixed = false;
        for (let i = 0; i < 12 * 30; i++) {
          room.step(1 / 30);
          if (foundAt === null && s.foundFor) foundAt = room.now;
          // (judged from 0.3 s after the camera first sees them: nobody can make room for someone it can't see yet. "unseen" tells
          // how near it came before that, at the picture's edge)
          for (const p of show.pair) if (p.size > 0.3) {
            const far = Math.hypot(p.x + s.x, p.z + s.z);
            if (foundAt !== null && room.now > foundAt + 0.3) nearest = Math.min(nearest, far);
            else if (Math.abs(p.x) < 3.2) unseen = Math.min(unseen, far);
          }
          if (goneAt === null && !show.pair.length) goneAt = room.now;
          if (goneAt !== null && show.pair.length) mixed = true;
          if (fruitField.garlands.rules.pairs.some((q) => [q.a, q.b].some((p) => String(p.id).startsWith("show")))) mixed = true;
        }
        out.push({ part, from, speed, gone: goneAt === null ? 99 : Math.max(0, goneAt - foundAt), nearest, unseen, mixed });
        room.shapes.splice(room.shapes.indexOf(s), 1);
        room.step(3);
      }
      // a table where they'd stand, and a small chair that isn't: the show goes on, beside them
      room.shapes.length = 0; room.step(20);
      room.furniture.length = 0;
      const table = room.add("thing", { name: "table", x: 0.8, z: 4, top: 0.9, width: 1.2, deep: 0.7 });
      let started = null;
      for (let i = 0; i < 90 && started === null; i++) { room.step(1); if (show.part === "apart") started = show.pair.map((p) => [p.x, p.z]); }
      const rocks = fruitField.world.thingRocks.length;
      room.shapes.splice(room.shapes.indexOf(table), 1); room.step(5);
      return { out, started, rocks };
    });
    const seen = visits.out.filter((v) => !v.missed);
    if (seen.length < visits.out.length) fail(`${visits.out.length - seen.length} visits never got their show`);
    const slow = Math.max(...seen.map((v) => v.gone)), near = Math.min(...seen.map((v) => v.nearest));
    note(`${seen.length} real people walked or ran in: the pair was gone after ${slow.toFixed(1)} s at most, and never nearer than ${near.toFixed(2)} m (${Math.min(...seen.map((v) => v.unseen)).toFixed(2)} m in the first 0.3 s, at the picture's edge)`);
    for (const v of seen) {
      if (v.gone > LIMITS.showGoneWithin) fail(`${v.part}, from the ${v.from} at ${v.speed} m/s: still there after ${v.gone.toFixed(1)} s`);
      if (v.nearest < LIMITS.showApart) fail(`${v.part}, from the ${v.from} at ${v.speed} m/s: only ${v.nearest.toFixed(2)} m from a real person`);
      if (v.mixed) fail(`${v.part}, from the ${v.from}: the pair came back or joined in while someone was there`);
    }
    note(`with a table in the middle (${visits.rocks} rock): the pair stood at ${visits.started ? visits.started.map((p) => `${p[0].toFixed(1)} across, ${(-p[1]).toFixed(1)} away`).join(" and ") : "nowhere"}`);
    if (!visits.started) fail("a table stopped the show for good");
    else if (visits.started.some(([x, z]) => Math.abs(x + 0.8) < 0.6 && Math.abs(z + 4) < 0.35)) fail("the pair stood in the table's rock");

    if (pictures) {
      // two rows of pictures for someone who hasn't seen the game: the true show, and a false one where they take turns
      for (const [name, behind] of [["true", 0], ["false", 0.5]]) {
        await page.evaluate((behind) => {
          const { show } = fruitField;
          SHOW.behind = behind; SHOW.apartBehind = 0.5 - behind;
          const c = InTime.compare; InTime.compare = behind ? (...a) => ({ ...c(...a), match: ["together", "again"].includes(show.part) ? 1 : 0 }) : c;
          room.shapes.length = 0;
          for (let i = 0; !(show.part === "coming" && show.partFor > 2) && i < 6000; i++) room.step(1 / 30);
        }, behind);
        const shots = [];
        for (let n = 0; n < 42; n++) {
          shots.push(await page.evaluate(() => { room.step(0.9); room.draw = true; room.step(0.034); room.draw = false; return fruitField.renderer.domElement.toDataURL("image/jpeg", 0.9); }));
        }
        await sheetOf(page, shots, 6, `show-${name}`);
      }
    }
    await finish(page);
  },

  async arms() {
    console.log("\nARMS: one person makes known movements; how wrong and how late are the fruit's arms, without and with the arm filter?");
    const page = await openRoom();
    const results = await page.evaluate((seed) => {
      const ease = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * t * (10 - 15 * t + 6 * t * t); };       // (how an arm really speeds up and slows down)
      // raise and lower both arms, taking this long each way, with a rest after (an odd length, so each raise starts
      // at a different moment between the tracker's answers)
      const raise = (seconds, rest = 1.037) => (t) => { const p = t % (2 * (seconds + rest)); const a = 0.15 + 2.75 * (p < seconds + rest ? ease(p / seconds) : 1 - ease((p - seconds - rest) / seconds)); return [[a, a], [a, a]]; };
      const moves = {                                  // each gives [[upper, fore] of the person's right side, then left] at a time, from hanging down
        "standing still, arms down": () => [[0.15, 0.15], [0.15, 0.15]],
        "raising both arms, 1 s": raise(1),
        "raising both arms, 0.4 s": raise(0.4),
        "raising both arms, 0.25 s": raise(0.25),
        "waving, twice a second": (t) => { const f = 2.6 + 0.6 * Math.sin(t * 4 * Math.PI); return [[2.4, f], [0.15, 0.15]]; },
        "arms out, flapping": (t) => { const a = 1.55 + 0.35 * Math.sin(t * 2 * Math.PI); return [[a, a], [a, a]]; },
        "hands swaying overhead": (t) => { const a = Math.PI + 0.25 * Math.sin(t * 3); return [[a, a], [2 * Math.PI - a, 2 * Math.PI - a]]; },
        "full circles, one a second": (t) => { const a = t * 2 * Math.PI; return [[a, a], [a, a]]; }
      };
      const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
      const run = (move, glitches, filter) => {
        FRUIT_SETTINGS.armFilter = filter;
        let state = 4241 + seed;                              // (the same mistakes with and without the filter)
        const random = () => { state = (state * 1664525 + 1013904223) % 4294967296; return state / 4294967296; };
        const jiggle = () => (random() + random() + random() - 1.5) * 2;
        const began = room.now, seen = [];
        let bad = 0, badJoint = 0, badX = 0, badY = 0;
        const s = room.add("person", { x: 0, z: 3, top: 1.6, think: (p) => { p.angles = move(room.now - began); } });
        s.angles = move(0);
        s.spoil = (points) => {
          for (const i of [13, 14, 15, 16]) { points[i].x += 0.0018 * jiggle(); points[i].y += 0.0032 * jiggle(); }          // (about 2 dots of a 1280 x 720 picture)
          if (glitches && !bad && random() < 0.08) { bad = glitches; badJoint = 13 + Math.floor(random() * 4); badX = (random() - 0.5) * 0.3; badY = (random() - 0.5) * 0.5;
            // (half the mistakes land anywhere nearby; the other half keep a believable arm length and only point the wrong way)
            if (random() < 0.5) { const way = random() * 2 * Math.PI, far = 0.02 + random() * 0.05; badX = far * Math.cos(way); badY = far * 16 / 9 * Math.sin(way); } }
          if (bad) { bad--; points[badJoint].x = points[badJoint - 2].x + badX; points[badJoint].y = points[badJoint - 2].y + badY; }
        };
        room.step(2);
        const start = room.now, stone = { at: null };
        let changes = 0, last = null; const first = {};
        for (let i = 0; i < 24 * 30; i++) {
          room.step(1 / 30);
          const player = fruitField.world.players.get(s.id);
          if (!player) continue;
          const by = Object.fromEntries(player.character.arms.map((a) => [a.userData.side, a.userData]));
          seen.push({ t: room.now - began, arms: [by[-1].upperAngle, by[-1].foreAngle, by[1].upperAngle, by[1].foreAngle] });
          if (stone.at === null && player.rock >= 1) stone.at = room.now - start;
          if (player.gesture !== last) { changes++; last = player.gesture; if (last && !(last in first)) first[last] = room.now - began; }
        }
        // the lag that fits best, then how wrong the arms are once it's allowed for (the game is a mirror: the person's right-hand side is the screen's left)
        const wrongAt = (lag) => { let sum = 0, clearly = 0, n = 0;
          for (const f of seen) { const [r, l] = move(f.t - lag);
            [-r[0], -r[1], l[0], l[1]].forEach((a, k) => { const d = Math.abs(wrap(f.arms[k] - a)); sum += d; n++; if (d > Math.PI / 4) clearly++; }); }
          return { mean: sum / n * 180 / Math.PI, clearly: clearly / n }; };
        let best = { lag: 0, ...wrongAt(0) };
        for (let lag = 0.01; lag < 0.4; lag += 0.01) { const w = wrongAt(lag); if (w.mean < best.mean) best = { lag, ...w }; }
        s.leaving = true; s.think = room.wander(); s.angles = null; s.spoil = null; room.step(20);
        return { ...best, frames: seen.length, stone: stone.at, changes, first: first.bothUp ?? first.armsOut ?? null };
      };
      const table = [];
      for (const [name, move] of Object.entries(moves)) for (const glitches of [0, 1, 2]) table.push({ name, glitches, off: run(move, glitches, false), on: run(move, glitches, true) });
      return table;
    }, seed);
    const show = (r) => `${Math.round(r.lag * 1000)} ms late, ${r.mean.toFixed(1).padStart(5)} deg off, clearly wrong ${(r.clearly * 100).toFixed(1).padStart(5)}%, ${String(r.changes).padStart(2)} gesture changes${r.stone ? `, stone after ${r.stone.toFixed(0)} s` : ""}`;
    const totals = { 1: [0, 0], 2: [0, 0] };
    for (const r of results) {
      const kind = ["no mistakes", "one-answer mistakes", "two-answer mistakes"][r.glitches];
      console.log(`  ${r.name}, ${kind}`);
      console.log(`      without  ${show(r.off)}`);
      console.log(`      with     ${show(r.on)}`);
      if (r.off.frames < 600 || r.on.frames < 600) fail(`${r.name}: there was no fruit to measure`);
      if (r.glitches) { totals[r.glitches][0] += r.off.clearly; totals[r.glitches][1] += r.on.clearly; continue; }
      const later = (r.on.lag - r.off.lag) * 1000;
      if (r.name !== "standing still, arms down" && later > LIMITS.armExtraDelay) fail(`${r.name}: the filter makes it ${Math.round(later)} ms later`);
      if (r.off.first && r.on.first - r.off.first > LIMITS.gestureExtraDelay) fail(`${r.name}: the gesture starts ${(r.on.first - r.off.first).toFixed(2)} s later`);
      if (r.on.clearly > LIMITS.realWrong) fail(`${r.name}: with a tracker that makes no mistakes, an arm is clearly wrong ${(r.on.clearly * 100).toFixed(1)}% of the time`);
    }
    for (const n of [1, 2]) note(`mistakes lasting ${n} answer${n > 1 ? "s" : ""}: the filter removes ${Math.round((1 - totals[n][1] / totals[n][0]) * 100)}% of the time an arm is clearly wrong`);
    if (totals[1][1] > totals[1][0] * (1 - LIMITS.glitchesRemoved)) fail("the filter removes too few of the one-answer mistakes");
    if (pictures) {
      await page.evaluate(() => { [[-1.1, "up"], [0, "out"], [1.1, "one"]].forEach(([x, arms]) => room.add("person", { x, z: 3.2, top: 1.5, arms })); room.step(4); });
      await picture(page, "arms");
    }
    await finish(page);
  },

  async kinds() {
    console.log("\nKINDS: every fruit and vegetable, 3 m away. How much of its arms shows, how wide it is, what it costs, and does it turn to stone well?");
    const page = await openRoom();
    const kinds = await page.evaluate(() => { FRUIT_SETTINGS.stillSeconds = 9999; return FRUIT_SETTINGS.fruits; });   // (nobody turns to stone by standing still)
    const rows = await page.evaluate((kinds) => {
      const { world, tv } = fruitField, THREE = world.THREE, rows = [];
      for (const kind of kinds) {
        world.pickFruit = () => kind;
        const s = room.add("person", { x: 0, z: 3, top: 1.4, arms: "up" });
        const row = { kind };
        for (const arms of ["up", "out"]) {
          s.arms = arms; room.step(6);
          const { character } = world.players.get(s.id), ray = new THREE.Raycaster();
          character.group.updateMatrixWorld(true);
          ray.layers.enableAll();
          let seen = 0, n = 0;
          for (const arm of character.arms) for (const stick of [arm.userData.upper, arm.userData.fore]) for (let k = 0.05; k < 1; k += 0.1) {
            const spot = stick.localToWorld(new THREE.Vector3(0, -0.12 * k, 0)), eye = tv.near.position, away = spot.distanceTo(eye);
            ray.set(eye, spot.sub(eye).normalize()); ray.far = away - 0.01;
            n++; if (!ray.intersectObjects([character.body, character.topParts], true).length) seen++;
          }
          row[arms] = seen / n;
        }
        const { character } = world.players.get(s.id), g = character.body.geometry, box = new THREE.Box3().setFromBufferAttribute(g.attributes.position);
        row.wide = box.max.x - box.min.x;
        row.parts = 0; character.topParts.traverse((m) => { if (m.isMesh) row.parts++; });
        row.finite = [g.attributes.position, g.attributes.normal, g.attributes.color].every((a) => a.array.every(Number.isFinite));
        // the same stone, whatever it was before; and nothing of the fruit left on it
        const stone = new FruitCharacter(THREE, kind, 5, 99), apple = new FruitCharacter(THREE, "apple", 5, 99);
        const a = stone.body.geometry.morphAttributes, b = apple.body.geometry.morphAttributes;
        row.sameStone = a.position[0].array.every((v, i) => v === b.position[0].array[i]) && a.color[0].array.every((v, i) => v === b.color[0].array[i]);
        stone.update(0.03, { rock: 1 });
        row.leftOver = Math.max(stone.topParts.scale.x, ...stone.faceParts.map((f) => Math.abs(f.scale.x)));
        stone.dispose(); apple.dispose();
        room.shapes.length = 0; room.step(18);
        rows.push(row);
      }
      return rows;
    }, kinds);
    const apple = rows.find((r) => r.kind === "apple").wide, percent = (v) => (Math.round(v * 100) + "%").padStart(4);
    for (const r of rows) {
      console.log(`  ${r.kind.padEnd(11)} arms seen raised ${percent(r.up)}, held out ${percent(r.out)}; ${(r.wide / apple).toFixed(2)} times the apple's width; ${r.parts} shapes on top`);
      if (r.wide > apple * LIMITS.kindWidth) fail(`the ${r.kind} is too wide`);
      if (r.parts > LIMITS.kindParts) fail(`the ${r.kind} has too many shapes on top`);
      if (r.up < LIMITS.kindArms.up && !["apple", "pear", "banana", "grapes", "carrot"].includes(r.kind)) fail(`the ${r.kind}'s raised arms can't be seen`);
      if (r.out < LIMITS.kindArms.out) fail(`the ${r.kind}'s held-out arms can't be seen`);
      if (!r.finite) fail(`the ${r.kind} has points that aren't numbers`);
      if (!r.sameStone) fail(`the ${r.kind} turns into a different stone`);
      if (r.leftOver > 0.01) fail(`something of the ${r.kind} is left on its stone`);
    }
    if (pictures) {
      {
        await page.waitForFunction(() => fruitField.crows.ready, null, { polling: 100 });
        await page.evaluate(() => { fruitField.crows.ready = false; if (fruitField.landscape.weather) fruitField.landscape.weather.update = () => {}; for (const id of ["help", "message"]) document.getElementById(id).classList.remove("visible"); });
        // one picture of one fruit: a square of the screen around it, "across" dots wide on the screen, shown "size" dots wide
        const shoot = (kind, pose, z, across, size, stone = null) => page.evaluate(async ({ kind, pose, z, across, size, stone }) => {
          const { world, tv, renderer } = fruitField;
          world.pickFruit = () => kind;
          if (!room.shapes.length) { room.add("person", { x: 0, z, top: 1.4, arms: pose }); room.step(5); }
          room.shapes[0].arms = pose; room.step(1.5);
          const player = world.players.get(room.shapes[0].id);
          const real = player.character.update;
          if (stone !== null) player.character.update = function (t, how) { real.call(this, t, { ...how, rock: stone }); };
          room.draw = true; room.step(0.034); room.draw = false;
          const all = renderer.domElement, middle = player.character.group.position.clone().setY(player.height * 0.55).project(tv.near);
          const c = Object.assign(document.createElement("canvas"), { width: size, height: size }), w = across * all.width / innerWidth;
          c.getContext("2d").drawImage(all, (middle.x + 1) / 2 * all.width - w / 2, (1 - middle.y) / 2 * all.height - w / 2, w, w, 0, 0, size, size);
          const url = c.toDataURL("image/png");
          player.character.update = real;
          return url;
        }, { kind, pose, z, across, size, stone });
        const clear = () => page.evaluate(() => { room.shapes.length = 0; room.step(18); });
        const grid = async (shots, across, size, name, labels) => {
          const data = await page.evaluate(async ({ shots, across, size, labels }) => {
            const c = Object.assign(document.createElement("canvas"), { width: size * across, height: size * Math.ceil(shots.length / across) }), ctx = c.getContext("2d");
            for (const [i, src] of shots.entries()) {
              const img = new Image(); img.src = src; await img.decode();
              const x = i % across * size, y = Math.floor(i / across) * size;
              ctx.drawImage(img, x, y); ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.strokeRect(x, y, size, size);
              if (labels[i]) { ctx.font = "bold 16px sans-serif"; ctx.fillStyle = "#000"; ctx.fillRect(x + 3, y + 3, ctx.measureText(labels[i]).width + 10, 22); ctx.fillStyle = "#fff"; ctx.fillText(labels[i], x + 8, y + 20); }
            }
            return c.toDataURL("image/png");
          }, { shots, across, size, labels });
          fs.mkdirSync(outDir, { recursive: true });
          fs.writeFileSync(path.join(outDir, name + ".png"), Buffer.from(data.split(",")[1], "base64"));
        };
        const close = [], labels = [];
        for (const kind of kinds) {
          for (const pose of ["down", "out", "up"]) { close.push(await shoot(kind, pose, 3.4, 230, 230)); labels.push(pose === "down" ? kind : ""); }
          for (const stone of [0.4, 0.7, 1]) { close.push(await shoot(kind, "down", 3.4, 230, 230, stone)); labels.push(""); }
          await clear();
        }
        await grid(close, 6, 230, "kinds-close", labels);
        // the small ones, in a mixed order (which is printed here, and not on the sheet)
        let state = 77 + seed;
        const random = () => { state = (state * 1664525 + 1013904223) % 4294967296; return state / 4294967296; };
        const order = kinds.map((k) => [random(), k]).sort((a, b) => a[0] - b[0]).map((e) => e[1]), small = [];
        for (const kind of order) { small.push(await shoot(kind, "down", 8.5, 84, 200)); await clear(); }
        await grid(small, 4, 200, "kinds-small", order.map((_, i) => String(i + 1)));
        note("the small sheet's order: " + order.join(", "));
      }
    }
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
