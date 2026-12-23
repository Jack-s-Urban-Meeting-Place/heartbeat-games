// ============================================================================
// try-wild-fruit.mjs: play Wild Fruit in a hidden browser, without the depth camera
// ----------------------------------------------------------------------------
// Two ways to play:
//   (usual)   a PRETEND DEPTH HELPER inside the page: it answers ws://localhost:8792 with messages in the same format
//             as wild-fruit/depth-bridge/depth_bridge.py (people, a table, and a "who's where" map with a shape for
//             each person). So the game runs its depth camera code, which ?demo never does.
//   --demo    the game's own pretend people (wild-fruit.html?demo).
// It serves this folder itself, prints what the game made of the people, and saves pictures.
//
// Needs Playwright (see tools/try-game.mjs). Examples:
//   node tools/try-wild-fruit.mjs
//   node tools/try-wild-fruit.mjs --people 6 --seconds 40
//   node tools/try-wild-fruit.mjs --demo
//
// Options:
//   --people N     people the pretend helper sends, 1-10 (default 3). Every third one stops now and then.
//   --seconds N    seconds to run (default 25; real seconds, and drawing in software is slow)
//   --every N      a picture every N seconds (default 8)
//   --lab          the Wild Fruit Lab in its depth camera mode, instead of the game
//   --setup        open the setup view (D) first
//   --out DIR      where pictures go (default test-output/)
//   --size WxH     browser size (default 640x360; bigger is very slow without a graphics chip)
//
// NOT tested by this: the real camera and helper, skeletons and arms (there's no colour camera), real speed.
// It ends with an error if the page had errors, or if no fruit appeared.
// ============================================================================
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";
import http from "node:http";
import path from "node:path";
import fs from "node:fs";

// Playwright: installed in this folder, or for the whole computer
const require = createRequire(import.meta.url);
let playwright;
try { playwright = require("playwright"); }
catch { playwright = require(path.join(execSync("npm root -g").toString().trim(), "playwright")); }

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf("--" + name); return i >= 0 ? args[i + 1] : fallback; };
const flag = (name) => args.includes("--" + name);
const people = Math.max(1, Math.min(10, Number(opt("people", "3"))));
const seconds = Number(opt("seconds", "25"));
const every = Number(opt("every", "8"));
const outDir = opt("out", "test-output");
const [width, height] = opt("size", "640x360").split("x").map(Number);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// ---- the pretend depth helper (this function runs inside the page) ----
function pretendDepthHelper(count) {
  const RealWebSocket = window.WebSocket;
  const W = 320, H = 180;                          // the "who's where" map's size, as the real helper's
  const started = performance.now();
  function message() {
    const t = (performance.now() - started) / 1000;
    const labels = new Uint8Array(W * H), list = [];
    for (let i = 0; i < count; i++) {
      const clock = i % 3 === 2 ? Math.floor(t / 20) * 11 + Math.min(t % 20, 11) : t;     // (stops 9 s in every 20)
      const x = (i - (count - 1) / 2) * Math.min(1.1, 5 / count) + 0.4 * Math.sin(clock * 0.5 + i);
      const z = 3 + (i % 3) * 1.2 + 0.5 * Math.sin(clock * 0.35 + i * 2);
      list.push({ id: i + 1, label: i + 1, box: [0, 0, 1, 1], floor: [x, z], depth: z, top: 1.2 + (i % 4) * 0.2, area: 0.5, width: 0.5, deep: 0.35 });
    }
    for (const p of [...list].sort((a, b) => b.floor[1] - a.floor[1])) {                  // (nearest painted last)
      const size = W * 0.65 / p.floor[1], middle = W / 2 + p.floor[0] * size;
      const foot = H / 2 + 1.0 * size, head = foot - p.top * size;
      for (let y = Math.max(0, head | 0); y < Math.min(H, foot); y++)
        for (let x = Math.max(0, (middle - size / 4) | 0); x < Math.min(W, middle + size / 4); x++) labels[y * W + x] = p.label;
    }
    const tilt = 12 * Math.PI / 180;
    const text = new TextEncoder().encode(JSON.stringify({
      t: Date.now() / 1000, captured: Date.now() / 1000, width: 1280, height: 720, labelWidth: W, labelHeight: H, people: list,
      cameraHeight: 1.52, floorDown: [0, Math.cos(tilt), Math.sin(tilt)], fovDegrees: 75, fps: 30,
      things: [{ floor: [-1.9, 4.6], width: 1.4, deep: 0.7, top: 0.75 }] }));
    const data = new Uint8Array(4 + text.length + labels.length);
    new DataView(data.buffer).setUint32(0, text.length, true);
    data.set(text, 4);
    data.set(labels, 4 + text.length);
    return data.buffer;
  }
  window.pretendHelper = { sent: 0, message };
  window.WebSocket = function (url, ...rest) {
    if (!String(url).includes(":8792")) return new RealWebSocket(url, ...rest);
    const socket = { readyState: 0, close() { this.readyState = 3; if (this.onclose) this.onclose(); } };
    const send = () => { if (socket.readyState === 1) { window.pretendHelper.sent++; socket.onmessage({ data: message() }); } };
    socket.send = (note) => { if (JSON.parse(note).next) setTimeout(send, 33); };         // (only when asked, as the real one)
    setTimeout(() => { socket.readyState = 1; socket.onopen(); setTimeout(send, 0); }, 0);
    return socket;
  };
}

// ---- serve the folder (Chrome won't load the 3D library from file://) ----
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".png": "image/png", ".svg": "image/svg+xml", ".jpg": "image/jpeg" };
const server = http.createServer((request, response) => {
  const file = path.join(root, decodeURIComponent(new URL(request.url, "http://x").pathname));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    response.writeHead(request.method === "POST" ? 204 : 404); response.end(); return;    // (POST: the game's health lines)
  }
  response.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(response);
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));

// ---- play ----
fs.mkdirSync(outDir, { recursive: true });
const browser = await playwright.chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width, height } });
page.setDefaultTimeout(120000);
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
if (!flag("demo")) await page.addInitScript(pretendDepthHelper, people);
await page.goto(`http://127.0.0.1:${server.address().port}/wild-fruit/${flag("lab") ? "wild-fruit-lab.html" : "wild-fruit.html" + (flag("demo") ? "?demo" : "")}`);
await page.waitForFunction(() => window.fruitField || window.gameLab);
if (flag("lab")) await page.evaluate(() => document.querySelector('input[name="people"][value="depth"]').click());
if (flag("setup") && !flag("lab")) await page.keyboard.press(flag("demo") ? "Shift+D" : "d");
let mostFruit = 0;
const began = Date.now();
for (let at = Math.min(every, seconds), n = 1; ; at = Math.min(at + every, seconds), n++) {
  await page.waitForTimeout(Math.max(0, began + at * 1000 - Date.now()));
  const now = await page.evaluate(() => {
    const f = window.fruitField || window.gameLab;
    return { depth: f.depth ? f.depth.status : window.gameLab ? "the Lab" : "pretend people", messages: window.pretendHelper ? window.pretendHelper.sent : 0,
      fruit: f.world.players.size, rocks: f.world.thingRocks.length };
  });
  mostFruit = Math.max(mostFruit, now.fruit);
  const picture = path.join(outDir, `wild-fruit-${n}.png`);
  await page.screenshot({ path: picture });
  console.log(`${Math.round((Date.now() - began) / 1000)} s`, JSON.stringify(now), picture);
  if (at >= seconds) break;
}
console.log("Page errors:", errors.length ? errors : "none");
await browser.close();
server.close();
if (errors.length || !mostFruit) { console.log(mostFruit ? "FAILED: page errors" : "FAILED: no fruit appeared"); process.exit(1); }
console.log(`OK: up to ${mostFruit} fruit at once`);
