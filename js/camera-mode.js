// ============================================================================
// camera-mode.js: playing with a camera instead of wrist sensors (camera mode)
// ----------------------------------------------------------------------------
// A camera (the Orbbec Astra 2's colour camera, or any webcam) watches the players. Google's free
// MediaPipe Pose tracker finds their skeletons (js/pose/pose-finder.js); each player joins by holding
// their arms out like wings for a moment, on the left for Player 1 or the right for Player 2
// (js/pose/player-tracker.js); and their arms are turned into pretend wrist-sensor readings
// (js/pose/pose-controls.js), the same kind js/keyboard.js makes. So the games, their calibration
// and their tuning work unchanged: holding wings out, tilting, and (in Climb Together) climbing.
// A free player spot sends readings like a sensor lying on a table, which the games leave out.
//
// With the Orbbec depth helper running (tools/depth-bridge/), it also uses depth to tell people apart, see who's in
// front, and ignore people outside the play zone: see js/depth-source.js. Without it, the colour camera alone.
//
// Turned on by ?camera in the page's address (camera.html adds it). ?camera=<part of a camera's
// name> picks a camera (and skips the depth helper); ?camera=pretend plays made-up players instead (for testing;
// ?camera=pretend-climb: made-up players for Climb Together).
// Only skeleton points are used: no picture of anyone is stored or sent anywhere. The tracker's
// files are kept in js/vendor/mediapipe/; they load from there when the page comes from a web address (the depth
// helper serves it at http://localhost:8791, so no internet is needed), else from the internet.
// All the settings are in js/pose/pose-settings.js.
// ============================================================================

HG.cameraMode = (function () {
  const S = window.POSE_SETTINGS;
  let video = null, finder = null, tracker = null, pretend = null, canvas = null, status = "", depth = null;
  let trackerTime = 0, frameTime = 16, players = [], lastTime = 0, lastVideoTime = -1, bodies = [], idleLeftover = 0, started = 0;

  let cameraWanted = null, lastPictureAt = 0, reopening = false, cameraReopens = 0;
  async function start(gamePlayers, wanted) {
    cameraWanted = wanted;
    players = gamePlayers;
    for (const p of players) { p.rate = S.sensorRate; p.setStep("ready"); p.setState("ready"); }
    tracker = new PlayerTracker(S);
    makePreview();
    started = performance.now();
    requestAnimationFrame(frame);
    if (wanted && wanted.startsWith("pretend")) {                // (?camera=pretend-climb: pretend climbers)
      pretend = new PretendPeople(wanted === "pretend-climb" ? "climb" : "fly"); status = "Pretend players (no camera)"; return;
    }
    // The depth helper, if it's running (unless a particular camera was asked for)
    if (!wanted || wanted === "1" || wanted === "depth") {          // (?camera=colour: skip the depth helper)
      status = "Looking for the depth helper…";
      depth = await HG.DepthSource.connect(S.depthUrl, S.depthWaitMs);
      if (!depth && wanted === "depth") {                         // (the launcher asks for the depth camera: wait for it)
        status = "Waiting for the depth camera… (staff: Ctrl + Alt + Shift + R)";
        while (!depth) depth = await HG.DepthSource.connect(S.depthUrl, S.depthWaitMs) || await new Promise((r) => setTimeout(() => r(null), 3000));
      }
      if (depth) {
        console.log("[heartbeat] camera mode is using the Orbbec depth helper");
        // (the helper reads the camera's calibration with the colour camera at its start: let it finish before Chrome
        // takes the colour camera)
        status = "Waiting for the depth camera…";
        await depth.ready(S.depthWaitMs * 10);
      }
    }
    try {
      status = "Starting the camera…";
      for (let tries = 1; !video; tries++) {                       // (the camera can be busy for a moment: try again)
        try { video = await openCamera(wanted); }
        catch (error) { if (tries >= 5 || error.name === "NotAllowedError") throw error; await new Promise((r) => setTimeout(r, 1500)); }
      }
      status = "Loading the body tracker…";
      finder = new PoseFinder();
      await finder.load(S.model, (text) => { status = text; }, S.maxPeople);
      status = "";
    } catch (error) {
      console.error("[heartbeat] camera mode:", error);
      status = error.name === "NotAllowedError" ? "The camera wasn’t allowed. Allow it, then reload the page."
        : "Couldn’t start the camera or tracker: " + error.message;
      showNotice(status, 15000);
    }
  }

  // The camera: one whose name matches ?camera=..., or the Orbbec Astra if plugged in, or the usual one.
  // (Cameras' names are only shown after the camera has been allowed once, so: open one, look, switch if needed.
  // Chrome's first choice can be the Astra's depth camera, which won't open as a picture: then it times out, and
  // we look at the names and open the right one directly.)
  async function openCamera(wanted) {
    const size = { width: { ideal: S.cameraWidth }, height: { ideal: S.cameraHeight } };
    let stream = null;
    const known = (await navigator.mediaDevices.enumerateDevices()).some((d) => d.kind === "videoinput" && d.label);
    if (!known) {                                  // (names known already, e.g. in the studio's kiosk: skip this step)
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: size }); }
      catch (e) { console.log("[heartbeat] the first camera didn't open (" + e.name + "); choosing one by name"); }
    }
    const cameras = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
    const named = wanted && !["1", "", "colour", "depth"].includes(wanted);
    const want = named ? (c) => c.label.toLowerCase().includes(wanted.toLowerCase())
      : (c) => S.preferCamera.test(c.label) && !S.avoidCamera.test(c.label);
    const choice = cameras.find(want) || (!stream && cameras.find((c) => !S.avoidCamera.test(c.label)));
    const current = stream && stream.getVideoTracks()[0].getSettings().deviceId;
    if (!choice && !stream) throw new Error("no camera would open");
    if (choice && choice.deviceId !== current) {
      if (stream) stream.getTracks().forEach((t) => t.stop());
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...size, deviceId: { exact: choice.deviceId } } });
    }
    console.log("[heartbeat] camera mode is using:", stream.getVideoTracks()[0].label, "· cameras:", cameras.map((c) => c.label).join(" | "));
    const v = document.createElement("video");
    v.srcObject = stream; v.muted = true; v.playsInline = true;
    await v.play();
    return v;
  }

  // The camera watchdog (since 2.36.4): the games are left on all session, and a camera picture can freeze (a USB hiccup,
  // the camera resetting), leaving nobody able to join. If the picture hasn't changed for 5 seconds, or the camera says it
  // has stopped, open it again.
  function watchCamera(now) {
    if (!lastPictureAt) lastPictureAt = now;
    const track = video.srcObject && video.srcObject.getVideoTracks()[0];
    const ended = !track || track.readyState === "ended";
    if (reopening || !(ended || now - lastPictureAt > 5000)) return;
    reopening = true; cameraReopens++;
    console.warn("[heartbeat] camera mode: opening the camera again (" + (ended ? "it stopped" : "its picture froze") + ")");
    if (video.srcObject) for (const t of video.srcObject.getTracks()) t.stop();
    openCamera(cameraWanted).then((v) => { video = v; }).catch((error) => console.warn("[heartbeat] the camera didn't open again:", error))
      .finally(() => { lastPictureAt = performance.now(); reopening = false; });
  }

  // Each frame: find skeletons (once per new camera picture), follow who's who, feed the pretend sensors.
  function frame(now) {
    const dt = Math.min(0.1, (now - (lastTime || now)) / 1000); lastTime = now;
    frameTime += (dt * 1000 - frameTime) * 0.1;                            // (the game's frame time, smoothed: for showDelay)
    let aspect = 16 / 9;
    if (pretend) bodies = pretend.poses((now - started) / 1000);
    else if (finder && video) watchCamera(now);
    if (!pretend && finder && video && video.currentTime !== lastVideoTime) {
      lastVideoTime = video.currentTime;
      lastPictureAt = now;
      const started = performance.now();
      bodies = finder.detect(video, now);
      if (depth) bodies = depth.assign(bodies);                            // (who's who, who's in front: depth-source.js)
      trackerTime += (performance.now() - started - trackerTime) * 0.1;   // (how long the tracker takes: for showDelay)
    }
    if (depth) {
      if (finder) status = depth.status;
      if (depth.closed && now - (depth.retried || 0) > 3000) {         // the helper stopped (or was restarted): find it again
        depth.retried = now;
        HG.DepthSource.connect(S.depthUrl, S.depthWaitMs).then((again) => { if (again) depth = again; });
      }
    }
    if (video && video.videoWidth) aspect = video.videoWidth / video.videoHeight;
    if (tracker) {
      const people = tracker.update(bodies, dt, aspect);
      // A free spot: readings like a sensor lying on a table, so the games see it but leave it out.
      idleLeftover += dt * S.sensorRate;
      const idleCount = Math.floor(idleLeftover); idleLeftover -= idleCount;
      players.forEach((p, slot) => {
        const person = tracker.player(slot);
        const samples = person ? person.samples : Array.from({ length: idleCount }, () => [0, 0, 1000].map((v) => v + (Math.random() - 0.5) * S.idleNoise));
        if (samples.length) p.addSamples(samples);
      });
      draw(people, aspect);
    }
    requestAnimationFrame(frame);
  }

  // ---- The little camera picture: who's playing, and who's joining ----
  function makePreview() {
    canvas = document.createElement("canvas");
    canvas.className = "camera-preview";
    canvas.style.width = S.previewWidth * 100 + "vw";
    document.body.appendChild(canvas);
  }
  function draw(people, aspect) {
    const w = Math.round(innerWidth * S.previewWidth * devicePixelRatio), h = Math.round(w / aspect);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const g = canvas.getContext("2d"), scale = w / 320;
    g.save();
    const picture = video && video.videoWidth ? video : null;
    if (S.showCameraPicture && picture) {
      if (S.mirror) { g.translate(w, 0); g.scale(-1, 1); }
      g.drawImage(picture, 0, 0, w, h);
      g.restore(); g.save();
      g.fillStyle = "rgba(20,16,26,.35)"; g.fillRect(0, 0, w, h);     // (dimmed, so the stick figures stand out)
    } else { g.fillStyle = "#2a2430"; g.fillRect(0, 0, w, h); }
    for (const person of people) {
      if (person.missing > 0) continue;
      const colour = person.slot !== null ? S.playerColors[person.slot] : S.bystanderColor;
      const head = stickFigure(g, person.points, w, h, colour, person.slot === null ? 0.5 : 1);
      let text = person.slot !== null ? "Player " + (person.slot + 1) : person.tooFar ? "" : "Arms out to join!";
      if (text) label(g, head.x, head.y, text, colour, person.slot === null ? person.joinTime / S.joinSeconds : null, scale);
    }
    if (S.showDelay || /[?&]delay\b/.test(location.search)) {             // (for checking delay: see showDelay in pose-settings.js)
      const text = (finder ? (depth ? "" : "colour only · ") + "tracker " + Math.round(trackerTime) + " ms · " : "")
        + (depth && depth.age != null ? "depth map " + Math.round(depth.age) + " ms old · " : "") + "frame " + Math.round(frameTime) + " ms";
      g.fillStyle = "rgba(0,0,0,.6)"; g.fillRect(0, 0, w, 24 * scale);
      g.fillStyle = "#fff"; g.font = `600 ${13 * scale}px system-ui, sans-serif`; g.textAlign = "left"; g.fillText(text, 8 * scale, 17 * scale);
    }
    if (status) {
      g.fillStyle = "rgba(0,0,0,.6)"; g.fillRect(0, h - 30 * scale, w, 30 * scale);
      g.fillStyle = "#fff"; g.font = `600 ${13 * scale}px system-ui, sans-serif`; g.textAlign = "center";
      g.fillText(status, w / 2, h - 10 * scale);
    }
    g.restore();
  }
  function stickFigure(g, points, w, h, colour, alpha) {
    const X = (p) => (S.mirror ? 1 - p.x : p.x) * w, Y = (p) => p.y * h;
    const shoulders = Math.hypot((points[BODY.leftShoulder].x - points[BODY.rightShoulder].x) * w, (points[BODY.leftShoulder].y - points[BODY.rightShoulder].y) * h);
    g.globalAlpha = alpha; g.lineCap = "round"; g.strokeStyle = g.fillStyle = colour; g.lineWidth = Math.max(2, shoulders * 0.14);
    for (const [a, b] of BONES) {
      if (points[a].v < 0.3 || points[b].v < 0.3) continue;
      g.beginPath(); g.moveTo(X(points[a]), Y(points[a])); g.lineTo(X(points[b]), Y(points[b])); g.stroke();
    }
    g.beginPath(); g.arc(X(points[BODY.nose]), Y(points[BODY.nose]), shoulders * 0.4, 0, Math.PI * 2); g.stroke();
    for (const i of [BODY.leftWrist, BODY.rightWrist]) { g.beginPath(); g.arc(X(points[i]), Y(points[i]), g.lineWidth * 1.2, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1;
    return { x: X(points[BODY.nose]), y: Y(points[BODY.nose]) - shoulders * 0.6 };
  }
  // A label over someone's head; while they're joining, a ring that fills up.
  function label(g, x, y, text, colour, progress, scale) {
    g.font = `700 ${13 * scale}px system-ui, sans-serif`;
    const ring = progress !== null, w = g.measureText(text).width + 16 * scale + (ring ? 20 * scale : 0), hgt = 22 * scale;
    y = Math.max(y, hgt + 4 * scale);                                  // (kept inside the picture when a head is near its top)
    g.fillStyle = "rgba(0,0,0,.7)"; g.beginPath(); g.roundRect(x - w / 2, y - hgt, w, hgt, hgt / 2); g.fill();
    g.fillStyle = colour; g.textAlign = "left"; g.fillText(text, x - w / 2 + 8 * scale + (ring ? 20 * scale : 0), y - 7 * scale);
    if (ring) {
      const cx = x - w / 2 + 16 * scale, cy = y - hgt / 2, r = 6 * scale;
      g.lineWidth = 2.5 * scale;
      g.strokeStyle = "rgba(255,255,255,.3)"; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = colour; g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.min(1, progress) * Math.PI * 2); g.stroke();
    }
  }

  return { start, get tracker() { return tracker; }, get depth() { return depth; }, get video() { return video; }, get pretend() { return pretend; },
    get trackerMs() { return trackerTime; }, get cameraReopens() { return cameraReopens; },
    get pictureAge() { return lastPictureAt ? (performance.now() - lastPictureAt) / 1000 : null; } };
})();
