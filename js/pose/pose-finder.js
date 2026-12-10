// pose-finder.js — finds people's skeletons in the camera picture using Google's
// free MediaPipe Pose tracker (downloaded the first time, then cached).
//
// Each body comes back as 33 points ("landmarks"): nose, shoulders, elbows,
// wrists, hips, knees, ankles and more. x and y go from 0 to 1 across and down
// the picture (NOT mirrored); "v" is how sure the tracker is that point is visible.
// Only these points are used: no picture of anyone is kept.
//
// (Copied from JUMP's Detection Games project, pose/ folder, where it was made and tested for the Heartbeat
// Games' camera mode. Both are MIT-licensed JUMP projects. A fix here may be worth making there too.)

// (In the Heartbeat Games: a copy of the tracker and its lite and full models is kept in js/vendor/mediapipe/, so no
// internet is needed when the page comes from a web address (the depth helper serves it at http://localhost:8791, and
// GitHub Pages online). Opened straight from the folder (file://), the browser won't load those files, so it uses the internet.)
const POSE_LOCAL = /^https?:$/.test(location.protocol);
const POSE_MEDIAPIPE_URL = POSE_LOCAL ? new URL("js/vendor/mediapipe", location.href).href : "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const POSE_MODEL_URLS = POSE_LOCAL ? {
  lite: new URL("js/vendor/mediapipe/models/pose_landmarker_lite.task", location.href).href,
  full: new URL("js/vendor/mediapipe/models/pose_landmarker_full.task", location.href).href
} : {
  lite: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
  full: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task",
  heavy: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task"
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
  // (video can also be a canvas: the depth helper's cut-out of one person, see js/depth-source.js)
  detect(video, timeMs) {
    if (!this.landmarker || !(video.videoWidth || video.width)) return [];
    // MediaPipe needs the time to always go up
    const time = Math.max(timeMs, this.lastTime + 1);
    this.lastTime = time;
    const result = this.landmarker.detectForVideo(video, time);
    return result.landmarks.map((points) =>
      points.map((p) => ({ x: p.x, y: p.y, z: p.z, v: p.visibility ?? 1 }))
    );
  }
}
