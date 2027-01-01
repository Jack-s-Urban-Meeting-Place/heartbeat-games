// game-lab.js — runs Wild Fruit's Game Lab (wild-fruit-lab.html): the same meadow, fruit and rocks as the game, plus ways to
// explore them: look through the TV's camera, fly around, line up the fruit, and move pretend people with the mouse.
// (A module, so it can use three.js's ready-made "orbit controls" for flying around.)

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const settings = window.FRUIT_SETTINGS;
const holder = document.getElementById("lab-view");

// ---- the 3D world, exactly as in the game ----
const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, settings.maxPixelRatio));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
holder.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const finish = new FinishPass(THREE, renderer, settings);
settings.wholeLand = true;                             // (the free camera can look everywhere)
const landscape = new Landscape(THREE, scene, settings);
const world = new FruitWorld(THREE, scene, settings);
const crows = new Crows(THREE, scene, settings);
world.crows = crows;                                   // (so fruit can watch the crows)
const butterflies = new Butterflies(THREE, scene, settings);   // (round the lumps: the pretend people at first)
const garlands = new Garlands(THREE, scene, settings);         // (between people moving in time)
const bridges = new LadybirdBridges(THREE, scene, settings);   // (between neighbours reaching for each other)

// the TV's camera (where the real one is), and a free camera for flying around
const tilt = (settings.cameraTiltDegrees * Math.PI) / 180;
const mapper = new FloorMapper(THREE, { fovDegrees: settings.cameraFovDegrees, cameraHeight: settings.cameraHeight, down: [0, Math.cos(tilt), Math.sin(tilt)] });
const tv = new TvView(THREE, mapper, settings);       // the TV's two cameras (near meadow + far scenery)
const flyCamera = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 3000);
flyCamera.position.set(4, 3.5, 2.5);
const controls = new OrbitControls(flyCamera, renderer.domElement);
controls.target.set(0, 0.6, -4);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.495;           // (don't go under the ground)
flyCamera.layers.enableAll();
let camera = null;                                   // null = the TV view; otherwise the free camera

function resize() {
  const width = holder.clientWidth, height = holder.clientHeight;
  renderer.setSize(width, height, false);
  finish.setSize(width, height);
  flyCamera.aspect = width / height;
  flyCamera.updateProjectionMatrix();
  tv.place(width / height, 9 / 16);
}
new ResizeObserver(resize).observe(holder);
resize();

// ---- the fruit line-up: every fruit side by side, plus a rock, for a close look ----
const lineup = new THREE.Group();
const lineupFruit = settings.fruits.map((kind, i) => {
  const character = new FruitCharacter(THREE, kind, 900 + i * 11);
  const inRow = Math.ceil(settings.fruits.length / 2), back = i >= inRow ? 1 : 0;     // (two rows, the back one in the gaps)
  character.group.position.set((i % inRow - (inRow - 1) / 2 + back * 0.5) * 1.1, 0, -4 - back * 1.8);
  character.group.scale.setScalar(1.25);
  lineup.add(character.group);
  return character;
});
const sampleRock = new THREE.Mesh(makeRockGeometry(THREE, 4242), world.rockMaterial());
sampleRock.position.set(0, 0, -7.6);
sampleRock.scale.set(1.4, 0.75, 1.1);
sampleRock.castShadow = true;
lineup.add(sampleRock);
lineup.visible = false;
scene.add(lineup);

// ---- views ----
const modeHelp = {
  tv: "What the big screen shows: the meadow from the camera above the TV.",
  fly: "Drag to look around, right-drag to slide, scroll to zoom. (Grass blades only grow where the TV camera looks, to save work.)",
  lineup: "All the fruit side by side. Try the fruit → rock slider. Drag to look around."
};
let mode = "tv";
function setMode(next) {
  mode = next;
  document.querySelectorAll("[data-mode]").forEach((b) => b.classList.toggle("on", b.dataset.mode === mode));
  document.getElementById("mode-help").textContent = modeHelp[mode];
  document.getElementById("lineup-controls").hidden = mode !== "lineup";
  lineup.visible = mode === "lineup";
  camera = mode === "tv" ? null : flyCamera;
  if (mode === "lineup") { flyCamera.position.set(0, 2.4, 0.4); controls.target.set(0, 0.6, -4.6); }
  if (mode === "fly") { flyCamera.position.set(4, 3.5, 2.5); controls.target.set(0, 0.6, -4); }
}
document.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
setMode("tv");

// ---- people: clicked about, wandering, or from the depth camera ----
let peopleMode = "click";
const labPeople = [];                                // people moved by clicking: { id, x, z, height, goalX, goalZ }
let nextId = 1, selected = null;
const wanderers = new PretendPlayers();
let depth = null;
const heightInput = document.getElementById("person-height");

function addPerson(x = (Math.random() * 2 - 1) * 2, z = -3 - Math.random() * 4) {
  const person = { id: nextId++, x, z, height: Number(heightInput.value), goalX: x, goalZ: z };
  labPeople.push(person);
  selected = person;
  return person;
}
document.getElementById("add-person").addEventListener("click", () => addPerson());
document.getElementById("clear-people").addEventListener("click", () => { labPeople.length = 0; selected = null; });
document.getElementById("call-crow").addEventListener("click", () => crows.callOne(world));
document.getElementById("start-storm").addEventListener("click", () => landscape.weather && landscape.weather.startStorm());
heightInput.addEventListener("input", () => {
  document.querySelector('[data-for="person-height"]').textContent = heightInput.value;
});

document.querySelectorAll('input[name="people"]').forEach((radio) => radio.addEventListener("change", async () => {
  peopleMode = radio.value;
  if (peopleMode === "depth" && !depth) {
    depth = await DepthPeople.connect(settings.depthHelper, 1500, THREE, { ...settings, levelHorizon: true });
    if (!depth) { alert("The depth camera helper isn't running (depth-bridge/start-depth-helper.bat)."); }
  }
}));

// clicking the meadow: pick a person near the click, or send the picked person walking there
const pointer = new THREE.Vector2(), ray = new THREE.Raycaster(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let downAt = null;
renderer.domElement.addEventListener("pointerdown", (e) => { downAt = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener("pointerup", (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;   // (a drag, not a click)
  if (peopleMode !== "click") return;
  const box = renderer.domElement.getBoundingClientRect();
  pointer.set(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1);
  ray.setFromCamera(pointer, camera || tv.near);
  const spot = new THREE.Vector3();
  if (!ray.ray.intersectPlane(floor, spot)) return;
  const near = labPeople.find((p) => Math.hypot(p.x - spot.x, p.z - spot.z) < 0.45);
  if (near) { selected = near; return; }
  if (!selected) { addPerson(spot.x, spot.z); return; }
  selected.goalX = spot.x;
  selected.goalZ = spot.z;
});

function peopleNow(seconds) {
  if (peopleMode === "wander") return wanderers.update(seconds);
  if (peopleMode === "depth") return depth ? depth.update(settings.mirror, seconds).map((p) => ({ id: p.id, x: p.x, z: p.z, height: p.height })) : [];
  for (const p of labPeople) {                     // walk towards where they were sent, at a stroll
    const dx = p.goalX - p.x, dz = p.goalZ - p.z, far = Math.hypot(dx, dz);
    if (far > 0.01) { const step = Math.min(far, 0.9 * seconds); p.x += (dx / far) * step; p.z += (dz / far) * step; }
  }
  return labPeople;
}

// ---- sliders ----
document.querySelectorAll("[data-setting]").forEach((input) => {
  const name = input.dataset.setting, out = document.querySelector(`[data-for="${name}"]`);
  input.value = settings[name];
  out.textContent = settings[name];
  input.addEventListener("input", () => { settings[name] = Number(input.value); out.textContent = input.value; });
});
const grassInput = document.getElementById("grass");
grassInput.addEventListener("input", () => {
  landscape.grass.geometry.instanceCount = Math.round(settings.grassBlades * Number(grassInput.value));
  document.querySelector('[data-for="grass"]').textContent = Math.round(grassInput.value * 100) + "%";
});
const sunInput = document.getElementById("sun");
const sunStart = landscape.sunDirection.clone();
sunInput.addEventListener("input", () => {
  const turn = (Number(sunInput.value) * Math.PI) / 180;
  landscape.sunDirection.copy(sunStart).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn);   // (shared with sky and grass)
  landscape.sun.position.copy(landscape.sunDirection).multiplyScalar(30).add(new THREE.Vector3(0, 0, -6));
  document.querySelector('[data-for="sun"]').textContent = sunInput.value + "°";
});

// fruit line-up: the fruit → rock slider, walking, and a played-out change
const rockInput = document.getElementById("rock"), walkInput = document.getElementById("walk");
let changeClock = -1;
rockInput.addEventListener("input", () => { document.querySelector('[data-for="rock"]').textContent = rockInput.value; changeClock = -1; });
document.getElementById("play-change").addEventListener("click", () => { changeClock = 0; walkInput.checked = false; });

// ---- every frame ----
const tableThings = [{ x: -2.2, z: -4.8, width: 1.3, top: 0.75 }, { x: 2.3, z: -7.2, width: 0.6, top: 0.9 }];
let lastTime = performance.now(), frames = 0, fpsClock = 0, fps = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const seconds = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  frames++; fpsClock += seconds;
  if (fpsClock > 1) { fps = frames / fpsClock; frames = 0; fpsClock = 0; showPeople(); }

  let things = document.getElementById("add-table").checked ? tableThings : [];
  if (peopleMode === "depth" && depth && depth.latest && depth.latest.info.things) {
    things = depth.latest.info.things.map((t) => ({ x: settings.mirror ? -t.floor[0] : t.floor[0], z: -t.floor[1], width: t.width, top: t.top }));
  }
  // pretend skeleton arms (for the line-up and the people in the meadow): the screen-left arm waves above the head, the right one reaches up and out
  const t = now / 1000;
  let waving = null;
  if (document.getElementById("wave").checked) waving = { "-1": { upper: -2.8, fore: -2.9 + 0.15 * Math.sin(t * 6) }, "1": { upper: 2.8, fore: 2.9 } };
  else if (document.getElementById("one-up").checked) waving = { "-1": { upper: -2.8, fore: -2.9 }, "1": { upper: 0.2, fore: 0.15 } };
  else if (document.getElementById("arms-out").checked) waving = { "-1": { upper: -1.55, fore: -1.6 }, "1": { upper: 1.55, fore: 1.6 } };
  else if (document.getElementById("in-time").checked) { const a = 1.7 + 0.9 * Math.sin(t * 4); waving = { "-1": { upper: -a, fore: -a }, "1": { upper: a, fore: a } }; }
  else if (document.getElementById("arms-down").checked) waving = { "-1": { upper: -0.15, fore: -0.1 }, "1": { upper: 0.15, fore: 0.1 } };
  if (document.getElementById("knee-up").checked) {
    // pretend skeleton legs: the screen-left knee lifts up towards the camera and back, the other leg stands straight
    const lift = 0.5 + 0.5 * Math.sin(t * 2.5);
    const thigh = [0, -Math.cos(lift * 1.4), Math.sin(lift * 1.4)];
    waving = { ...(waving || {}), legs: { "-1": { thigh, shin: [0, -1, 0] }, "1": { thigh: [0.08, -1, 0], shin: [0.04, -1, 0] } } };
  }
  const peopleHere = peopleNow(seconds);
  const armsNow = waving ? new Map(peopleHere.map((p) => [p.id, waving])) : null;
  world.update(peopleHere, things, seconds, armsNow);
  garlands.update(world, armsNow, seconds);
  bridges.update(world, seconds, garlands, tv.near);

  // the line-up's fruit
  if (changeClock >= 0) {                          // hold still → stone → move again → fruit
    changeClock += seconds;
    const r = Math.min(1, changeClock / settings.rockSeconds);
    const back = changeClock > settings.rockSeconds + 2 ? Math.max(0, 1 - (changeClock - settings.rockSeconds - 2) / settings.wakeSeconds) : r;
    rockInput.value = back;
    document.querySelector('[data-for="rock"]').textContent = back.toFixed(2);
    if (changeClock > settings.rockSeconds + 2 + settings.wakeSeconds) changeClock = -1;
  }
  for (const character of lineupFruit) {
    character.update(seconds, { speed: walkInput.checked ? 0.8 : 0, heading: 0, rock: Number(rockInput.value), arms: waving });
  }

  crows.update(seconds, world);
  butterflies.update(world.lumps(), world.takePoofs(), seconds);
  landscape.update(seconds, [...world.pushers(), ...crows.pushers()]);
  if (camera === flyCamera) controls.update();
  for (const character of lineupFruit) if (character.gesture === "bothUp") world.notes.sing(character, seconds);
  if (camera) finish.render(scene, camera); else finish.renderTv(scene, tv);
  finish.drawOnTop(world.notes.scene, camera || tv.near);
  if (butterflies.puffs.length) finish.drawOnTop(butterflies.smokeScene, camera || tv.near);
}
requestAnimationFrame(frame);

// ---- the people list and readout ----
function showPeople() {
  const list = document.getElementById("people-list");
  list.innerHTML = "";
  for (const player of world.players.values()) {
    const li = document.createElement("li");
    li.style.setProperty("--fruit", FRUIT_LOOKS[player.kind].colour);
    let state = player.speed > 0.15 ? "walking" : `still ${player.stillFor.toFixed(1)} s`;
    if (player.rock > 0.02) state = player.rock >= 1 ? "a rock" : `turning to stone ${Math.round(player.rock * 100)}%`;
    const picked = peopleMode === "click" && selected && selected.id === player.id ? " (picked)" : "";
    li.innerHTML = `<span>${player.kind}${picked}</span><span class="state">${state}</span>`;
    list.appendChild(li);
  }
  document.getElementById("readout").innerHTML =
    `<dt>Pictures a second</dt><dd>${fps.toFixed(0)}</dd>` +
    `<dt>Grass blades</dt><dd>${landscape.grass.geometry.instanceCount.toLocaleString()}</dd>` +
    `<dt>People</dt><dd>${world.players.size}</dd>` +
    `<dt>Rocks for tables</dt><dd>${world.thingRocks.length}</dd>` +
    `<dt>Weather</dt><dd>${landscape.weather ? landscape.weather.describe() : "off"}</dd>`;
}

// for checking from the browser's console
window.gameLab = { world, garlands, bridges, crows, landscape, scene, tv, flyCamera, controls, lineupFruit };
