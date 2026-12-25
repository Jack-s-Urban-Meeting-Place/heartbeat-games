// skeleton-arms.js — lets each fruit's arms copy its person's arms.
//
// Chrome reads the Orbbec Astra 2's COLOUR camera (the depth helper only reads its depth camera: they share it)
// and finds skeletons with Google's MediaPipe pose tracker (pose/pose-finder.js). Each skeleton is matched to a
// person from the depth camera by looking at the helper's "who's where" map under its shoulders, hips and chest
// (the same way JUMP's Heartbeat Games does it). Then the angles of the upper arm and forearm, as seen on the
// screen (mirrored, like the fruit), go to that person's fruit.
// Only body points are used: no picture of anyone is shown or kept.

const ARM_JOINTS = { left: [11, 13, 15], right: [12, 14, 16] };   // MediaPipe's shoulder, elbow, wrist (the person's own left/right)
const LEG_JOINTS = { left: [23, 25, 27], right: [24, 26, 28] };   // hip, knee, ankle

class SkeletonArms {
  static CAMERA_STALL_MS = 5000;                      // the colour picture hasn't changed for this long → open the camera again

  // Opens the colour camera and starts the tracker. Resolves to a SkeletonArms, or null if it couldn't.
  // onStatus gets plain-language progress (shown in the setup view, key D).
  static async start(settings, onStatus = () => {}) {
    let step = "opening the colour camera";
    try {
      onStatus("Opening the colour camera…");
      const video = await SkeletonArms.openColourCamera(settings);
      step = "loading the skeleton tracker";
      // In the background (a worker), so finding skeletons never holds up drawing the meadow (it made the meadow
      // stutter on the studio computer); the usual way if the background one can't start.
      let finder = null;
      if (settings.trackerInBackground) {
        try {
          finder = new PoseFinderWorker();
          await finder.load(settings.poseModel, onStatus, settings.maxSkeletons, settings.trackerOn === "graphics card" ? "GPU" : "CPU");
        } catch (error) {
          console.warn("The background skeleton tracker didn't start, so using the usual one:", error);
          if (finder && finder.worker) finder.worker.terminate();
          finder = null;
        }
      }
      if (!finder) {
        finder = new PoseFinder();
        await finder.load(settings.poseModel, onStatus, settings.maxSkeletons);
      }
      const arms = new SkeletonArms(video, finder, settings);
      arms.cameraName = video.cameraName;
      return arms;
    } catch (error) {
      console.warn("Skeleton arms are off:", error);
      onStatus(`Skeleton tracking is off: problem ${step} (${error.name || ""} ${error.message})`);
      return null;
    }
  }

  // The Astra's colour camera, chosen by name. (Chrome's first choice can be the Astra's DEPTH camera, which
  // won't open as a picture: that cost the Heartbeat Games hours.)
  static async openColourCamera(settings) {
    const size = { width: { ideal: 1280 }, height: { ideal: 720 } };
    let cameras = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
    if (!cameras.some((c) => c.label)) {                 // (no names until the camera has been allowed once)
      const first = await navigator.mediaDevices.getUserMedia({ audio: false, video: size }).catch(() => null);
      if (first) first.getTracks().forEach((t) => t.stop());
      cameras = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
    }
    const choice = cameras.find((c) => settings.preferCamera.test(c.label) && !settings.avoidCamera.test(c.label))
      || cameras.find((c) => !settings.avoidCamera.test(c.label));
    if (!choice) throw new Error("no colour camera found");
    // (without permission yet, cameras have no names or ids: then just ask for "a camera")
    const wanted = choice.deviceId ? { ...size, deviceId: { exact: choice.deviceId } } : size;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: wanted });
    console.log("Fruit arms use the camera:", choice.label, "· cameras:", cameras.map((c) => c.label).join(" | "));
    const video = document.createElement("video");
    video.cameraName = stream.getVideoTracks()[0].label;
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    await video.play();
    return video;
  }

  constructor(video, finder, settings) {
    this.video = video;
    this.finder = finder;
    this.settings = settings;
    this.bodies = [];
    this.matched = 0;                                 // how many skeletons were matched to a depth person (last frame)
    this.armsSeen = 0;                                // how many arms were clear enough to copy (last frame)
    this.filter = new ArmFilter();                    // leaves out arm jumps nobody could make
  }

  // The camera watchdog (since 2.36.4): the meadow is left on for hours, and a camera picture can freeze (a USB hiccup,
  // the camera resetting). If the picture hasn't changed for CAMERA_STALL_MS, or the camera says it has stopped, open
  // it again.
  watchCamera(nowMs) {
    const track = this.video.srcObject && this.video.srcObject.getVideoTracks()[0];
    if (this.video.currentTime !== this.lastVideoTime) { this.lastVideoTime = this.video.currentTime; this.lastPictureAt = nowMs; }
    if (this.lastPictureAt === undefined) this.lastPictureAt = nowMs;
    const frozen = nowMs - this.lastPictureAt > SkeletonArms.CAMERA_STALL_MS;
    const ended = !track || track.readyState === "ended";
    if ((frozen || ended) && !this.reopening) this.reopenCamera(ended ? "the camera stopped" : "the camera picture froze");
  }

  async reopenCamera(why) {
    this.reopening = true;
    this.cameraReopens = (this.cameraReopens || 0) + 1;
    console.warn("Skeleton arms: opening the colour camera again (" + why + ")");
    try {
      if (this.video.srcObject) for (const t of this.video.srcObject.getTracks()) t.stop();
      const video = await SkeletonArms.openColourCamera(this.settings);
      this.video = video;
      this.cameraName = video.cameraName;
    } catch (error) {
      console.warn("Skeleton arms: the colour camera didn't open again:", error);
    }
    this.lastPictureAt = performance.now();            // (give it a moment before checking again)
    this.reopening = false;
  }

  // Is skeleton tracking working right now? (Camera pictures coming, and the tracker answering.) While it isn't, the
  // game lets everyone become fruit without a skeleton (fruit-main.js), so the meadow still works.
  get healthy() {
    const pictures = performance.now() - (this.lastPictureAt ?? 0) < 3000;
    const answering = this.finder.quietFor === undefined || this.finder.quietFor < 5;
    return pictures && answering && !this.reopening;
  }

  // For the health log: how the camera and tracker are doing.
  get report() {
    const f = this.finder;
    const pictureAge = (performance.now() - (this.lastPictureAt ?? 0)) / 1000;
    return `skeletons ${this.bodies.length}, tracker ${Math.round(f.trackerMs || 0)} ms` +
      (f.quietFor !== undefined ? `, last answer ${f.quietFor.toFixed(1)} s ago, tracker restarts ${f.restarts}` : "") +
      `, camera picture ${pictureAge.toFixed(1)} s old, camera reopened ${this.cameraReopens || 0}` +
      (this.healthy ? "" : " (NOT WORKING: everyone becomes fruit meanwhile)");
  }

  // A plain-language summary for the setup view.
  get status() {
    return `Skeletons: ${this.bodies.length} found, ${this.matched} matched to a fruit, ${this.armsSeen} arms copied` +
      ` · camera: ${this.cameraName} · tracker: ${this.finder.worker ? "in the background, " : ""}${this.finder.delegate === "GPU" ? "graphics card" : "processor"}` +
      (this.finder.trackerMs ? ` (${Math.round(this.finder.trackerMs)} ms a picture)` : "");
  }

  // Each frame: find the skeletons, match them to the depth camera's people, and work out their arm angles.
  // Returns a Map: depth person id → { "-1": { upper, fore }, "1": { upper, fore } } (screen-left and screen-right arms).
  update(depth, nowMs) {
    const result = new Map();
    this.watchCamera(nowMs);
    if (!depth || !depth.latest || !this.video.videoWidth) return result;
    this.bodies = this.finder.detect(this.video, nowMs);
    this.filter.next(this.bodies, nowMs);
    const { info } = depth.latest;
    const people = new Map(info.people.map((p) => [p.label, p]));
    const aspect = this.video.videoHeight / this.video.videoWidth;
    this.matched = 0;
    this.armsSeen = 0;
    this.labels = [];                                 // (for the setup view: each skeleton's depth label, 0 = none)
    for (const points of this.bodies) {
      // which depth person is under this skeleton? (votes from the shoulders, hips, chest and belly)
      const votes = new Map();
      const vote = (x, y) => {
        const label = labelAt(depth.latest, x, y);
        if (label && people.has(label)) votes.set(label, (votes.get(label) || 0) + 1);
      };
      for (const i of [11, 12, 23, 24]) if (points[i].v > 0.3) vote(points[i].x, points[i].y);
      vote((points[11].x + points[12].x) / 2, (points[11].y + points[12].y) / 2);
      vote((points[11].x + points[12].x + points[23].x + points[24].x) / 4, (points[11].y + points[12].y + points[23].y + points[24].y) / 4);
      let label = 0, most = 0;
      for (const [l, n] of votes) if (n > most) { label = l; most = n; }
      this.labels.push(label);
      if (!label) continue;
      this.matched++;
      const arms = {}, id = people.get(label).id;
      const apart = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * aspect);
      const hips = { x: (points[23].x + points[24].x) / 2, y: (points[23].y + points[24].y) / 2 };
      // (the size of this body in the picture; someone bowing has a short back, so their shoulders count too)
      const bodySize = Math.max(apart(midShoulder(points), hips), 1.1 * apart(points[11], points[12]));
      for (const joints of Object.values(ARM_JOINTS)) {
        const [shoulder, elbow, wrist] = joints.map((i) => points[i]);
        if (shoulder.v < 0.5 || elbow.v < 0.5) continue;
        // on the screen (mirrored, like the fruit): which side is this arm on?
        const screenX = (p) => (this.settings.mirror ? 1 - p.x : p.x);
        const side = screenX(shoulder) < screenX(midShoulder(points)) ? -1 : 1;
        const angle = (a, b) => {                          // 0 = pointing down; + = towards the screen's right
          const dx = screenX(b) - screenX(a);
          const dyUp = -(b.y - a.y) * aspect;
          return Math.atan2(dx, -dyUp);
        };
        let upper = angle(shoulder, elbow);
        let fore = wrist.v > 0.5 ? angle(elbow, wrist) : upper;
        if (this.settings.armFilter) {
          const biggest = this.settings.armJumpDegrees * Math.PI / 180, keepGoing = this.settings.armKeepGoing;
          const longest = this.settings.armLongest * bodySize;
          const elbowWrong = apart(shoulder, elbow) > longest, wristWrong = elbowWrong || (wrist.v > 0.5 && apart(elbow, wrist) > longest);
          upper = this.filter.believe(`${id} ${side} upper`, upper, biggest, keepGoing, elbowWrong);
          fore = this.filter.believe(`${id} ${side} fore`, fore, biggest, keepGoing, wristWrong);
          if (upper === null) continue;                    // (wrong for a while: as if this arm isn't seen)
          if (fore === null) fore = upper;
        }
        arms[side] = { upper, fore };
        this.armsSeen++;
      }
      // legs: directions in 3D (MediaPipe also guesses how far forward each joint is), so a knee lifted towards the
      // camera lifts the fruit's knee too. Only when the leg is clearly seen (close to the TV, legs are out of view).
      arms.legs = {};
      for (const joints of this.settings.legsFromSkeletons ? Object.values(LEG_JOINTS) : []) {
        const [hip, knee, ankle] = joints.map((i) => points[i]);
        if (hip.v < 0.5 || knee.v < 0.5) continue;
        const screenX = (p) => (this.settings.mirror ? 1 - p.x : p.x);
        const midHips = { x: (points[23].x + points[24].x) / 2 };
        const side = screenX(hip) < screenX(midHips) ? -1 : 1;
        const direction = (a, b) => {                      // x = towards screen-right, y = up, z = towards the camera
          const d = [screenX(b) - screenX(a), -(b.y - a.y) * aspect, -(b.z - a.z) * this.settings.legDepthTrust];
          const length = Math.hypot(...d) || 1;
          return d.map((v) => v / length);
        };
        const thigh = direction(hip, knee);
        arms.legs[side] = { thigh, shin: ankle.v > 0.5 ? direction(knee, ankle) : thigh };
      }
      result.set(id, arms);
    }
    return result;
  }
}

// Leaves out arm movements a person couldn't make. Now and then the tracker puts an elbow or wrist somewhere wrong for an
// answer or two, and then it's back. Two checks: an arm can't stretch (no waiting needed), and it can't jump away and
// straight back. A big jump is therefore held for one answer (~0.1 s), and only believed if the next answer
// is near it or further the same way. (Speed alone can't tell: at 10-12 answers a second, a really quick arm moves as far
// between two answers as a mistake does.) Small movements pass straight through, so they're never late.
class ArmFilter {
  static FORGET_MS = 500;                             // an arm not seen for this long starts afresh
  constructor() {
    this.arms = new Map();                            // which arm part → { angle: believed, turn: its last turn, doubt: a jump being held, or null, seenAt }
  }

  // Each frame, before believe(): is this a new answer from the tracker? (It answers less often than the game draws.)
  next(bodies, nowMs) {
    this.fresh = bodies !== this.lastBodies;
    this.lastBodies = bodies;
    this.now = nowMs;
    for (const [key, arm] of this.arms) if (nowMs - arm.seenAt > ArmFilter.FORGET_MS) this.arms.delete(key);
  }

  // The angle to use for this arm part (radians). biggest: the largest turn that's believed straight away. keepGoing: an arm
  // already on its way may go further, by this many times its last turn (a real quick movement builds up; a mistake doesn't).
  // impossible: this arm is longer than an arm can be, so stay with what was believed (null if that's too long ago).
  believe(key, angle, biggest, keepGoing, impossible) {
    const arm = this.arms.get(key);
    if (impossible) return arm ? arm.angle : null;
    if (!arm) { this.arms.set(key, { angle, turn: 0, doubt: null, seenAt: this.now }); return angle; }
    arm.seenAt = this.now;
    if (!this.fresh) return arm.angle;
    const turn = turnTo(arm.angle, angle);
    const allowed = biggest + (Math.sign(turn) === Math.sign(arm.turn) ? keepGoing * Math.abs(arm.turn) : 0);
    if (Math.abs(turn) > allowed) {
      const more = arm.doubt === null ? null : turnTo(arm.doubt, angle);     // (how far past the held jump)
      const agrees = more !== null && (Math.abs(more) < biggest || Math.sign(more) === Math.sign(turnTo(arm.angle, arm.doubt)));
      if (!agrees) { arm.doubt = angle; return arm.angle; }
    }
    arm.turn = turn;
    arm.angle = angle;
    arm.doubt = null;
    return angle;
  }
}

// How far to turn to get from one angle to another, the short way round (radians, + or -). An arm pointing straight up is
// both +180 and -180 degrees, so without this a hand swaying overhead swung the fruit's arm all the way round.
function turnTo(from, to) {
  const d = (to - from) % (2 * Math.PI);
  return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d;
}

// The middle of the shoulders, as a point.
function midShoulder(points) {
  return { x: (points[11].x + points[12].x) / 2, y: (points[11].y + points[12].y) / 2 };
}

// The depth helper's "who's where" label at a spot (x, y from 0 to 1 across and down the colour picture). 0 = nobody.
function labelAt(latest, x, y) {
  const { info, labels } = latest;
  const col = Math.floor(x * info.labelWidth), row = Math.floor(y * info.labelHeight);
  if (col < 0 || row < 0 || col >= info.labelWidth || row >= info.labelHeight) return 0;
  return labels[row * info.labelWidth + col];
}
