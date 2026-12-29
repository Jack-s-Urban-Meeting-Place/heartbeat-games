// mouse-person.js — play Wild Fruit with a mouse and three keys, for trying it on a laptop (no depth camera, no big
// TV), and in the "play online" version. Works whenever pretend people are playing (no depth camera helper, or ?demo).
//
//   - The mouse is a person standing on the meadow, where the pointer touches the grass. Move it in and you arrive.
//   - Like the real skeleton tracker, it only "catches" you once you slow down: move fast and you're a lump with
//     a cloud of butterflies (butterflies.js); go slowly (or stop) for a moment and you become a fruit in a puff of
//     smoke. Hold still a few seconds more and your fruit turns into a rock, as usual.
//   - Arms (hold the keys; let go and they come back down, slowly, like real arms):
//       W       both arms slowly up (hold them up: singing)
//       A + D   both arms out to the sides (crows come and land on you)
//       A or D  one arm up, the left (A) or the right (D) (a toothy grin)
//   - The nearest pretend person copies your arms: keep moving them up and down and a garland grows between you.
//     Hold A + D near them: they reach out too, and a ladybird walks on a bridge of grass between you.
//     Stand between two of them and it's a row of three: one ladybird for all of you.
//   - Take the mouse off the page and you leave; come back and you're someone new (a lump again).
// While the mouse person is on, D is an arm: the setup view is Shift + D.

const MOUSE_PERSON = {
  height: 1.6,            // metres: how tall the mouse person is (fruit grow to suit)
  catchSpeed: 0.8,        // metres a second: slower than this and the pretend skeleton tracker can catch you...
  catchSeconds: 1.0,      // ...after this long
  armSpeed: 1.6,          // how fast arms swing up or down (radians a second: about 2 seconds from down to straight up)
  armDown: 0.15,          // arm angles in radians from hanging straight down: resting,
  armOut: 1.57,           //   straight out to the side,
  armUp: 2.85,            //   straight up
  friendWithin: 3.5,      // metres: the nearest pretend person this close copies your arms, so you can grow a garland (garlands.js)
  friendLate: 0.15,       // seconds behind you, as a real person copying you would be (well, a very good one)
  area: { left: -6, right: 6, near: -1.5, far: -12 }    // where on the meadow it can stand (metres; z away from camera)
};

class MousePerson {
  // canvas: what the meadow is drawn on; camera(): the camera it's drawn with (the TV's near camera).
  constructor(THREE, canvas, camera) {
    this.THREE = THREE;
    this.canvas = canvas;
    this.camera = camera;
    this.raycaster = new THREE.Raycaster();
    this.ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.hit = new THREE.Vector3();
    this.pointer = null;              // where the mouse is on the page (-1..1 each way), or null when it's off the page
    this.here = false;                // standing on the meadow?
    this.id = 900;                    // (a new id each time they arrive)
    this.x = 0; this.z = -4; this.speed = 0;
    this.slowFor = 0;
    this.caught = false;
    this.keys = new Set();
    this.arms = { "-1": 0.15, "1": 0.15 };  // each arm's angle from straight down (side -1 = screen left)

    // (on the whole page, not the canvas: the setup view and the help box lie on top of it)
    window.addEventListener("pointermove", (e) => {
      const box = canvas.getBoundingClientRect();
      this.pointer = { x: ((e.clientX - box.left) / box.width) * 2 - 1, y: -((e.clientY - box.top) / box.height) * 2 + 1 };
    });
    document.addEventListener("mouseout", (e) => { if (!e.relatedTarget) this.pointer = null; });   // (off the page)
    window.addEventListener("blur", () => { this.keys.clear(); });
    // (capture, so these keys are the arms', not the page's: D is the setup view only with Shift)
    window.addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      if ((k === "w" || k === "a" || k === "d") && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
        this.keys.add(k); e.stopImmediatePropagation(); e.preventDefault();
      }
    }, true);
    window.addEventListener("keyup", (e) => { this.keys.delete(e.key.toLowerCase()); }, true);
  }

  // Each frame. Returns the person ({ id, x, z, height, hasSkeleton }) or null when the mouse is off the meadow.
  update(seconds) {
    const s = MOUSE_PERSON;
    let spot = null;
    if (this.pointer) {
      this.raycaster.setFromCamera(this.pointer, this.camera());
      if (this.raycaster.ray.intersectPlane(this.ground, this.hit)) {
        spot = { x: Math.max(s.area.left, Math.min(s.area.right, this.hit.x)), z: Math.max(s.area.far, Math.min(s.area.near, this.hit.z)) };
      }
    }
    if (!spot) {                                        // (off the page, or pointing at the sky: gone)
      this.here = false;
      return null;
    }
    if (!this.here) {                                   // just arrived: someone new, not caught yet
      this.here = true; this.id++; this.caught = false; this.slowFor = 0; this.speed = 0;
      this.x = spot.x; this.z = spot.z;
    }
    const step = Math.hypot(spot.x - this.x, spot.z - this.z);
    const speedNow = seconds > 0 ? step / seconds : 0;
    this.speed += (speedNow - this.speed) * Math.min(1, seconds * 5);   // (smoothed: one jerky frame isn't running)
    this.x = spot.x; this.z = spot.z;
    // the pretend skeleton tracker: once you've been slow for a moment, it has you (and keeps you)
    this.slowFor = this.speed < s.catchSpeed ? this.slowFor + seconds : 0;
    if (this.slowFor >= s.catchSeconds) this.caught = true;
    this.moveArms(seconds);
    return { id: this.id, x: this.x, z: this.z, height: s.height, hasSkeleton: this.caught };
  }

  // Arms swing toward where the keys say, at armSpeed.
  moveArms(seconds) {
    const s = MOUSE_PERSON, k = this.keys;
    let left = s.armDown, right = s.armDown;
    if (k.has("w")) { left = right = s.armUp; }
    else if (k.has("a") && k.has("d")) { left = right = s.armOut; }
    else if (k.has("a")) left = s.armUp;
    else if (k.has("d")) right = s.armUp;
    const toward = (now, goal) => now + Math.sign(goal - now) * Math.min(Math.abs(goal - now), s.armSpeed * seconds);
    this.arms["-1"] = toward(this.arms["-1"], left);
    this.arms["1"] = toward(this.arms["1"], right);
  }

  // The arms as the skeleton tracker gives them (fruit-world.js / fruit-character.js): angles from straight down,
  // negative on the left. The forearm carries on almost in line with the upper arm.
  armAngles() {
    const l = this.arms["-1"], r = this.arms["1"];
    return { "-1": { upper: -l, fore: -Math.min(3.0, l * 1.03) }, "1": { upper: r, fore: Math.min(3.0, r * 1.03) } };
  }

  // The nearest pretend person copies the arms, a moment late (into armsById). Trying out garlands takes two.
  friendCopies(people, armsById, seconds) {
    this.lately = this.lately || [];
    this.lately.push({ age: 0, arms: this.armAngles() });
    for (const l of this.lately) l.age += seconds;
    while (this.lately.length > 1 && this.lately[1].age >= MOUSE_PERSON.friendLate) this.lately.shift();
    let friend = null, nearest = MOUSE_PERSON.friendWithin;
    for (const p of people) {
      const far = Math.hypot(p.x - this.x, p.z - this.z);
      if (p.id !== this.id && p.hasSkeleton && far < nearest) { nearest = far; friend = p; }
    }
    if (!friend) return;
    // (arms out: the friend reaches out too, lifting and lowering its arms slowly, so a ladybird walks between you: ladybird-bridge.js)
    this.outFor = this.keys.has("a") && this.keys.has("d") && !this.keys.has("w") ? (this.outFor || 0) + seconds : 0;
    if (this.outFor > 0.8) {
      // (everyone near does, each at their own pace: with a pretend person on both sides you're the middle of a row)
      for (const p of people) {
        if (p.id === this.id || !p.hasSkeleton || Math.hypot(p.x - this.x, p.z - this.z) >= MOUSE_PERSON.friendWithin) continue;
        const lift = 1.57 - 0.6 * Math.sin((this.outFor - 0.8) * (p === friend ? 1.1 : 0.8));
        armsById.set(p.id, { "-1": { upper: -lift, fore: -lift }, "1": { upper: lift, fore: lift } });
      }
    } else armsById.set(friend.id, this.lately[0].arms);
  }
}
