// fruit-character.js — one fruit character: a 3D fruit body (fruit-shapes.js) with stick arms and legs, a face,
// and a stem, leaf or carrot top, like the whiteboard drawings. It walks when its person walks, blinks, and,
// when its person holds still, slowly hardens into a rock (and pops back out when they move again).
//
// Built 1 unit tall; the game scales it to the person's height. Faces +z (towards the camera and screen).
// Its eyes can watch something (update's lookAt), and crows can perch on it (perchPosition).

const STICK_COLOUR = 0x2b2320;
const ROCK_SIZE = 0.41;            // how big the body is once it's a rock (the same for every fruit, so a rock can
                                   // wake up as a different fruit without a jump in size)

class FruitCharacter {
  // rockSeed (optional): which rock it turns into. Give a new fruit the old one's rockSeed and it comes out of the
  // very same rock.
  constructor(THREE, kind, seed, rockSeed = seed * 7 + 3) {
    this.THREE = THREE;
    this.kind = kind;
    this.seed = seed;
    const random = makeRandom(seed);
    this.random = random;
    this.rockSeed = rockSeed;
    // each fruit's colours are nudged a little, so no two apples are quite the same red
    const variety = fruitVariety(makeRandom(seed * 3 + 11));
    const group = new THREE.Group();
    this.group = group;
    const look = FRUIT_LOOKS[kind];

    // ---- proportions (in units of the character's height) ----
    const legLength = kind === "carrot" ? 0.3 : 0.36;
    const bodyHeight = 1 - legLength + 0.02;
    this.legLength = legLength;
    this.bodyHeight = bodyHeight;

    // ---- the body: fruit that can morph into a rock ----
    const bodyShape = makeMorphingBody(THREE, kind, rockSeed, variety);
    this.material = makeFruitMaterial(THREE, kind);   // (a realistic skin for this fruit: fruit-skin.js)
    this.body = new THREE.Mesh(bodyShape, this.material);
    this.body.castShadow = true;
    this.body.scale.setScalar(bodyHeight);
    this.body.position.y = legLength - 0.02;
    this.body.morphTargetInfluences = [0];
    group.add(this.body);
    // the fruit's size (measured from its own points only: three.js's box would include the wider rock shape)
    const box = new THREE.Box3().setFromBufferAttribute(bodyShape.attributes.position);
    const midX = (box.max.x + box.min.x) / 2;
    const halfWidth = (box.max.x - box.min.x) / 2;

    // things stuck on the body (face, stem, arms) ride along with it, in the body's own units
    this.attached = new THREE.Group();
    this.body.add(this.attached);
    const points = bodyShape.attributes.position;
    // the front-most point of the body near (x, y): where to stick an eye or a mouth
    const frontAt = (x, y, reach = 0.03, below = 0) => {
      // (keeps the exact x and y asked for, and takes how far forward the body reaches there)
      let bestZ = -Infinity;
      for (let i = 0; i < points.count; i++) {
        const dy = points.getY(i) - y;
        if (Math.abs(points.getX(i) - x) < reach && dy < Math.max(0.04, reach) && dy > -Math.max(0.04, reach, below)) bestZ = Math.max(bestZ, points.getZ(i));
      }
      return new THREE.Vector3(x, y, Number.isFinite(bestZ) ? bestZ : 0.3);
    };

    // The body's slice at a height: its left and right edges (near the middle front-to-back) and their middle.
    // (A curved banana sits off to one side of its overall middle at most heights, so everything stuck on the
    // body - eyes, mouth, arms, legs - is placed from the slice where it goes, not from the overall middle.)
    const slice = (y) => {
      let left = Infinity, right = -Infinity;
      for (let i = 0; i < points.count; i++) {
        if (Math.abs(points.getY(i) - y) < 0.035 && Math.abs(points.getZ(i)) < 0.12) {
          left = Math.min(left, points.getX(i)); right = Math.max(right, points.getX(i));
        }
      }
      if (!Number.isFinite(left)) return { middle: midX, half: 0 };
      return { middle: (left + right) / 2, half: (right - left) / 2 };
    };

    // ---- face: two eyes with shiny pupils, and a smile ----
    const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
    const black = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.25 });
    const eyeY = look.eyes || 0.6;
    // how wide the body is at eye height decides how far apart (and how big) the eyes are
    const eyeSlice = slice(eyeY);
    const eyeHalfWidth = eyeSlice.half;
    const eyeGap = Math.max(0.05, Math.min(0.13, eyeHalfWidth * 0.42));
    const eyeSize = Math.min(0.065, eyeGap * 0.8);
    const lidMaterial = new THREE.MeshStandardMaterial({ color: new THREE.Color(look.colour).offsetHSL(variety.hue, variety.saturation, variety.lightness).multiplyScalar(0.85), roughness: 0.45, side: THREE.DoubleSide });
    this.eyes = [];
    for (const side of [-1, 1]) {
      // (sit the eye on the skin's most forward point across the whole eye, so the skin never bulges over it)
      // (and in front of the skin a little below it too: the camera looks down from above the TV)
      const spot = frontAt(eyeSlice.middle + side * eyeGap, eyeY, eyeSize * 0.8, 0.14);
      const eye = new THREE.Group();
      eye.position.copy(spot);
      eye.scale.setScalar(eyeSize / 0.065);
      eye.userData.size = eyeSize / 0.065;
      // Everything in the eye lies on (or just outside) one ball, and the whole eye is then flattened together,
      // so the eyelid always fits around the eyeball however far it's rolled, and never cuts through it.
      const flat = new THREE.Group();
      flat.scale.z = 0.55;
      eye.add(flat);
      flat.add(new THREE.Mesh(new THREE.SphereGeometry(0.065, 24, 16), white));                 // the eyeball
      const cap = (radius, angle, material) => {         // a round patch lying on the ball's surface, facing forward
        const g = new THREE.SphereGeometry(radius, 24, 8, 0, Math.PI * 2, 0, angle);
        g.rotateX(Math.PI / 2);                          // (from facing up to facing forward)
        return new THREE.Mesh(g, material);
      };
      const pupil = cap(0.0655, 0.5, black);
      pupil.rotation.x = 0.06;                           // (looking a touch down, friendly)
      const shine = cap(0.0662, 0.13, white);
      shine.rotation.set(-0.28, 0.25, 0);                // (a highlight up and to one side)
      flat.add(pupil, shine);
      // an upper eyelid: a shell of the fruit's skin colour a little bigger than the eyeball, that rolls down from
      // the top (rolled right back = wide open, half way = a squint, all the way = a blink). Tilt first, then roll.
      const tilt = new THREE.Group();
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.071, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), lidMaterial);
      tilt.add(lid);
      flat.add(tilt);
      eye.userData.lid = lid;
      eye.userData.pupil = pupil;
      eye.userData.tilt = tilt;
      eye.userData.side = side;
      this.attached.add(eye);
      this.eyes.push(eye);
    }
    const mouthSpot = frontAt(slice(eyeY - 0.13).middle, eyeY - 0.13);
    this.mouth = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.009, 6, 16, Math.PI), look.darkFace ? new THREE.MeshStandardMaterial({ color: 0xf2cfc4, roughness: 0.6 }) : black);
    this.mouth.rotation.z = Math.PI;
    this.mouth.position.copy(mouthSpot).add(new THREE.Vector3(0, 0, 0.005));
    this.attached.add(this.mouth);
    // a toothy grin (one arm up): a dark open mouth with a row of white teeth along the top
    this.grinMouth = new THREE.Group();
    this.grinMouth.position.copy(this.mouth.position).add(new THREE.Vector3(0, 0.01, 0.006));
    const cavity = new THREE.Mesh(new THREE.CircleGeometry(0.058, 20, Math.PI, Math.PI), new THREE.MeshStandardMaterial({ color: 0x3a1414, roughness: 0.6 }));
    const teeth = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.022), white);
    teeth.position.set(0, -0.011, 0.001);
    this.grinMouth.add(cavity, teeth);
    for (const x of [-0.025, 0, 0.025]) {              // the little gaps between teeth
      const gap = new THREE.Mesh(new THREE.PlaneGeometry(0.003, 0.022), black);
      gap.position.set(x, -0.011, 0.002);
      this.grinMouth.add(gap);
    }
    this.grinMouth.scale.setScalar(0.001);
    this.attached.add(this.grinMouth);
    // a singing "O" mouth (both arms up)
    this.singMouth = new THREE.Mesh(new THREE.CircleGeometry(0.032, 20), new THREE.MeshStandardMaterial({ color: look.darkFace ? 0xc4574c : 0x3a1414, roughness: 0.6 }));
    this.singMouth.position.copy(this.mouth.position).add(new THREE.Vector3(0, 0, 0.008));
    this.singMouth.scale.setScalar(0.001);
    this.attached.add(this.singMouth);
    this.grin = 0;                                      // how much of each face is showing (eased)
    // ---- a tiny face for a singing rock (sing, then hold still): two beady eyes and a little "O" mouth, sitting on
    // the front of the rock shape (the body's rock points), shown only once it has turned to stone ----
    const rockPoints = bodyShape.morphAttributes.position[0];
    const rockBox = new THREE.Box3().setFromBufferAttribute(rockPoints);
    const rockFront = (x, y) => {
      let bestZ = -Infinity;
      for (let i = 0; i < rockPoints.count; i++) {
        if (Math.abs(rockPoints.getX(i) - x) < 0.06 && Math.abs(rockPoints.getY(i) - y) < 0.06) bestZ = Math.max(bestZ, rockPoints.getZ(i));
      }
      return new THREE.Vector3(x, y, Number.isFinite(bestZ) ? bestZ : rockBox.max.z);
    };
    const rockMiddleX = (rockBox.min.x + rockBox.max.x) / 2;
    const rockEyeY = rockBox.min.y + (rockBox.max.y - rockBox.min.y) * 0.86;   // (high up: above the grass, facing the camera)
    this.rockFace = new THREE.Group();
    const bead = new THREE.MeshStandardMaterial({ color: 0x15110f, roughness: 0.25 });
    const glint = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.rockEyes = [-1, 1].map((side) => {
      const eye = new THREE.Group();
      eye.position.copy(rockFront(rockMiddleX + side * 0.17, rockEyeY)).add(new THREE.Vector3(0, 0, -0.005));
      eye.add(new THREE.Mesh(new THREE.SphereGeometry(0.065, 14, 10).scale(1, 1.15, 0.6), bead));
      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), glint);
      shine.position.set(0.02, 0.028, 0.034);
      eye.add(shine);
      this.rockFace.add(eye);
      return eye;
    });
    this.rockMouth = new THREE.Mesh(new THREE.CircleGeometry(0.055, 18), new THREE.MeshStandardMaterial({ color: 0x2a1410, roughness: 0.6 }));
    this.rockMouth.position.copy(rockFront(rockMiddleX, rockEyeY - 0.11)).add(new THREE.Vector3(0, 0, 0.004));
    this.rockFace.add(this.rockMouth);
    this.rockFace.scale.setScalar(0.001);
    this.body.add(this.rockFace);
    this.rockSing = 0;                                  // 0 … 1: how much the rock's tiny face shows

    this.sing = 0;
    this.gesture = null;                                // "armsOut", "oneUp", "bothUp" or null (see update)
    this.gestureFor = 0;
    this.joy = 0;                                       // 1 = happy whatever its arms do (joined by a garland: garlands.js)
    this.faceParts = [...this.eyes, this.mouth];

    // ---- stem, leaf, carrot top ----
    const stemMaterial = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.8 });
    const leafMaterial = new THREE.MeshStandardMaterial({ color: 0x4f9a3a, roughness: 0.6, side: THREE.DoubleSide });
    // they sit on the fruit's real top: the top of the middle (the apple's stem rises out of its dip), or, for the
    // banana, its top end, pointing the way the banana curves there
    this.topParts = new THREE.Group();
    let top = new THREE.Vector3(midX, 0, 0);
    for (let i = 0; i < points.count; i++) {
      const nearMiddle = Math.abs(points.getX(i) - midX) < 0.035 && Math.abs(points.getZ(i)) < 0.035;
      if ((kind === "banana" || nearMiddle) && points.getY(i) > top.y) top.set(points.getX(i), points.getY(i), points.getZ(i));
    }
    let along = new THREE.Vector3(0, 1, 0);
    if (kind === "banana") {                            // (the way the banana points at its top end)
      const before = new THREE.Vector3(), n = { count: 0 };
      for (let i = 0; i < points.count; i++) {
        if (points.getY(i) > top.y - 0.14 && points.getY(i) < top.y - 0.08) { before.x += points.getX(i); before.y += points.getY(i); before.z += points.getZ(i); n.count++; }
      }
      if (n.count) along = top.clone().sub(before.divideScalar(n.count)).normalize();
    }
    this.topParts.position.copy(top).addScaledVector(along, -0.015);   // (a touch inside the skin, so it's attached)
    this.topParts.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along);
    this.attached.add(this.topParts);
    this.topSpot = top.clone();                         // (where crows stand on its head)
    if (look.stem) {
      if (look.stemColour) stemMaterial.color.set(look.stemColour);
      const thick = look.thickStem ? 2.4 : 1;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * thick, 0.018 * thick, 0.14, 6), stemMaterial);
      stem.position.y = 0.04;
      stem.rotation.z = 0.15;
      this.topParts.add(stem);
    }
    if (look.leaf) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), leafMaterial);
      leaf.scale.set(1, 0.12, 0.45);
      leaf.position.set(0.09, 0.07, 0);
      leaf.rotation.z = 0.5;
      this.topParts.add(leaf);
      this.leaf = leaf;
    }
    if (look.leaves) this.topParts.add(new THREE.Mesh(fruitLeaves(THREE, look.leaves), leafMaterial));
    if (look.tops) {                                   // carrot: a fan of feathery green leaves
      for (let i = 0; i < 5; i++) {
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.32, 5), leafMaterial);
        const a = (i - 2) * 0.32;
        frond.position.set(Math.sin(a) * 0.08, 0.14, 0);
        frond.rotation.z = -a;
        this.topParts.add(frond);
      }
    }
    if (kind === "banana") {                           // a little dark stalk on the banana's top end
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.08, 6), stemMaterial);
      tip.position.set(0, 0.03, 0);
      this.topParts.add(tip);
    }

    // ---- where the arms and legs join the body: found on the body's own surface (so they're always attached,
    //      whatever the fruit's shape), a little inside the skin. In the body's own units; placed every frame. ----
    const shoulderY = look.shoulders || 0.45, shoulderSlice = slice(shoulderY);
    this.shoulders = [-1, 1].map((side) => ({ x: shoulderSlice.middle + side * shoulderSlice.half * (look.shoulderOut || 0.85), y: shoulderY, z: 0 }));
    // hips: a little above the bottom, where the body is wide enough; legs no wider apart than the body there
    let hipY = 0.06;
    while (hipY < 0.3 && slice(hipY).half < 0.05) hipY += 0.02;
    const hipSlice = slice(hipY);
    this.hips = [-1, 1].map((side) => ({ x: hipSlice.middle + side * Math.min(0.11, hipSlice.half * 0.55), y: hipY, z: 0 }));

    // ---- stick arms and legs (thin dark sticks with little hands and feet, as drawn) ----
    const stick = new THREE.MeshStandardMaterial({ color: STICK_COLOUR, roughness: 0.7 });
    const stickRadius = 0.012;
    const limb = (length) => {
      const geometry = new THREE.CylinderGeometry(stickRadius, stickRadius, length, 6);
      geometry.translate(0, -length / 2, 0);         // hangs down from its top end (the joint)
      return new THREE.Mesh(geometry, stick);
    };
    const fingers = (length) => {                    // three little lines, like the drawn hands and feet
      const hand = new THREE.Group();
      for (const a of [-0.6, 0, 0.6]) {
        const finger = limb(length);
        finger.rotation.z = a;
        hand.add(finger);
      }
      return hand;
    };
    this.arms = [];
    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      // shoulders sit on the body's sides (in the character's own units, outside the body's scale)
      // (placed on the body's shoulder every frame, in update)
      // two parts with an elbow, so the arm can copy the person's arm (skeleton-arms.js)
      const upper = limb(0.12);
      const elbow = new THREE.Group();
      elbow.position.y = -0.12;
      const fore = limb(0.12);
      const hand = fingers(0.035);
      hand.position.y = -0.12;
      fore.add(hand);
      arm.userData.hand = hand;
      elbow.add(fore);
      upper.add(elbow);
      arm.add(upper);
      arm.userData = { side, upper, elbow, fore, hand,
        // the arm's pose: angles in the screen's flat plane (0 = hanging straight down; + = swinging out to
        // the right of the screen), for the upper arm and for the forearm (forearm measured on its own, not
        // from the upper arm); "follow" says how much they come from the person (0 = the fruit's own idle pose)
        upperAngle: side * 0.75, foreAngle: side * 1.0, follow: 0 };
      group.add(arm);
      this.arms.push(arm);
    }
    this.legs = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      // (placed at the body's hip every frame, in update; stretched so the foot stays on the ground)
      // two parts with a knee, so the leg can copy the person's leg (skeleton-arms.js)
      const thigh = limb(legLength / 2);
      thigh.rotation.z = -side * 0.08;
      const knee = new THREE.Group();
      knee.position.y = -legLength / 2;
      const shin = limb(legLength / 2);
      const foot = fingers(0.04);
      foot.position.y = -legLength / 2;
      foot.rotation.x = -Math.PI / 2;                // toes point forward along the ground
      shin.add(foot);
      knee.add(shin);
      thigh.add(knee);
      leg.add(thigh);
      leg.userData = { side, thigh, knee, follow: 0,
                       thighTurn: new THREE.Quaternion(), kneeTurn: new THREE.Quaternion() };   // (copied pose)
      group.add(leg);
      this.legs.push(leg);
    }

    // ---- a soft dark patch on the ground underneath (makes it look like it's standing ON the grass) ----
    const shadowTexture = FruitCharacter.shadowTexture(THREE);
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false, opacity: 0.45 })
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.005;
    this.shadow.scale.set(halfWidth * 2 * bodyHeight * 1.3, halfWidth * 1.4 * bodyHeight, 1);
    group.add(this.shadow);

    // ---- drawing layers (see landscape.js): the character on the players' layer, its soft ground shadow with
    //      the near meadow (so it never shows over the far scenery as a square patch) ----
    group.traverse((part) => part.layers.set(LAYER_ACTORS));
    this.shadow.layers.set(LAYER_MEADOW);

    // ---- moving about ----
    this.walkPhase = random() * 10;
    this.blinkIn = 1 + random() * 4;
    this.time = random() * 100;
    this.rockAmount = 0;                             // 0 = fruit, 1 = rock
    this.look = { yaw: 0, pitch: 0.06 };             // where the pupils point now (radians, eased)
    this.glanceIn = 0;                               // (when there's nothing to watch: a new idle glance soon)
    this.glance = { yaw: 0, pitch: 0.06 };
  }

  // A blurry round shadow picture, made once and shared by all characters.
  static shadowTexture(THREE) {
    if (FruitCharacter._shadow) return FruitCharacter._shadow;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d");
    const glow = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
    glow.addColorStop(0, "rgba(20,30,10,1)");
    glow.addColorStop(1, "rgba(20,30,10,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 64, 64);
    FruitCharacter._shadow = new THREE.CanvasTexture(canvas);
    return FruitCharacter._shadow;
  }

  // Each frame. seconds: time since last frame. speed: metres per second the person is walking.
  // heading: which way they're walking along the floor (radians, 0 = towards the camera). rock: 0→1.
  // arms (optional): { "-1": { upper, fore }, "1": { upper, fore } } — the person's arm angles for the arm on the
  // left (-1) and right (1) of the screen (see skeleton-arms.js); missing = the fruit's own arm movements.
  // lookAt (optional): a point in the room (THREE.Vector3) for the eyes to watch; missing = idle glances about.
  update(seconds, { speed = 0, heading = 0, rock = 0, arms = null, lookAt = null }) {
    const s = window.FRUIT_SETTINGS;
    this.time += seconds;
    this.rockAmount = rock;
    const r = rock;
    const fruitness = 1 - smooth(0, 0.55, r);         // limbs and face disappear in the first half of the change

    // walking: legs swing, arms swing the other way, the body bobs
    // (below 0.15 m/s it's just the camera's jiggle or someone shifting their weight: no stepping)
    const walking = Math.min(1, Math.max(0, (speed - 0.15) / 0.45)) * fruitness;
    this.walkPhase += (speed / s.walkStepLength) * Math.PI * seconds;
    const swing = Math.sin(this.walkPhase) * 0.55 * walking;
    // legs: walking swing, or copying the person's legs (from the skeleton) when we have them
    const personLegs = arms && arms.legs;
    this.legs.forEach((leg, i) => {
      const l = leg.userData;
      const person = personLegs && personLegs[l.side];
      l.follow += ((person ? 1 : 0) - l.follow) * Math.min(1, seconds * (person ? 8 : 2));
      leg.rotation.x = (i === 0 ? swing : -swing) * (1 - l.follow);
      if (person) {
        // turn the thigh from hanging straight down to the person's thigh direction; the shin likewise, measured
        // from the thigh (the knee's own turn)
        const down = this.down || (this.down = new this.THREE.Vector3(0, -1, 0));
        const thighWorld = new this.THREE.Quaternion().setFromUnitVectors(down, new this.THREE.Vector3(...person.thigh));
        const shinWorld = new this.THREE.Quaternion().setFromUnitVectors(down, new this.THREE.Vector3(...person.shin));
        l.thighTurn.slerp(thighWorld, Math.min(1, seconds * 12));
        l.kneeTurn.slerp(thighWorld.clone().invert().multiply(shinWorld), Math.min(1, seconds * 12));
      }
      const rest = this.rest || (this.rest = new this.THREE.Quaternion());
      l.thigh.quaternion.copy(rest).slerp(l.thighTurn, l.follow);
      l.knee.quaternion.copy(rest).slerp(l.kneeTurn, l.follow);
    });
    for (const arm of this.arms) {
      const a = arm.userData;
      // the fruit's own idle pose: hanging out to the side, a little fidget, swinging more when walking
      const idle = 0.08 * Math.sin(this.time * 1.7 + a.side) + 0.15 * walking;
      let upperWanted = a.side * (0.75 + idle), foreWanted = a.side * (1.0 + idle);
      // copying the person's arm (from the skeleton), when we have it
      const person = arms && arms[a.side];
      a.follow += ((person ? 1 : 0) - a.follow) * Math.min(1, seconds * (person ? 8 : 2));
      if (person) { a.personUpper = person.upper; a.personFore = person.fore; }
      if (a.personUpper !== undefined) {
        upperWanted += turnTo(upperWanted, a.personUpper) * a.follow;   // (turnTo: the short way round, skeleton-arms.js)
        foreWanted += turnTo(foreWanted, a.personFore) * a.follow;
      }
      const ease = Math.min(1, seconds * 14);       // (smooths the tracker's small jitter)
      a.upperAngle = turnTo(0, a.upperAngle + turnTo(a.upperAngle, upperWanted) * ease);    // (kept between -180 and 180)
      a.foreAngle = turnTo(0, a.foreAngle + turnTo(a.foreAngle, foreWanted) * ease);
      a.upper.rotation.z = a.upperAngle;
      a.elbow.rotation.z = a.foreAngle - a.upperAngle;
      arm.rotation.x = -swing * 0.8 * a.side * 0.5 * (1 - a.follow);
      arm.scale.setScalar(Math.max(0.001, fruitness));
    }
    // (stretched so the feet touch the ground, except when copying a person's leg: then a lifted foot stays lifted)
    for (const leg of this.legs) {
      const reach = (leg.userData.reach || 1) * (1 - leg.userData.follow) + leg.userData.follow;
      leg.scale.set(1, Math.max(0.001, fruitness * reach), 1);
    }
    for (const part of [...this.legs, ...this.arms]) part.visible = fruitness > 0.02;   // (gone once tucked away)
    const bob = Math.abs(Math.sin(this.walkPhase)) * 0.025 * walking;
    const breathe = 1 + 0.012 * Math.sin(this.time * 2.1) * fruitness;

    // turn a little towards where they're walking (but mostly face the screen)
    const turn = Math.max(-0.6, Math.min(0.6, Math.sin(heading) * walking * 0.8));
    this.group.rotation.y += (turn - this.group.rotation.y) * Math.min(1, seconds * 5);

    // the body: morphs to rock, sinks to the ground, and settles broad and low
    const morph = smooth(0.15, 1, r);
    this.body.morphTargetInfluences[0] = morph;
    const sink = smooth(0, 0.6, r);
    this.body.position.y = (this.legLength - 0.02) * (1 - sink) + bob;
    const size = this.bodyHeight + (ROCK_SIZE - this.bodyHeight) * morph;
    this.body.scale.set(size * breathe, size / breathe, size * breathe);
    // arms and legs ride on the body: shoulders and hips are spots on its surface, wherever the body is now
    const onBody = (spot) => [spot.x * this.body.scale.x, this.body.position.y + spot.y * this.body.scale.y, spot.z];
    this.arms.forEach((arm, i) => arm.position.set(...onBody(this.shoulders[i])));
    this.legs.forEach((leg, i) => {
      const [x, y, z] = onBody(this.hips[i]);
      leg.position.set(x, y, z);
      leg.userData.reach = y / this.legLength;          // (how much to stretch the stick so the foot touches the ground)
    });
    setFruitRock(this.material, morph);

    // gestures (held a third of a second, so a passing wave doesn't count): both arms straight out to the sides,
    // one arm up and the other down, or both arms straight up. Only when copying a person's arms.
    const [left, right] = this.arms.map((arm) => arm.userData);
    const copying = Math.min(left.follow, right.follow) > 0.7;
    const up = (a) => Math.abs(a.upperAngle) > 2.4 && Math.abs(a.foreAngle) > 2.2;
    const down = (a) => Math.abs(a.upperAngle) < 1.0;
    const out = (a) => Math.abs(a.upperAngle) > 1.15 && Math.abs(a.upperAngle) < 2.0 && Math.abs(a.foreAngle) > 1.0 && Math.abs(a.foreAngle) < 2.2;
    let seen = null;
    if (copying) {
      if (up(left) && up(right)) seen = "bothUp";
      else if ((up(left) && down(right)) || (up(right) && down(left))) seen = "oneUp";
      else if (out(left) && out(right)) seen = "armsOut";
    }
    this.seenFor = seen === this.seenGesture ? (this.seenFor || 0) + seconds : 0;
    this.seenGesture = seen;
    if (this.seenFor > 0.35 || (seen === null && this.seenFor > 0.25)) {
      if (this.gesture !== seen) this.gestureFor = 0;
      this.gesture = seen;
    }
    this.gestureFor += seconds;
    this.grin += ((this.gesture === "oneUp" ? 1 : 0) - this.grin) * Math.min(1, seconds * 8);
    this.sing += ((this.gesture === "bothUp" ? 1 : 0) - this.sing) * Math.min(1, seconds * 8);

    // mood from the arms: arms up = happy (eyes wide, smiling), arms down = grumpy (squinting, frowning).
    // Without a skeleton to copy, a calm face in between.
    let raised = 0, following = 0;
    for (const arm of this.arms) {
      raised += smooth(0.9, 2.3, Math.abs(arm.userData.upperAngle)) / 2;   // 0 = hanging down … 1 = straight up
      following += arm.userData.follow / 2;
    }
    const moodWanted = Math.max(this.joy, following * raised + (1 - following) * 0.55);
    this.mood = (this.mood ?? 0.55) + (moodWanted - (this.mood ?? 0.55)) * Math.min(1, seconds * 4);

    // face, stem and leaves shrink away (turning to stone); blinking now and then
    this.blinkIn -= seconds;
    const blinking = this.blinkIn < 0.12;
    if (this.blinkIn < 0) this.blinkIn = s.blinkEverySeconds * (0.5 + this.random());
    const faceSize = Math.max(0.001, 1 - smooth(0.2, 0.6, r));
    for (const eye of this.eyes) {
      eye.scale.setScalar(eye.userData.size * faceSize);
      // eyelid: rolled right back (-1.6) when happy, mostly open (-1.15) when calm, half down (0.25) and tilted in
      // when grumpy, closed (1.5) to blink
      const lid = eye.userData.lid;
      const open = this.mood > 0.55 ? -1.15 - 0.45 * (this.mood - 0.55) / 0.45 : 0.25 - 1.4 * (this.mood / 0.55);
      // (a toothy grin squints the eyes; singing closes them blissfully)
      const lidNow = open + (0.15 - open) * this.grin + (0.95 - open) * this.sing;
      lid.rotation.x = blinking ? 1.5 : lidNow;
      eye.userData.tilt.rotation.z = -eye.userData.side * 0.35 * (1 - this.mood) * (1 - this.grin) * (1 - this.sing);   // (inner corners lower: a cross look)
    }
    this.moveEyes(seconds, lookAt);
    // mouth: a smile when happy, flat in between, a frown when grumpy (the arc flips over)
    let curve = (this.mood * 2 - 1) * 0.9;
    if (Math.abs(curve) < 0.18) curve = curve < 0 ? -0.18 : 0.18;               // (never squashed flat to nothing)
    const plain = Math.max(0.001, 1 - this.grin - this.sing);   // (the plain smile/frown gives way to the grin or the song)
    this.mouth.scale.set(faceSize * (0.8 + 0.3 * this.mood) * plain, faceSize * curve * plain, faceSize);
    this.grinMouth.scale.set(Math.max(0.001, faceSize * this.grin * 1.8), Math.max(0.001, faceSize * this.grin * 1.6), 1);   // (big, to read on the big screen)
    const singing = 1 + 0.25 * Math.sin(this.time * 9);  // (the "O" opens and closes with the tune)
    this.singMouth.scale.set(Math.max(0.001, faceSize * this.sing * 1.3), Math.max(0.001, faceSize * this.sing * 1.7 * singing), 1);
    this.topParts.scale.setScalar(Math.max(0.001, 1 - smooth(0.1, 0.5, r)));
    // a singing rock: once it has (nearly) turned to stone while its person still holds both arms up, its tiny
    // face pops out and sings (the notes come from fruit-world.js); blinks now and then
    const rockSinging = this.gesture === "bothUp" && r > 0.8 && (window.FRUIT_SETTINGS.singingRock !== false);
    this.rockSing += ((rockSinging ? 1 : 0) - this.rockSing) * Math.min(1, seconds * 5);
    this.rockFace.scale.setScalar(Math.max(0.001, this.rockSing * (1 + 0.04 * Math.sin(this.time * 9))));
    for (const eye of this.rockEyes) eye.scale.y = blinking ? 0.15 : 1;
    this.rockMouth.scale.set(1, 0.8 + 0.45 * Math.sin(this.time * 9), 1);          // (opens and closes with the tune)
    this.shadow.material.opacity = 0.45 * (1 - morph * 0.5);
  }

  // The pupils roll towards what it's watching (each eye on its own, so they turn in a little for something close),
  // or glance about now and then when there's nothing to watch.
  moveEyes(seconds, lookAt) {
    let wanted = null;
    if (lookAt) {
      // (measured from between the eyes, in the first eye's own directions: forward = +z)
      const eye = this.eyes[0];
      const local = eye.worldToLocal(lookAt.clone());
      const across = Math.hypot(local.x, local.z);
      wanted = { yaw: Math.atan2(local.x, Math.max(0.05, local.z)), pitch: -Math.atan2(local.y, across) };
    } else {
      this.glanceIn -= seconds;
      if (this.glanceIn <= 0) {
        this.glanceIn = 1.2 + this.random() * 3;
        this.glance = this.random() < 0.5 ? { yaw: 0, pitch: 0.06 }      // (back to looking out at the room)
          : { yaw: (this.random() - 0.5) * 1.2, pitch: (this.random() - 0.4) * 0.5 };
      }
      wanted = this.glance;
    }
    const yaw = Math.max(-0.75, Math.min(0.75, wanted.yaw));
    const pitch = Math.max(-0.45, Math.min(0.5, wanted.pitch));
    const ease = Math.min(1, seconds * (lookAt ? 10 : 14));            // (eyes dart quickly, then hold)
    this.look.yaw += (yaw - this.look.yaw) * ease;
    this.look.pitch += (pitch - this.look.pitch) * ease;
    for (const eye of this.eyes) eye.userData.pupil.rotation.set(this.look.pitch, this.look.yaw, 0);
  }

  // Where a crow perched on this fruit stands right now, in the room. spot: { part, side, along } with part
  // "hand", "upper" (upper arm), "fore" (forearm) or "head"; side -1 / 1 = which arm (or which side of the head);
  // along = how far along the arm (0 = shoulder or elbow end, 1 = elbow or hand end).
  perchPosition(spot) {
    const THREE = this.THREE;
    if (spot.part === "head") return this.attached.localToWorld(this.topSpot.clone().add(new THREE.Vector3(spot.side * 0.07, 0, 0)));
    const arm = this.arms.find((a) => a.userData.side === spot.side).userData;
    if (spot.part === "hand") return this.handPosition(spot.side);
    const stick = spot.part === "upper" ? arm.upper : arm.fore;
    return stick.localToWorld(new THREE.Vector3(0, -0.12 * spot.along, 0));
  }

  // Where a hand is in the room right now (for a crow to land on). side: -1 = the arm on the screen's left, 1 = right.
  handPosition(side) {
    const arm = this.arms.find((a) => a.userData.side === side);
    const spot = new this.THREE.Vector3();
    arm.userData.hand.getWorldPosition(spot);
    return spot;
  }

  // Where the mouth is in the room right now (music notes come out of it).
  mouthPosition() {
    const spot = new this.THREE.Vector3();
    (this.rockSing > 0.5 ? this.rockMouth : this.singMouth).getWorldPosition(spot);
    return spot;
  }

  dispose() {
    this.group.traverse((thing) => {
      if (thing.geometry) thing.geometry.dispose();
      if (thing.material && thing.material !== this.shadow.material) thing.material.dispose();
    });
  }
}
