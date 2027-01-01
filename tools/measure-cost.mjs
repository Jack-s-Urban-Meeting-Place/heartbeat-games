// ============================================================================
// measure-cost.mjs: what does a picture cost? Two versions of the games, playing the same moments, side by side
// ----------------------------------------------------------------------------
// It plays Wild Fruit and Living City in a hidden browser on a pretend clock, with the same pretend people in both versions,
// and measures each version in turns (a few frames of one, a few of the other), so a busy computer disturbs both alike.
//
//   node tools/measure-cost.mjs --against main          this folder beside the version called "main" (any git name will do)
//   node tools/measure-cost.mjs                         this folder beside itself: how far can the times be trusted?
//
// Options:
//   --only NAME    one scene: empty, wander, wave, rollin, storm, row, bloom (Wild Fruit; a list with commas works too); field, city (Living City)
//   --frames N     pictures measured in each version (default 20)
//   --tilt N       how far down the camera points (default 15, as the depth camera measured)
//   --size WxH     (default 640x360); --quality N: which of the qualityLevels (default 2)
//   --parts        also: what the newest version's picture is made of, the dearest things first
//   --pictures     save each scene from both versions, and say how many dots differ (default folder test-output/, or --out DIR)
//
// What it says for every scene:
//   draws, triangles   all of them in one picture: shadows, near, far, mask
//   sent               KB sent to the graphics chip for one picture, on average (moved shapes, repainted pictures)
//   sums               ms of the page's own work before drawing: people, arms, garlands, buildings
//   picture            ms for all of it, drawn in SOFTWARE. Only good for comparing: a graphics chip spends its time differently,
//                      and this picture is smaller than the TV's, which hides what every extra dot costs.
// Counts are exact. Times are middle values, and worth little under 5%.
// Nothing here says how many pictures a second the studio computer makes.
// ============================================================================
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { execSync, execFileSync } from "node:child_process";
import http from "node:http";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require("playwright"); }
catch { playwright = require(path.join(execSync("npm root -g").toString().trim(), "playwright")); }

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf("--" + name); return i >= 0 ? args[i + 1] : fallback; };
const against = opt("against", null), only = opt("only", null), frames = Number(opt("frames", "20")), pictures = args.includes("--pictures");
const [width, height] = opt("size", "640x360").split("x").map(Number), outDir = opt("out", "test-output");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// ---- the scenes: seconds to play before measuring, and where the people are (Wild Fruit) or the plan (Living City) ----
const SCENES = {
  empty: { game: "fruit", before: 10 }, wander: { game: "fruit", before: 20 }, wave: { game: "fruit", before: 20 },
  rollin: { game: "fruit", before: 6, storm: true }, storm: { game: "fruit", before: 25, storm: true },
  row: { game: "fruit", before: 9 }, bloom: { game: "fruit", before: 9, until: "bloom" },
  field: { game: "city", plan: "race", before: 20 }, city: { game: "city", plan: "share", before: 100 }
};

// ---- inside the page, before the game's scripts ----
function meter({ tilt, quality }) {
  const realNow = performance.now.bind(performance);
  let now = 1000, waiting = [], n = 7;
  performance.now = () => now;
  window.requestAnimationFrame = (callback) => { waiting.push(callback); return waiting.length; };
  Math.random = () => { n = (n * 1664525 + 1013904223) % 4294967296; return n / 4294967296; };
  let kept;
  Object.defineProperty(window, "FRUIT_SETTINGS", { get: () => kept, set(s) {
    kept = s; s.cameraTiltDegrees = tilt; s.autoQuality = false; s.startQuality = quality;
    s.fruits = s.fruits.slice(0, 5);                     // (the same five kinds in every version)
  } });
  // count what goes to the graphics chip
  const count = window.count = { draws: 0, triangles: 0, sent: 0 }, gl = WebGL2RenderingContext.prototype;
  const wrap = (name, note) => { const was = gl[name]; gl[name] = function (...a) { note(...a); return was.apply(this, a); }; };
  const drew = (mode, corners, copies = 1) => { if (!copies || !corners) return; count.draws++; if (mode === 4) count.triangles += corners / 3 * copies; };
  wrap("drawElements", (mode, c) => drew(mode, c)); wrap("drawArrays", (mode, first, c) => drew(mode, c));
  wrap("drawElementsInstanced", (mode, c, type, offset, copies) => drew(mode, c, copies)); wrap("drawArraysInstanced", (mode, first, c, copies) => drew(mode, c, copies));
  wrap("bufferData", (to, data) => { count.sent += data?.byteLength || 0; });
  wrap("bufferSubData", (to, at, data, from, long) => { count.sent += long ? long * (data.BYTES_PER_ELEMENT || 1) : data.byteLength; });
  const picture = (...a) => { const p = a[a.length - 1]; count.sent += p?.byteLength || (p?.width ? p.width * p.height * 4 : 0); };
  wrap("texImage2D", picture); wrap("texSubImage2D", picture);

  // Wild Fruit's people: [{ id, x, z, height }] and their arms
  const arms = (l, r) => ({ "-1": { upper: -l, fore: -l }, "1": { upper: r, fore: r } });
  const PEOPLE = {
    empty: () => [],
    wander: (t) => [0, 1, 2, 3].map((i) => ({ x: (i - 1.5) * 1.1 + 0.5 * Math.sin(t * 0.6 + i), z: -4 - (i % 2) + 0.5 * Math.sin(t * 0.5 + i * 2), l: 0.15, r: 0.15 })),
    get rollin() { return this.wander; }, get storm() { return this.wander; },
    wave: (t) => [0, 1, 2, 3].map((i) => ({ x: (i - 1.5) * 1.3, z: -4.5, l: 1.5 + 1.1 * Math.sin(t * 3), r: 1.5 + 1.1 * Math.sin(t * 3) })),
    row: (t) => [0, 1, 2, 3].map((i) => { const up = Math.floor(t / 5) % 2 ? i === 3 : i === 0, a = t < 2 ? 0.15 : up ? 2.1 : 1.3; return { x: (i - 1.5) * 1.3, z: -4.5, l: a, r: a }; })
  };
  PEOPLE.bloom = PEOPLE.row;
  window.meter = {
    t: 0,
    fruit(scene) {                                       // plug the people in, and a switch for drawing
      const { world, garlands } = fruitField, self = this;
      const list = () => PEOPLE[scene](self.t).map((p, i) => ({ id: 500 + i, height: 1.3 + 0.1 * i, hasSkeleton: true, ...p }));
      const armsOf = (people) => new Map(people.map((p) => [p.id, arms(p.l, p.r)]));
      const update = world.update, grow = garlands && garlands.update;
      world.update = function (people, things, seconds) { const now = list(); return update.call(this, now, things, seconds, armsOf(now)); };
      if (garlands) garlands.update = function (w, a, ...rest) { return grow.call(this, w, armsOf(list()), ...rest); };
      const { renderTv, drawOnTop } = FinishPass.prototype;
      FinishPass.prototype.renderTv = function (...a) { if (self.draw) renderTv.apply(this, a); };
      FinishPass.prototype.drawOnTop = function (...a) { if (self.draw) drawOnTop.apply(this, a); };
      this.step = (draw) => { self.draw = draw; self.t += 1 / 30; now += 1000 / 30; const all = waiting; waiting = []; for (const callback of all) callback(now); };
      this.gl = fruitField.renderer.getContext(); this.canvas = fruitField.renderer.domElement;
    },
    city() {
      this.step = (draw) => { this.t += 1 / 30; livingCity.skip(1 / 30, draw); };
      this.gl = livingCity.renderer.getContext(); this.canvas = livingCity.renderer.domElement;
    },
    until(what) { for (let i = 0; i < 1800; i++) { this.step(false); if (window.fruitField?.bridges?.rules.pairs.some((l) => l.bloom > 0)) break; } },
    measure(frames) {
      const dot = new Uint8Array(4), out = [];
      const done = () => this.gl.readPixels(0, 0, 1, 1, this.gl.RGBA, this.gl.UNSIGNED_BYTE, dot);   // (waits until it's really drawn)
      done();
      for (let i = 0; i < frames; i++) {
        Object.assign(count, { draws: 0, triangles: 0, sent: 0 });
        const a = realNow(); this.step(true); done();
        out.push({ picture: realNow() - a, ...count });
      }
      for (const one of out) { const a = realNow(); this.step(false); one.sums = realNow() - a; }
      return out;
    },
    // the same picture, sorted by what was drawn (its names come from the materials' colours and shapes, as few things have names)
    parts() {
      const scene = window.fruitField ? fruitField.scene : livingCity.scene, all = new Map(), from = [0, 0];
      scene.traverse((o) => {
        if (!o.isMesh && !o.isPoints && !o.isLine) return;
        let owner = o; while (owner.parent && owner.parent !== scene) owner = owner.parent;
        const g = o.geometry, label = `${o.name || owner.name || o.type} ${g.type.replace("Geometry", "")} ${(g.index || g.attributes.position).count / 3 | 0} triangles${g.instanceCount > 1 && g.instanceCount < 1e9 ? " x " + g.instanceCount : o.isInstancedMesh ? " x " + o.count : ""}`;
        const before = () => { from[0] = count.draws; from[1] = count.triangles; };
        const after = (pass) => () => { const k = label + "|" + pass, e = all.get(k) || { label, pass, draws: 0, triangles: 0 }; e.draws += count.draws - from[0]; e.triangles += count.triangles - from[1]; all.set(k, e); };
        const keep = [o.onBeforeRender, o.onAfterRender, o.onBeforeShadow, o.onAfterShadow];
        o.onBeforeRender = (...a) => { keep[0].apply(o, a); before(); }; o.onAfterRender = (...a) => { after("camera")(); keep[1].apply(o, a); };
        o.onBeforeShadow = (...a) => { keep[2].apply(o, a); before(); }; o.onAfterShadow = (...a) => { after("shadow")(); keep[3].apply(o, a); };
      });
      this.step(true);
      return [...all.values()].sort((a, b) => b.triangles - a.triangles);
    },
    shot() { this.step(true); return this.canvas.toDataURL("image/png"); }
  };
}

// ---- the two versions, each served from its own folder ----
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".jpg": "image/jpeg" };
async function serve(folder) {
  const server = http.createServer((request, response) => {
    const file = path.join(folder, decodeURIComponent(new URL(request.url, "http://x").pathname));
    if (!file.startsWith(folder + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { response.writeHead(request.method === "POST" ? 204 : 404); response.end(); return; }
    response.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(response);
  });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  return server;
}
let other = root, made = null;
if (against) {
  made = other = fs.mkdtempSync(path.join(os.tmpdir(), "measure-"));
  const tar = path.join(made, "old.tar");
  execFileSync("git", ["-C", root, "archive", "-o", tar, against]);
  execFileSync("tar", ["-xf", tar, "-C", made]);
}
const versions = [{ name: against || "itself", folder: other }, { name: "now", folder: root }];
for (const v of versions) v.server = await serve(v.folder);
const browser = await playwright.chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });

async function open(version, name) {
  const scene = SCENES[name];
  if (scene.game === "city" && !fs.existsSync(path.join(version.folder, "living-city/living-city.html"))) return null;
  const page = await browser.newPage({ viewport: { width, height } });
  page.setDefaultTimeout(180000);
  page.on("pageerror", (error) => { console.log(`  page error (${version.name}): ${error.message}`); process.exitCode = 1; });
  await page.addInitScript(meter, { tilt: Number(opt("tilt", "15")), quality: Number(opt("quality", "2")) });
  const where = scene.game === "city" ? `living-city/living-city.html?hold&demo=${scene.plan}` : "wild-fruit/wild-fruit.html?demo=empty";
  await page.goto(`http://127.0.0.1:${version.server.address().port}/${where}`);
  await page.waitForFunction((game) => (game === "city" ? window.livingCity?.ready : window.fruitField), scene.game, { polling: 100 });
  await page.evaluate(({ game, name, before, until, storm }) => {
    if (game === "city") { meter.city(); livingCity.skip(before, false); } else { meter.fruit(name); if (storm) { meter.step(false); fruitField.landscape.weather.startStorm(); } for (let i = 0; i < before * 30; i++) meter.step(false); if (until) meter.until(until); }
    meter.measure(3);                                    // (shaders are made the first time something is drawn)
  }, { ...scene, name });
  return page;
}
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const MEASURES = ["draws", "triangles", "sent", "sums", "picture"];
const show = { draws: (v) => v.toFixed(0), triangles: (v) => (v / 1000).toFixed(0) + "k", sent: (v) => (v / 1024).toFixed(0) + " KB", sums: (v) => v.toFixed(2) + " ms", picture: (v) => v.toFixed(0) + " ms" };
const change = (a, b) => (a < 1e-6 ? (b < 1e-6 ? "same" : "new") : Math.abs(b / a - 1) < 0.005 ? "same" : `${b > a ? "+" : ""}${((b / a - 1) * 100).toFixed(0)}%`);

console.log(["scene".padEnd(8), "version".padEnd(12), ...MEASURES.map((m) => m.padStart(10))].join(" "));
const names = Object.keys(SCENES).filter((name) => !only || only.split(",").includes(name)), opened = {};
// (opened side by side, a few at a time; measured one by one, so nothing else is going on)
const queue = names.flatMap((name) => versions.map((v, i) => async () => { (opened[name] ||= [])[i] = await open(v, name); }));
await Promise.all([0, 1, 2, 3].map(async () => { while (queue.length) await queue.shift()(); }));
for (const name of names) {
  const pages = opened[name];
  const got = pages.map(() => []);
  for (let left = frames; left > 0; left -= 5) for (const [i, page] of pages.entries()) if (page) got[i].push(...await page.evaluate((n) => meter.measure(n), Math.min(5, left)));
  const mids = got.map((list) => list.length ? Object.fromEntries(MEASURES.map((m) => [m, m === "sent" ? list.reduce((sum, f) => sum + f.sent, 0) / list.length : middle(list.map((f) => f[m]))])) : null);
  mids.forEach((m, i) => console.log([name.padEnd(8), versions[i].name.slice(0, 12).padEnd(12), ...(m ? MEASURES.map((k) => show[k](m[k]).padStart(10)) : ["(not in this version)"])].join(" ")));
  if (mids[0] && mids[1]) console.log(["".padEnd(8), "difference".padEnd(12), ...MEASURES.map((k) => change(mids[0][k], mids[1][k]).padStart(10))].join(" "));
  if (pictures) {
    fs.mkdirSync(outDir, { recursive: true });
    const shots = [];
    for (const page of pages) shots.push(page ? await page.evaluate(() => meter.shot()) : null);
    shots.forEach((s, i) => s && fs.writeFileSync(path.join(outDir, `cost-${name}-${i ? "now" : "before"}.png`), Buffer.from(s.split(",")[1], "base64")));
    if (shots[0] && shots[1]) {
      const d = await pages[1].evaluate(async (shots) => {
        const dots = [];
        for (const src of shots) { const img = new Image(); img.src = src; await img.decode(); const c = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height }), x = c.getContext("2d"); x.drawImage(img, 0, 0); dots.push(x.getImageData(0, 0, img.width, img.height).data); }
        let most = 0, seen = 0; const [a, b] = dots;
        for (let i = 0; i < a.length; i += 4) { const far = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); most = Math.max(most, far); if (far > 8) seen++; }
        return { most, share: seen / (a.length / 4) };
      }, shots);
      console.log(`         pictures: ${(d.share * 100).toFixed(3)}% of the dots differ by more than 8 steps of 255 (the most: ${d.most})`);
    }
  }
  if (args.includes("--parts")) for (const e of (await pages[1].evaluate(() => meter.parts())).slice(0, 25)) console.log(`         ${(e.triangles / 1000).toFixed(1).padStart(7)}k ${String(e.draws).padStart(4)} draws  ${e.pass}  ${e.label}`);
  for (const page of pages) if (page) await page.close();
}
await browser.close();
for (const v of versions) v.server.close();
if (made) fs.rmSync(made, { recursive: true, force: true });
