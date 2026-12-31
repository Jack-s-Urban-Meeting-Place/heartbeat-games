// fruit-main.js — runs "Wild Fruit" (wild-fruit.html, game 3 of the Heartbeat Games) on the big screen:
//   depth camera → people on the floor → fruit characters in a sunny meadow → draw it.
// The meadow is seen from exactly where the real camera is (like a mirror), so it lies on the real floor; the far
// hills, mountains and sky come from a second camera looking at the horizon (tv-view.js).
// Without the depth camera helper running, pretend people play instead (or add ?demo to the address).

// (three.js 0.170 is kept in this folder, vendor/three, so the game needs no internet)
const FRUIT_THREE_URL = new URL("vendor/three/three.module.js", document.baseURI).href;

(async function fruitMain() {
  const settings = window.FRUIT_SETTINGS;
  const messageBox = document.getElementById("message");
  const helpBox = document.getElementById("help");
  let messageTimer = null, helpTimer = null;
  const showMessage = (text, seconds) => {
    messageBox.textContent = text;
    messageBox.classList.add("visible");
    clearTimeout(messageTimer);
    messageTimer = setTimeout(() => messageBox.classList.remove("visible"), seconds * 1000);
  };
  const showHelp = (seconds) => {
    helpBox.classList.add("visible");
    clearTimeout(helpTimer);
    helpTimer = setTimeout(() => helpBox.classList.remove("visible"), seconds * 1000);
  };
  if (!settings.showFooter) document.getElementById("footer").style.display = "none";
  if (!settings.showLogo) document.getElementById("corner-logo").style.display = "none";

  let THREE;
  try { THREE = await import(FRUIT_THREE_URL); }
  catch (error) { showMessage("Couldn't load the 3D library (vendor/three/three.module.js).", 30); return; }

  // ---- people: the depth camera, or pretend people ----
  // (?demo=empty: an empty meadow, to see the garland show; the mouse can walk in)
  const demo = new URLSearchParams(location.search).get("demo"), wantsDemo = demo !== null;
  const depth = wantsDemo ? null : await DepthPeople.connect(settings.depthHelper, 1500, THREE, { ...settings, levelHorizon: true });
  const pretend = depth ? null : demo === "empty" ? { things: [], update: () => [] } : new PretendPlayers();
  // fruit arms copy people's arms: the colour camera and the skeleton tracker (only with the depth camera, which
  // says whose skeleton is whose). Started without waiting, so the meadow shows straight away.
  let skeletons = null;
  let skeletonNote = depth ? (settings.armsFromSkeletons ? "Skeleton tracking: starting…" : "Skeleton tracking is turned off (armsFromSkeletons)")
                           : "Skeleton tracking needs the depth camera helper";
  if (depth && settings.armsFromSkeletons) {
    SkeletonArms.start(settings, (text) => { skeletonNote = text; console.log(text); }).then((s) => { skeletons = s; });
  }
  showMessage(depth ? depth.status : wantsDemo ? "Demo: pretend people" : "Depth camera helper isn't running: showing pretend people", 6);

  // ---- the 3D view, where the real camera is ----
  const tilt = (settings.cameraTiltDegrees * Math.PI) / 180;
  const mapper = new FloorMapper(THREE, {
    fovDegrees: settings.cameraFovDegrees, cameraHeight: settings.cameraHeight, down: [0, Math.cos(tilt), Math.sin(tilt)]
  });
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, settings.maxPixelRatio));   // (until the quality level is set)
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;          // (the finish pass does the tone curve)
  document.getElementById("meadow").appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const tv = new TvView(THREE, mapper, settings);
  const finish = new FinishPass(THREE, renderer, settings);
  const landscape = new Landscape(THREE, scene, settings);
  const world = new FruitWorld(THREE, scene, settings);
  const crows = new Crows(THREE, scene, settings);
  world.crows = crows;                                 // (so fruit can watch the crows)
  const butterflies = new Butterflies(THREE, scene, settings);   // (round the lumps not yet a fruit or a rock)
  const garlands = new Garlands(THREE, scene, settings);         // (between two people moving in time)
  const bridges = new LadybirdBridges(THREE, scene, settings);   // (between two neighbours reaching for each other)
  const show = new GarlandShow(THREE, scene, settings, landscape.weather);         // (a pretend pair showing how, while the meadow is empty)
  // with pretend people (no depth camera), the mouse is a person too, and W, A, D move its arms
  const mouse = pretend && settings.mousePerson !== false ? new MousePerson(THREE, renderer.domElement, () => tv.near) : null;
  if (mouse) { document.getElementById("help-mouse").hidden = false; document.getElementById("help-setup").hidden = true; }
  const pictureAspect = 9 / 16;

  let renderWidth = 1920;                              // (at most this many pixels across: set by the quality level)
  function resize() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, renderWidth / window.innerWidth));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    finish.setSize(window.innerWidth, window.innerHeight);
    placeView();
  }

  // the near camera goes where the real one is; the far one looks at the horizon (tv-view.js)
  const placeView = () => tv.place(window.innerWidth / window.innerHeight, pictureAspect);
  window.addEventListener("resize", resize);
  resize();

  // ---- smoothness: quality levels, tested when the game opens (quality.js) ----
  function applyQuality(level) {
    renderWidth = level.renderWidth;
    finish.setSmoothing(level.smoothEdges);
    resize();
    landscape.grass.geometry.instanceCount = Math.round(settings.grassBlades * level.grass);
    if (landscape.flowers) landscape.flowers.count = Math.round((settings.flowerCount ?? 700) * level.flowers);
    const rain = landscape.weather && landscape.weather.rainMesh;
    if (rain) rain.geometry.instanceCount = Math.round((settings.rainDrops ?? 5000) * level.rain);
    const sun = landscape.sun;
    if (sun.shadow.mapSize.x !== level.shadows) {
      sun.shadow.mapSize.set(level.shadows, level.shadows);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
  }
  // get every shader ready now (a shader made mid-game is a hitch), with the storm's pieces showing too
  try {
    const rainMesh = landscape.weather && landscape.weather.rainMesh, wasShown = rainMesh && rainMesh.visible;
    if (rainMesh) rainMesh.visible = true;
    renderer.compile(scene, tv.near);
    renderer.compile(scene, tv.far);
    if (rainMesh) rainMesh.visible = wasShown;
  } catch (error) { console.warn("Getting the shaders ready:", error); }
  let qualityNote = "";
  // After a graphics crash (the page reloaded itself, ../js/health-report.js), start one quality level lighter than
  // the level that crashed, for the next GRAPHICS_CRASH_MEMORY minutes.
  const crashes = window.HealthReport ? HealthReport.recentGraphicsCrashes() : [];
  const ours = crashes.filter((c) => Number.isInteger(c.quality));       // (crashes in the other games have no level)
  const crashedAt = ours.length ? ours[ours.length - 1].quality : undefined;
  if (Number.isInteger(crashedAt) && settings.lighterAfterCrash !== false) {
    settings.startQuality = Math.max(settings.startQuality || 0, Math.min(crashedAt + 1, settings.qualityLevels.length - 1));
  }
  const quality = new QualityGovernor(settings, applyQuality, (text) => { qualityNote = text; console.log("Wild Fruit:", text); });
  if (quality.testing) showMessage("Getting the meadow ready…", 30);

  // ---- every frame ----
  let lastTime = performance.now();
  let lastFloor = "";
  let lastConfirm = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const seconds = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    const wasTesting = quality.testing;
    if (!quality.frame(now) && wasTesting) messageBox.classList.remove("visible");   // (the start-up test is done)
    if (renderer.getSize(new THREE.Vector2()).x !== window.innerWidth) resize();

    let people = [], things = null;
    if (depth) {
      // line the meadow up with the floor the depth camera measured
      const floor = depth.floor(settings.mirror);
      const text = JSON.stringify(floor);
      if (floor && text !== lastFloor) {
        lastFloor = text;
        mapper.cameraHeight = floor.cameraHeight;
        mapper.setFov(floor.fovDegrees);
        mapper.setDown(floor.down);
        placeView();
      }
      people = depth.update(settings.mirror, seconds).map((p) => ({ id: p.id, x: p.x, z: p.z, height: p.height, width: p.width, deep: p.deep }));
      const info = depth.latest && depth.latest.info;
      if (info && info.things) {
        things = info.things.map((t) => ({ x: settings.mirror ? -t.floor[0] : t.floor[0], z: -t.floor[1], width: t.width, deep: t.deep, top: t.top }));
      }
    } else {
      people = pretend.update(seconds);
      things = pretend.things;
    }
    let armsById = skeletons ? skeletons.update(depth, now) : null;
    // the mouse person (pretend mode: playing on a laptop, or online; fruit/mouse-person.js): where the mouse is, and
    // its arms from the W, A and D keys once the pretend tracker has caught it
    const you = mouse ? mouse.update(seconds) : null;
    if (you) {
      people.push(you);
      if (you.hasSkeleton) { armsById = armsById || new Map(); armsById.set(you.id, mouse.armAngles()); mouse.friendCopies(people, armsById, seconds); }
    }
    // people with a skeleton are real people: the helper must never learn them as furniture (tables have no skeleton)
    if (armsById && depth && now - lastConfirm > 400) { lastConfirm = now; depth.confirm([...armsById.keys()]); }
    // (with skeleton tracking running, mark who has a skeleton: only they can become new fruit. Only while it's working:
    // if it stops, everyone may become fruit until it's back, rather than people turning into rocks like tables, as
    // happened once in the studio after a few hours)
    if (skeletons && settings.requireSkeleton && skeletons.healthy) for (const p of people) p.hasSkeleton = armsById.has(p.id);
    world.update(people, things, seconds, armsById);
    if (!quality.testing) show.update(world, seconds);
    garlands.update(world, armsById, seconds, show.rules.pairs);
    bridges.update(world, seconds, garlands, tv.near);
    crows.update(seconds, world);
    butterflies.update(world.lumps(), world.takePoofs(), seconds);
    landscape.update(seconds, [...world.pushers(), ...show.pushers(), ...crows.pushers()]);
    finish.renderTv(scene, tv);
    finish.drawOnTop(world.notes.scene, tv.near);       // (music notes, on top of everything)
    if (butterflies.puffs.length) finish.drawOnTop(butterflies.smokeScene, tv.near);   // (puffs of smoke, likewise)
    if (setupView) drawSetupView(armsById, people);
  }

  // Outlines on the meadow (for troubleshooting tables): orange = a shape with no skeleton, counting the seconds it
  // has stayed still (it becomes a rock at blobToRockSeconds); green = a rock, with its size.
  function drawFootprints(ctx) {
    const outline = (x, z, w, d, colour, label) => {
      const corners = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([a, b]) => {
        const p = new THREE.Vector3(x + a / 2, 0.02, z + b / 2).project(tv.near);
        return [((p.x + 1) / 2) * overlay.width, ((1 - p.y) / 2) * overlay.height, p.z];
      });
      if (corners.some((c) => c[2] > 1)) return;              // (behind the camera)
      ctx.strokeStyle = colour; ctx.lineWidth = 3;
      ctx.beginPath(); corners.forEach(([sx, sy], i) => (i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy))); ctx.closePath(); ctx.stroke();
      ctx.font = "bold 15px system-ui, sans-serif";
      const [lx, ly] = corners[0];
      ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillRect(lx, ly - 22, ctx.measureText(label).width + 10, 20);
      ctx.fillStyle = colour; ctx.fillText(label, lx + 5, ly - 7);
    };
    for (const shape of world.stillShapes) {
      if (shape.since < settings.blobToRockSeconds) {
        outline(shape.x, shape.z, shape.width, shape.deep, "#ffa53a", `no skeleton · still ${shape.since.toFixed(1)} s of ${settings.blobToRockSeconds}`);
      }
    }
    for (const rock of world.thingRocks) {
      outline(rock.x, rock.z, rock.width, rock.depth, "#5dff8a", `rock ${rock.width.toFixed(1)} × ${rock.depth.toFixed(1)} m`);
    }
  }

  // A list of every shape the depth camera sends, and what the game made of it.
  function drawShapeList(ctx, people, armsById) {
    const lines = ["Shapes from the depth camera (D to hide):"];
    for (const p of people) {
      const player = world.players.get(p.id);
      const shape = world.stillShapes.find((s) => s.id === p.id);
      let status = player ? `a ${player.kind}${armsById && armsById.has(p.id) ? " (skeleton)" : ""}${player.rock >= 1 ? ", turned to stone" : ""}`
        : shape ? (shape.since >= settings.blobToRockSeconds ? "a rock (no skeleton, stayed still)" : `no skeleton, still ${shape.since.toFixed(1)} s`)
        : "ignored";
      lines.push(`#${p.id}: ${(-p.z).toFixed(1)} m away, ${(p.height || 0).toFixed(2)} m tall, ${(p.width || 0).toFixed(1)} × ${(p.deep || 0).toFixed(1)} m → ${status}`);
    }
    lines.push(`Rocks: ${world.thingRocks.length} (from learned furniture and still shapes, joined when they touch)`);
    ctx.font = "13px system-ui, sans-serif";
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 16;
    const x = overlay.width - w - 16, y = 90;
    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.fillRect(x, y, w, lines.length * 18 + 10);
    ctx.fillStyle = "#fff";
    lines.forEach((line, i) => ctx.fillText(line, x + 8, y + 20 + i * 18));
  }

  // ---- setup view (key D): the camera picture with skeletons, the depth camera's people, and how it's going ----
  // (the only place the camera picture is ever shown, for staff setting up)
  const overlay = document.getElementById("overlay");
  const overlayCtx = overlay.getContext("2d");
  let setupView = false;
  function drawSetupView(armsById, people) {
    if (overlay.width !== window.innerWidth) { overlay.width = window.innerWidth; overlay.height = window.innerHeight; }
    const ctx = overlayCtx;
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    drawFootprints(ctx);
    drawShapeList(ctx, people, armsById);
    const w = Math.round(overlay.width * 0.34), h = Math.round((w * 9) / 16), x = 16, y = overlay.height - h - 60;
    ctx.fillStyle = "#101418";
    ctx.fillRect(x, y, w, h);
    const video = skeletons && skeletons.video;
    ctx.save();
    if (settings.mirror) { ctx.translate(x * 2 + w, 0); ctx.scale(-1, 1); }
    if (video && video.videoWidth) { ctx.globalAlpha = 0.75; ctx.drawImage(video, x, y, w, h); ctx.globalAlpha = 1; }
    ctx.restore();
    if (depth) { ctx.globalAlpha = 0.45; depth.paintMap(ctx, x, y, w, h, settings.mirror); ctx.globalAlpha = 1; }
    if (skeletons) {
      ctx.save();
      ctx.translate(x, y);
      skeletons.bodies.forEach((points, i) => {
        const matched = skeletons.labels && skeletons.labels[i];
        PoseDrawing.skeleton(ctx, points, w, h, settings.mirror, matched ? "#3cff7a" : "#bbbbbb");
      });
      ctx.restore();
    }
    const lines = [
      skeletons ? skeletons.status : skeletonNote,
      depth ? depth.status : "No depth camera helper",
      `Fruit: ${world.players.size} · rocks for tables: ${world.thingRocks.length} · arms copied for: ${armsById ? armsById.size : 0}`,
      qualityNote || `Quality: ${quality.name}`,
      "Green skeleton = matched to a fruit · grey = no depth person under it (outside the play zone, or learned as furniture)"
    ];
    ctx.font = "14px system-ui, sans-serif";
    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.fillRect(x, y - lines.length * 20 - 10, Math.max(w, 640), lines.length * 20 + 8);
    ctx.fillStyle = "#fff";
    lines.forEach((line, i) => ctx.fillText(line, x + 8, y - (lines.length - i) * 20 + 4));
  }
  requestAnimationFrame(frame);

  // For checking things from the browser's console.
  // Left on all session: a health line a minute (health-log.txt) and a quiet reload after refreshAfterHours, the next
  // time the meadow is empty for a minute (../js/health-report.js).
  if (window.HealthReport) HealthReport.start({
    source: "wild fruit",
    idle: () => world.players.size === 0,
    refreshAfterHours: settings.refreshAfterHours ?? 2,
    extra: () => {
      const r = renderer.info, sk = skeletons;
      return `quality ${quality.name}, fruit ${world.players.size}, rocks ${world.thingRocks.length}, crows ${crows.crows.length}, ` +
        `drawn pieces ${r.memory.geometries}, pictures ${r.memory.textures}` +
        (sk ? `, ${sk.report}` : depth ? ", skeleton tracking not running" : "") +
        (depth && depth.latest ? `, depth ok` : depth ? ", depth waiting" : ", pretend people");
    }
  });
  // A graphics crash (white screen, little sad face): log it with what was happening, then reload (../js/health-report.js).
  if (window.HealthReport) HealthReport.watchGraphics(renderer.domElement, {
    source: "wild fruit",
    describe: () => `quality ${quality.name}, fruit ${world.players.size}, rocks ${world.thingRocks.length}, crows ${crows.crows.length}`,
    remember: () => ({ quality: quality.level })
  });
  window.fruitField = { world, crows, butterflies, garlands, bridges, show, mouse, landscape, mapper, tv, quality, renderer, scene, pretend, get depth() { return depth; }, get skeletons() { return skeletons; } };

  // ---- keys ----
  showHelp(settings.helpSeconds || 10);
  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (key === "f") { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); }
    else if (key === "h") showHelp(15);
    else if (key === "r" && landscape.weather) landscape.weather.startStorm();   // (a storm now, for showing people)
    else if (key === "d") { setupView = !setupView; if (!setupView) overlayCtx.clearRect(0, 0, overlay.width, overlay.height); }
    else return;
    event.preventDefault();
  });
})();
