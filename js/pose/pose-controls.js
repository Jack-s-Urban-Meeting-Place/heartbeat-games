// pose-controls.js — turns one person's skeleton into game controls.
//
//   armsOut   holding both arms out sideways like a bird (also the "join" pose)
//   tilt      leaning like a bird banking: degrees, + = leaning LEFT (left hand lower).
//             Same sign as the Heartbeat Games' keyboard mode (A / ← = left = +).
//             With arms out it follows the wrist-to-wrist line; with hands up (climbing), the line from the
//             middle of the hips to the middle of the hands (leaning and reaching to one side); otherwise the shoulders.
//   climbing  hands above the shoulders, reaching up one after the other
//   flapping  arms out, both hands going up and down together
//
// Everything is measured in SHOULDER WIDTHS, so it works the same for a small
// child near the camera and an adult further away.
//
// Also here: PretendSensor, which turns these controls into readings like a Polar
// wrist sensor's, using exactly the same recipe as HeartbeatGames/js/keyboard.js.
// That's what lets the games run on skeletons without changing the games.
//
// (Copied from JUMP's Detection Games project, pose/ folder, where it was made and tested for the Heartbeat
// Games' camera mode. Both are MIT-licensed JUMP projects. A fix here may be worth making there too.)

class BodyControls {
  constructor(settings) {
    this.settings = settings;
    this.tilt = 0;
    this.armsOutAmount = 0;
    this.armsOut = false;
    this.climbSpeed = 0;
    this.climbing = false;
    this.flapSpeed = 0;
    this.flapping = false;
    this.handsUp = false;
    this.shoulderWidth = 0;
    this.previous = null;
  }

  // points: the 33 landmarks; dt: seconds since last update; aspect: picture width / height.
  update(points, dt, aspect) {
    const s = this.settings;
    // Work in "picture heights" both ways, so angles come out right on a wide picture.
    const at = (i) => ({ x: points[i].x * aspect, y: points[i].y, v: points[i].v });
    const leftShoulder = at(BODY.leftShoulder);
    const rightShoulder = at(BODY.rightShoulder);
    const leftWrist = at(BODY.leftWrist);
    const rightWrist = at(BODY.rightWrist);
    const width = Math.max(1e-3, Math.hypot(leftShoulder.x - rightShoulder.x, leftShoulder.y - rightShoulder.y));
    this.shoulderWidth = width / aspect;          // as a share of the picture's width (for "too far away")
    const shoulderY = (leftShoulder.y + rightShoulder.y) / 2;
    const wristsSeen = leftWrist.v > 0.5 && rightWrist.v > 0.5;

    // ---- arms out like a bird ----
    const span = Math.hypot(leftWrist.x - rightWrist.x, leftWrist.y - rightWrist.y) / width;
    const leftRaise = (shoulderY - leftWrist.y) / width;    // + = above the shoulders
    const rightRaise = (shoulderY - rightWrist.y) / width;
    const armsOutNow = wristsSeen && span > s.armsOutSpan &&
      Math.abs(leftRaise) < s.armsOutMaxRaise && Math.abs(rightRaise) < s.armsOutMaxRaise;
    this.armsOutAmount += ((armsOutNow ? 1 : 0) - this.armsOutAmount) * 0.3;
    this.armsOut = this.armsOutAmount > 0.5;
    this.span = span;

    // ---- tilt: the line from the person's right side to their left side ----
    const from = this.armsOut ? rightWrist : rightShoulder;
    const to = this.armsOut ? leftWrist : leftShoulder;
    let rawTilt = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
    // (Hands up, as when climbing: the shoulders rock as each arm reaches, so use the line from the hips up to the
    // hands instead: leaning or reaching to the left tips it toward the person's left. Same sign: + = left.)
    const handsUpNow = wristsSeen && (shoulderY - leftWrist.y) / width > 0.3 && (shoulderY - rightWrist.y) / width > 0.3;
    if (handsUpNow && !this.armsOut) {
      const leftHip = at(BODY.leftHip), rightHip = at(BODY.rightHip);
      const base = leftHip.v > 0.3 && rightHip.v > 0.3
        ? { x: (leftHip.x + rightHip.x) / 2, y: (leftHip.y + rightHip.y) / 2 }
        : { x: (leftShoulder.x + rightShoulder.x) / 2, y: shoulderY + width };
      const hands = { x: (leftWrist.x + rightWrist.x) / 2, y: (leftWrist.y + rightWrist.y) / 2 };
      // (the person's left is toward the picture's left shoulder point: which way that is in x depends on the picture)
      const leftward = Math.sign(leftShoulder.x - rightShoulder.x) || 1;
      rawTilt = (Math.atan2((hands.x - base.x) * leftward, base.y - hands.y) * 180) / Math.PI * s.climbLeanGain;
    }
    rawTilt = Math.max(-s.tiltMaxDegrees, Math.min(s.tiltMaxDegrees, rawTilt));
    this.tilt += (rawTilt - this.tilt) * s.tiltSmoothing;

    // ---- hand speeds (shoulder widths per second, + = moving down) ----
    let leftSpeed = 0;
    let rightSpeed = 0;
    if (this.previous && dt > 0 && dt < 0.5) {
      leftSpeed = (leftWrist.y - this.previous.leftY) / width / dt;
      rightSpeed = (rightWrist.y - this.previous.rightY) / width / dt;
    }
    this.previous = { leftY: leftWrist.y, rightY: rightWrist.y };

    // ---- climbing: hands up, moving in opposite directions ----
    this.handsUp = wristsSeen && leftRaise > 0.3 && rightRaise > 0.3;
    const opposite = leftSpeed * rightSpeed < 0;
    const climbNow = this.handsUp ? ((Math.abs(leftSpeed) + Math.abs(rightSpeed)) / 2) * (opposite ? 1 : 0.4) : 0;
    this.climbSpeed += (climbNow - this.climbSpeed) * s.climbSmoothing;
    this.climbing = this.climbSpeed > s.climbThreshold;

    // ---- flapping: arms out, both hands moving the same way ----
    const together = leftSpeed * rightSpeed > 0;
    const flapNow = this.armsOut && together ? (Math.abs(leftSpeed) + Math.abs(rightSpeed)) / 2 : 0;
    this.flapSpeed += (flapNow - this.flapSpeed) * 0.2;
    this.flapping = this.flapSpeed > s.flapThreshold;
  }

  // What the person is doing, in a few words (for labels).
  describe() {
    if (this.climbing) return "climbing";
    if (this.armsOut) {
      const side = Math.abs(this.tilt) < 5 ? "level" : this.tilt > 0 ? "leaning left" : "leaning right";
      return `flying, ${side}${this.flapping ? ", flapping" : ""}`;
    }
    if (this.handsUp) return "hands up";
    return "standing";
  }
}

// Turns controls into accelerometer readings like a Polar wrist sensor's:
// [x, y, z] in milli-G. Same recipe as HeartbeatGames/js/keyboard.js, so the
// games' own calibration ("tilt to the left") learns these the same way.
class PretendSensor {
  constructor(settings) {
    this.settings = settings;
    this.leftover = 0;     // part-readings carried to the next frame
    this.swing = 0;        // time spent climbing (drives the arm swing)
    this.history = [];     // the last few seconds, for the little graph
  }

  makeSamples(controls, dt) {
    const s = this.settings;
    this.leftover += dt * s.sensorRate;
    const count = Math.floor(this.leftover);
    this.leftover -= count;
    const samples = [];
    const roll = (controls.tilt * Math.PI) / 180;
    for (let i = 0; i < count; i++) {
      this.swing = controls.climbing ? this.swing + 1 / s.sensorRate : 0;
      const pitch = controls.climbing
        ? ((s.climbSwingDegrees * Math.PI) / 180) * (0.5 + 0.5 * Math.sin(this.swing * 2 * Math.PI * 1.2))
        : 0;
      const jiggle = () => (Math.random() - 0.5) * (s.sensorNoise + (controls.climbing ? 250 : 0));
      samples.push([
        1000 * Math.sin(pitch) + jiggle(),
        1000 * Math.cos(pitch) * Math.sin(roll) + jiggle(),
        1000 * Math.cos(pitch) * Math.cos(roll) + jiggle()
      ]);
    }
    this.history.push(...samples);
    const keep = s.sensorRate * 3;
    if (this.history.length > keep) this.history.splice(0, this.history.length - keep);
    return samples;
  }
}
