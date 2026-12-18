// pose-finder.js — finds people's skeletons in the camera picture using Google's
// free MediaPipe Pose tracker (kept in the Heartbeat Games folder, js/vendor/mediapipe: no internet needed).
//
// Each body comes back as 33 points ("landmarks"): nose, shoulders, elbows,
// wrists, hips, knees, ankles and more. x and y go from 0 to 1 across and down
// the picture (NOT mirrored); "v" is how sure the tracker is that point is visible.
// Only these points are used: no picture of anyone is kept.

// (the Heartbeat Games' own copy, one folder up: the same version, 0.10.14, with the lite and full models)
const POSE_MEDIAPIPE_URL = new URL("../js/vendor/mediapipe", document.baseURI).href;
// (this file's own address, read while it loads: the background worker, pose-worker.js, sits next to it)
const POSE_FOLDER_URL = new URL(".", (document.currentScript && document.currentScript.src) || new URL("pose/", document.baseURI)).href;
const POSE_MODEL_URLS = {
  lite: POSE_MEDIAPIPE_URL + "/models/pose_landmarker_lite.task",
  full: POSE_MEDIAPIPE_URL + "/models/pose_landmarker_full.task",
  heavy: POSE_MEDIAPIPE_URL + "/models/pose_landmarker_full.task"     // (no heavy model kept: the full one stands in)
};

// The landmark numbers we use (MediaPipe's numbering). "Left" means the PERSON's left.
const BODY = {
  nose: 0,
  leftShoulder: 11, rightShoulder: 12,
  leftElbow: 13, rightElbow: 14,
  leftWrist: 15, rightWrist: 16,
  leftHip: 23, rightHip: 24,
  leftKnee: 25, rightKnee: 26,
  leftAnkle: 27, rightAnkle: 28
};

// Lines to draw for a stick figure.
const BONES = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]
];

class PoseFinder {
  constructor() {
    this.landmarker = null;
    this.lastTime = 0;
  }

  // maxPeople: how many bodies to look for (defaults to the pose test page's setting).
  async load(modelName, onStatus = () => {}, maxPeople = window.POSE_SETTINGS.maxPeople) {
    onStatus("Loading the pose tracker…");
    const vision = await import(`${POSE_MEDIAPIPE_URL}/vision_bundle.mjs`);
    const files = await vision.FilesetResolver.forVisionTasks(`${POSE_MEDIAPIPE_URL}/wasm`);
    for (const delegate of ["GPU", "CPU"]) {   // graphics card first, plain processor if that fails
      try {
        this.landmarker = await vision.PoseLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetPath: POSE_MODEL_URLS[modelName] || POSE_MODEL_URLS.full, delegate },
          runningMode: "VIDEO",
          numPoses: maxPeople,
          minPoseDetectionConfidence: 0.5,
          minPosePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5
        });
        this.delegate = delegate;
        break;
      } catch (error) {
        console.warn(`Pose tracker could not use ${delegate}:`, error);
      }
    }
    if (!this.landmarker) throw new Error("The pose tracker could not start.");
    onStatus(`Pose tracker ready (${this.delegate === "GPU" ? "graphics card" : "processor"}, ${modelName} model).`);
  }

  // Returns a list of bodies; each body is a list of 33 points { x, y, z, v }.
  detect(video, timeMs) {
    if (!this.landmarker || !video.videoWidth) return [];
    // MediaPipe needs the time to always go up
    const time = Math.max(timeMs, this.lastTime + 1);
    this.lastTime = time;
    const result = this.landmarker.detectForVideo(video, time);
    return result.landmarks.map((points) =>
      points.map((p) => ({ x: p.x, y: p.y, z: p.z, v: p.visibility ?? 1 }))
    );
  }
}

// The same tracker, run in a background worker (pose/pose-worker.js), so finding skeletons never holds up drawing.
// detect() never waits: it hands the worker the newest camera picture (when the worker is free) and returns the most
// recent skeletons it has sent back (a camera picture or so behind: about 30-60 ms). Same answers as PoseFinder.
// A watchdog (since 2.36.4): the meadow is left on for hours, and in the studio the tracker once stopped answering after a
// few hours (fruit stopped appearing: people became rocks like tables). So if the worker crashes, or doesn't answer a
// picture within STALL_MS, it's shut down and a fresh one started, and the bodies are cleared (no stale skeletons).
class PoseFinderWorker {
  static STALL_MS = 4000;                             // no answer for this long → start a fresh tracker
  constructor() {
    this.bodies = [];
    this.busy = false;
    this.lastVideoTime = -1;
    this.trackerMs = 0;                               // how long the tracker takes per picture (smoothed)
    this.lastAnswer = performance.now();              // when the tracker last sent skeletons (for the watchdog and the log)
    this.restarts = 0;                                // how many times the watchdog started a fresh tracker
  }

  // modelName: "lite" / "full"; delegate: "CPU" (the processor: leaves the graphics card to the meadow) or "GPU".
  load(modelName, onStatus = () => {}, maxPeople = 4, delegate = "CPU") {
    this.options = { modelName, onStatus, maxPeople, delegate };
    onStatus("Loading the pose tracker (in the background)…");
    this.loading = true;
    const worker = this.worker = new Worker(new URL("pose-worker.js", POSE_FOLDER_URL), { type: "module" });
    return new Promise((resolve, reject) => {
      worker.onmessage = (event) => {
        const m = event.data;
        if (m.type === "ready") {
          this.delegate = m.delegate;
          this.loading = false; this.busy = false; this.lastAnswer = performance.now();
          worker.onmessage = (e) => this.receive(e.data);
          worker.onerror = (e) => this.restart("it crashed: " + (e.message || "no reason given"));
          onStatus(`Pose tracker ready (in the background, on the ${m.delegate === "GPU" ? "graphics card" : "processor"}, ${modelName} model).`);
          resolve();
        } else if (m.type === "failed") reject(new Error(m.message));
      };
      worker.onerror = (event) => reject(new Error(event.message || "the background tracker didn't start"));
      worker.postMessage({ type: "load", base: POSE_MEDIAPIPE_URL, model: modelName, maxPeople, delegate });
    });
  }

  // Shut the tracker down and start a fresh one (tries again a few seconds later if that fails).
  restart(why) {
    if (this.restarting) return;
    this.restarting = true;
    this.restarts++;
    this.lastProblem = why;
    console.warn("Background pose tracker: starting a fresh one (" + why + ")");
    try { this.worker.terminate(); } catch (error) { /* already gone */ }
    this.bodies = [];
    const o = this.options;
    this.load(o.modelName, o.onStatus, o.maxPeople, o.delegate)
      .catch((error) => { console.warn("Background pose tracker didn't restart:", error); this.lastAnswer = performance.now(); })
      .finally(() => { this.restarting = false; });
  }

  receive(m) {
    if (m.type === "problem") { this.problem = m.message; this.busy = false; this.lastAnswer = performance.now(); return; }
    if (m.type !== "bodies") return;
    this.busy = false;
    this.lastAnswer = performance.now();
    this.trackerMs = this.trackerMs ? this.trackerMs + (m.ms - this.trackerMs) * 0.1 : m.ms;
    (this.recent = this.recent || []).push(m.ms); if (this.recent.length > 30) this.recent.shift();   // (for checking speed)
    this.bodies = m.bodies.map((points) => points.map(([x, y, z, v]) => ({ x, y, z, v })));
  }

  // Seconds since the tracker last answered (for the health log).
  get quietFor() { return (performance.now() - this.lastAnswer) / 1000; }

  detect(video, timeMs) {
    if (!this.worker || this.loading || this.restarting) return this.bodies;
    // the watchdog: a picture handed over and no answer for too long
    if (this.busy && performance.now() - this.sentAt > PoseFinderWorker.STALL_MS) {
      this.restart(`no answer to a picture for ${Math.round((performance.now() - this.sentAt) / 1000)} s`);
      return this.bodies;
    }
    if (!this.busy && video.videoWidth && video.currentTime !== this.lastVideoTime) {
      this.busy = true;
      this.sentAt = performance.now();                 // (the watchdog's clock for this picture)
      this.lastVideoTime = video.currentTime;
      const worker = this.worker;
      // (the whole picture: a smaller copy lost accuracy on people far away; handing it over costs almost nothing)
      createImageBitmap(video)
        .then((picture) => { if (worker === this.worker) worker.postMessage({ type: "frame", picture, time: timeMs }, [picture]); else picture.close(); })
        .catch(() => { this.busy = false; });
    }
    return this.bodies;
  }
}
