// pose-worker.js — runs Google's MediaPipe pose tracker in a background "worker" (a second thread), so finding
// skeletons never holds up drawing the meadow. (Run in the middle of drawing, each new camera picture made that
// frame late: on the studio computer the meadow stuttered.) Started by PoseFinderWorker in pose-finder.js.
//
// Messages in:  { type: "load", base, model, maxPeople, delegate }   base = the js/vendor/mediapipe folder's address
//               { type: "frame", picture, time }                     picture = an ImageBitmap (closed here)
// Messages out: { type: "ready", delegate } or { type: "failed", message }
//               { type: "bodies", bodies, time, ms }                 bodies = lists of 33 [x, y, z, v]
//
// One catch: MediaPipe loads part of itself with importScripts(), which this kind of worker (a "module" worker,
// needed to load MediaPipe's own module file) doesn't allow. So importScripts is stood in for: fetch the script and
// run it, as importScripts would. (Only MediaPipe's own file from this computer is ever loaded this way.)

self.importScripts = (...urls) => {
  for (const url of urls) {
    const request = new XMLHttpRequest();
    request.open("GET", url, false);                 // (a worker may wait: this is what importScripts does too)
    request.send();
    if (request.status !== 200) throw new Error("couldn't load " + url);
    (0, eval)(request.responseText + "\n//# sourceURL=" + url);
  }
};

let landmarker = null, lastTime = 0;

self.onmessage = async (event) => {
  const message = event.data;
  if (message.type === "load") {
    try {
      const vision = await import(`${message.base}/vision_bundle.mjs`);
      const files = await vision.FilesetResolver.forVisionTasks(`${message.base}/wasm`);
      const models = { lite: "pose_landmarker_lite.task", full: "pose_landmarker_full.task", heavy: "pose_landmarker_full.task" };
      const tries = message.delegate === "GPU" ? ["GPU", "CPU"] : ["CPU", "GPU"];
      for (const delegate of tries) {
        try {
          const options = {
            baseOptions: { modelAssetPath: `${message.base}/models/${models[message.model] || models.full}`, delegate },
            runningMode: "VIDEO", numPoses: message.maxPeople,
            minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5
          };
          if (delegate === "GPU") options.canvas = new OffscreenCanvas(1, 1);   // (a worker has no page to draw on)
          landmarker = await vision.PoseLandmarker.createFromOptions(files, options);
          self.postMessage({ type: "ready", delegate });
          return;
        } catch (error) {
          console.warn(`Pose tracker (background) could not use ${delegate}:`, error);
        }
      }
      self.postMessage({ type: "failed", message: "the pose tracker could not start" });
    } catch (error) {
      self.postMessage({ type: "failed", message: String(error && error.message || error) });
    }
    return;
  }
  if (message.type === "frame") {
    const picture = message.picture;
    if (!landmarker) { picture.close(); return; }
    const started = performance.now();
    const time = Math.max(message.time, lastTime + 1);   // (MediaPipe needs the time to always go up)
    lastTime = time;
    let bodies = [];
    try {
      const result = landmarker.detectForVideo(picture, time);
      bodies = result.landmarks.map((points) => points.map((p) => [p.x, p.y, p.z, p.visibility ?? 1]));
    } catch (error) {
      console.warn("Pose tracker (background):", error);
      self.postMessage({ type: "problem", message: String(error && error.message || error) });
    }
    picture.close();
    self.postMessage({ type: "bodies", bodies, time: message.time, ms: performance.now() - started });
  }
};
