// test-who-is-who.mjs: who ends up with whose fruit, when two people pass each other?
//
//   python tools/test-who-is-who.py --save FILE      the depth helper's half: painted bodies, its real code
//   node tools/test-who-is-who.mjs FILE              the game's half: what the helper sent, through the game's real rules
//   node tools/test-who-is-who.mjs OLD NEW           two of them beside each other
//   --list    every pair that went wrong.    --rules DIR   the game's rules from another copy of wild-fruit/ (to compare versions)
//
// It fails when more than a tenth of those who walk past or circle each other end up with the other's fruit, or more than a tenth of
// those who stop hidden behind somebody come out as a new one.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2), root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const at = args.indexOf("--rules"), rules = at >= 0 ? args.splice(at, 2)[1] : path.join(root, "wild-fruit");
const list = args.includes("--list"), files = args.filter((a) => !a.startsWith("--"));
if (!files.length) { console.log("Give me a file made by tools/test-who-is-who.py --save"); process.exit(2); }

// The game's real rules for people, with nothing to draw: the fruit are only names here.
const box = vm.createContext({ window: {}, console, performance: { now: () => 0 } });
const read = (file) => vm.runInContext(fs.readFileSync(path.join(rules, file), "utf8"), box);
vm.runInContext(`
  const group = () => { const g = { position: { set() {}, copy() {} }, scale: { setScalar() {}, copy() {} } }; return g; };
  class FruitCharacter { constructor() { this.group = group(); } update() {} dispose() {} }
  class MusicNotes { update() {} sing() {} }
  const makeRandom = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };`, box);
read("fruit/fruit-settings.js"); read("city3d/depth-people.js"); read("fruit/fruit-world.js");
vm.runInContext(`
  window.play = (run) => {
    const settings = { ...window.FRUIT_SETTINGS, lookAround: false, thingRocks: false };
    const depth = new DepthPeople({ readyState: 0 }, { Color: class {} }, settings), world = new FruitWorld({}, { add() {}, remove() {} }, settings);
    let first = null, owners = [];
    run.frames.forEach((people, i) => {
      depth.latest = { info: { people: people.map((p) => ({ id: p.id, floor: [p.x, -p.z], top: p.height, width: p.width, deep: p.deep })) } };
      world.update(depth.update(true, 1 / 30), null, 1 / 30);
      const mine = run.truth[i].map((id) => (id === null ? null : world.players.get(id) || null));
      if (i === 12) first = mine;
      if (i === run.frames.length - 3) owners = mine;
    });
    if (!first[0] || !first[1] || !owners[0] || !owners[1]) return "not found";
    if (owners[0] === first[0] && owners[1] === first[1]) return "kept";
    return owners[0] === first[1] || owners[1] === first[0] ? "swapped" : "a new fruit";
  };`, box);

let failed = false;
const results = files.map((file) => JSON.parse(fs.readFileSync(file, "utf8")).map((run) => ({ ...run, game: box.window.play(run) })));
const kinds = [...new Set(results[0].map((r) => r.kind))];
results.forEach((runs, i) => {
  console.log(`\n${path.basename(files[i])}: whose fruit does everybody have afterwards?`);
  for (const kind of kinds) {
    const these = runs.filter((r) => r.kind === kind), count = {};
    for (const r of these) count[r.game] = (count[r.game] || 0) + 1;
    console.log(`  ${kind.padEnd(26)} ${Object.entries(count).sort().map(([k, n]) => `${n} ${k}`).join(", ")}  (of ${these.length})`);
    if (i === files.length - 1 && /^walk|^change|^circle/.test(kind) && (count.swapped || 0) > these.length / 10) { failed = true; console.log("    FAIL  more than a tenth swapped"); }
    if (i === files.length - 1 && /^stop/.test(kind) && ((count.swapped || 0) + (count["a new fruit"] || 0)) > these.length / 10) { failed = true; console.log("    FAIL  more than a tenth have another fruit"); }
  }
  const wrong = runs.filter((r) => r.game !== "kept");
  console.log(`  wrong: ${wrong.length} of ${runs.length}. In ${wrong.filter((r) => r.headSeen > 0.5).length} of those, more than half of the hidden one's head could be seen all the time.`);
  if (list) for (const r of wrong) console.log("   ", r.game.padEnd(12), r.kind, `${r.z} m, gap ${r.gap}, ${r.speed} m/s, tall ${r.tall}, off ${r.off}, head ${r.headSeen.toFixed(2)}, helper: ${r.helper}, ${r.lostFrames} pictures with fewer than two`);
});
process.exit(failed ? 1 : 0);
