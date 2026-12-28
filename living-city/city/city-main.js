// city-main.js: runs Living City: people on the floor → the rules (city-rules.js) → draw it.
// The view is Wild Fruit's: a mirror, seen from where the real camera is (../wild-fruit/fruit/tv-view.js).
//
// In the address: ?demo=one, drive, settle, race, still, pair or four (pretend people, no depth camera); ?mouse (just the mouse);
// &hold (time only passes when livingCity.skip(seconds) is called: for tests and pictures).

(async function cityMain() {
  const query = new URLSearchParams(location.search), hold = query.has("hold");
  const settings = { ...window.FRUIT_SETTINGS, ...window.CITY_FIELD };
  const messageBox = document.getElementById("message"), helpBox = document.getElementById("help");
  const showFor = (box, seconds) => { box.classList.add("visible"); clearTimeout(box.timer); box.timer = setTimeout(() => box.classList.remove("visible"), seconds * 1000); };
  const showMessage = (text, seconds) => { messageBox.textContent = text; showFor(messageBox, seconds); };

  let THREE;
  try { THREE = await import(new URL("../wild-fruit/vendor/three/three.module.js", document.baseURI).href); }
  catch (error) { showMessage("Couldn't load the 3D library (open this page from the depth helper's address, not as a file).", 30); return; }

  // ---- people: the depth camera, or pretend people and the mouse ----
  const pretending = query.has("demo") || query.has("mouse");
  // (confirmWalkers: whoever has walked about is never learned as furniture, however long they stand still as a house)
  const depth = pretending ? null : await DepthPeople.connect(settings.depthHelper, 1500, THREE, { ...settings, levelHorizon: true, confirmWalkers: true });
  const pretend = depth || query.has("mouse") ? null : new PretendBuilders(query.get("demo") || "one");
  if (!hold) showMessage(depth ? depth.status : pretending ? "Pretend people" : "No depth camera helper: pretend people", 5);

  // ---- the 3D view ----
  const tilt = (settings.cameraTiltDegrees * Math.PI) / 180;
  const mapper = new FloorMapper(THREE, { fovDegrees: settings.cameraFovDegrees, cameraHeight: settings.cameraHeight, down: [0, Math.cos(tilt), Math.sin(tilt)] });
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;            // (the finish pass does the tone curve)
  document.getElementById("meadow").appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const tv = new TvView(THREE, mapper, settings);
  const finish = new FinishPass(THREE, renderer, settings);
  const landscape = new CityLandscape(THREE, scene, settings);
  const rules = new CityRules(window.CITY_RULES);
  const ground = new GroundMap(THREE, scene, landscape);
  const view = new CityView(THREE, scene, settings);
  const crows = new TruckCrows(THREE, scene, settings);
  const mouse = depth || hold ? null : new MousePerson(THREE, renderer.domElement, () => tv.near);

  let renderWidth = 1920;
  const placeView = () => tv.place(window.innerWidth / window.innerHeight, 9 / 16);
  function resize() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, renderWidth / window.innerWidth));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    finish.setSize(window.innerWidth, window.innerHeight);
    placeView();
  }
  window.addEventListener("resize", resize);
  function applyQuality(level) {
    renderWidth = level.renderWidth;
    finish.setSmoothing(level.smoothEdges);
    resize();
    landscape.grass.geometry.instanceCount = Math.round(settings.grassBlades * level.grass);
    const sun = landscape.sun;
    if (sun.shadow.mapSize.x !== level.shadows) {
      sun.shadow.mapSize.set(level.shadows, level.shadows);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
  }
  const quality = hold ? null : new QualityGovernor(settings, applyQuality, (text) => console.log("Living City:", text));
  if (hold) applyQuality(settings.qualityLevels[2]);

  // ---- time passes ----
  let lastFloor = "";
  function live(seconds, rulesOnly = false) {
    let people = [];
    if (depth) {
      const floor = depth.floor(settings.mirror), text = JSON.stringify(floor);
      if (floor && text !== lastFloor) {
        lastFloor = text;
        mapper.cameraHeight = floor.cameraHeight; mapper.setFov(floor.fovDegrees); mapper.setDown(floor.down);
        placeView();
      }
      people = depth.update(settings.mirror, seconds);
    } else if (pretend) people = pretend.update(seconds);
    const you = mouse && mouse.update(seconds);
    if (you) people.push(you);
    rules.update(people, seconds);
    if (rulesOnly) return;
    ground.update(rules, seconds);
    view.update(rules, seconds);
    crows.update(rules, seconds);
  }
  function draw(seconds) {
    const trucks = [...view.trucks.values()].filter((t) => t.size > 0.3).map((t) => ({ x: t.x, z: t.z, radius: 0.35 }));
    landscape.update(seconds, trucks);
    finish.renderTv(scene, tv);
  }
  let lastTime = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const seconds = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    quality.frame(now);
    live(seconds);
    draw(seconds);
  }

  if (window.HealthReport) {
    const describe = () => `spots ${rules.spots.length}, roads ${rules.roads.length}, people ${rules.people.size}`;
    if (!hold) HealthReport.start({ source: "living city", idle: () => rules.people.size === 0, refreshAfterHours: settings.refreshAfterHours, extra: describe });
    HealthReport.watchGraphics(renderer.domElement, { source: "living city", describe });
  }
  await crows.ready;
  window.livingCity = {
    rules, view, renderer, scene, depth, mapper, camera: tv.near, ready: true,
    skip(seconds, picture = true) {
      for (let left = seconds; left > 0.001; left -= 1 / 30) live(Math.min(left, 1 / 30), left > 3);      // (drawn things catch up in the last 3 s)
      if (!picture) return null;
      renderer.info.autoReset = false; renderer.info.reset();
      draw(1 / 30);
      const counts = { draws: renderer.info.render.calls, triangles: renderer.info.render.triangles };
      const most = Object.fromEntries(Object.entries(view.kinds).map(([name, k]) => [name, `${k.used}/${k.most}`]));
      return { spots: rules.spots.map((s) => +s.level.toFixed(2)), roads: rules.roads.map((r) => +r.worn.toFixed(2)), crows: crows.birds.length, ...counts, ...most };
    }
  };
  if (!hold) { showFor(helpBox, 10); requestAnimationFrame(frame); }

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (key === "f") { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); }
    else if (key === "h") showFor(helpBox, 15);
  });
})();
