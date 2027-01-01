// butterflies.js — little butterflies for the "lumps": shapes the depth camera sees that the game hasn't decided
// about yet (someone running in too fast for the skeleton tracker, someone half hidden, a chair just put down).
// Each lump gets a small cloud of butterflies that follows it about: 5 at first (butterfliesFew), more the closer
// the lump is to being decided, up to 12 (butterfliesMany). When it's decided (a person: a fruit; a still thing: a
// rock) there's a poof of smoke where it stands, the fruit or rock appears in it, and the butterflies fly off.
//
// Why: before, nothing at all showed until a skeleton was found, so someone walking in got no answer from the
// meadow for a second or two. Now the meadow notices them straight away.
//
// How it's drawn (cheap, for the studio's built-in graphics): every butterfly is one shape drawn many times
// (three.js "instancing"): one list for all the right wings, one for the left wings, one for the bodies. The wing
// picture is painted in code (white with a dark edge), and each butterfly tints it its own colour. They aren't lit
// by the sun, so they stay bright from every side. The smoke is a
// few soft puffs (sprites) in their own little scene, drawn on top like the music notes.
// The lumps themselves come from fruit-world.js (lumps(), and the poofs it asks for when one is decided).

class Butterflies {
  constructor(THREE, scene, settings) {
    this.THREE = THREE;
    this.scene = scene;
    this.settings = settings;
    this.random = makeRandom(settings.seed + 303);
    this.time = 0;
    this.flock = [];                                    // every butterfly: following a lump, or flying off
    this.swarms = new Map();                            // lump → its butterflies
    this.most = settings.butterfliesMost ?? 150;        // never more than this many at once (drawing room)

    // ---- the shapes ----
    const wing = new THREE.PlaneGeometry(1, 1);
    wing.translate(0.5, 0, 0);                          // (hinged at the body: x 0 → 1 outward)
    wing.rotateX(-Math.PI / 2);                         // (lying flat: x outward, z along the body, forewing at +z)
    // (not lit by the sun: lit wings went dark seen from the shady side; instead each wing shimmers a little
    // brighter and darker as it beats, in place())
    const material = new THREE.MeshBasicMaterial({ map: this.wingPicture(), side: THREE.DoubleSide, alphaTest: 0.5 });
    const bodyShape = new THREE.CylinderGeometry(0.06, 0.04, 1, 6);
    bodyShape.rotateX(Math.PI / 2);                     // (along the body: z)
    const bodyMaterial = new THREE.MeshBasicMaterial({ color: "#2a2230" });
    const list = (geometry, mat) => {
      const mesh = new THREE.InstancedMesh(geometry, mat, this.most);
      mesh.count = 0;
      mesh.frustumCulled = false;                       // (they're spread all over: always draw)
      mesh.layers.set(LAYER_ACTORS);                    // (with the fruit: drawn over the far scenery, landscape.js)
      scene.add(mesh);
      return mesh;
    };
    this.rightWings = list(wing, material);
    this.leftWings = list(wing, material);
    this.bodies = list(bodyShape, bodyMaterial);
    this.colours = settings.butterflyColours.map((c) => new THREE.Color(c));

    // ---- the smoke ----
    this.smokeScene = new THREE.Scene();                // (drawn on top: finish-pass.js drawOnTop)
    this.smokePicture = this.puffPicture();
    this.puffs = [];

    // (reused each frame)
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(0, 0, 0, "YXZ");
    this.v = new THREE.Vector3(); this.sc = new THREE.Vector3(); this.tint = new THREE.Color();
  }

  // The wing picture: a forewing and a hindwing, white with a dark edge and a few pale spots (tinted per butterfly).
  wingPicture() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d");
    const lobe = (cx, cy, rx, ry, turn) => {
      ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, turn, 0, Math.PI * 2);
      ctx.fillStyle = "#2a2030"; ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx, cy, rx - 9, ry - 9, turn, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff"; ctx.fill();
    };
    // (canvas top = the back of the butterfly, bottom = the front: see the wing shape above)
    lobe(44, 40, 40, 32, -0.5);                         // hindwing (rounder, behind)
    lobe(58, 86, 58, 36, 0.35);                         // forewing (bigger, in front)
    ctx.fillStyle = "#2a2030";                          // (dark veins near the body)
    ctx.fillRect(0, 54, 30, 6);
    ctx.fillStyle = "rgba(255,255,255,0.9)";            // (pale spots in the dark edge)
    for (const [x, y] of [[104, 72], [110, 92], [96, 112], [70, 14], [20, 22]]) { ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fill(); }
    const texture = new this.THREE.CanvasTexture(canvas);
    texture.colorSpace = this.THREE.SRGBColorSpace;
    return texture;
  }

  // A soft puff of smoke: a few overlapping round blobs, white in the middle, fading out.
  puffPicture() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d");
    for (const [x, y, r] of [[64, 64, 44], [44, 54, 28], [84, 52, 30], [56, 82, 28], [82, 80, 26]]) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, "rgba(255,255,255,0.85)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    }
    const texture = new this.THREE.CanvasTexture(canvas);
    texture.colorSpace = this.THREE.SRGBColorSpace;
    return texture;
  }

  // How many butterflies a lump gets: butterfliesFew, more as it gets surer (0..1), up to butterfliesMany.
  howMany(sure) {
    const s = this.settings;
    return Math.round(s.butterfliesFew + Math.max(0, Math.min(1, sure)) * (s.butterfliesMany - s.butterfliesFew));
  }

  // A new butterfly near a lump: it flutters in from a little way off.
  addButterfly(lump) {
    if (this.flock.length >= this.most) return null;
    const r = this.random, around = r() * Math.PI * 2, far = 1.2 + r() * 1.5;
    const b = {
      lump, leaving: false, life: 0, size: 0,
      x: lump.x + Math.cos(around) * far, y: 0.6 + r() * 1.4, z: lump.z + Math.sin(around) * far,
      vx: 0, vy: 0, vz: 0,
      angle: r() * Math.PI * 2, orbit: (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.9),      // (circling the lump, either way)
      ring: 0.25 + r() * 0.45, high: 0.25 + r() * 0.85, bob: r() * 6,
      flap: r() * 6, flapRate: 30 + r() * 14, heading: around,
      colour: this.colours[Math.floor(r() * this.colours.length)],
      scale: this.settings.butterflySize * (0.8 + r() * 0.4)
    };
    this.flock.push(b);
    return b;
  }

  // Send one butterfly away: up and out in a random direction, then it fades.
  release(b) {
    const r = this.random, away = r() * Math.PI * 2, speed = 1.2 + r() * 1.4;
    b.leaving = true; b.lump = null; b.life = 0;
    b.goX = Math.cos(away) * speed; b.goZ = Math.sin(away) * speed; b.goY = 0.4 + r() * 0.9;
  }

  // A puff of smoke at a spot on the floor: about as tall as what appears in it (metres).
  poof(x, z, height = 1, width = 0.6) {
    const s = this.settings, r = this.random, count = s.poofPuffs ?? 9;
    for (let i = 0; i < count; i++) {
      const material = new this.THREE.SpriteMaterial({ map: this.smokePicture, transparent: true, depthWrite: false, depthTest: false, opacity: 0 });
      material.rotation = r() * Math.PI * 2;
      const puff = new this.THREE.Sprite(material);
      const around = r() * Math.PI * 2, out = r() * Math.max(width, height * 0.35) * 0.5;
      puff.position.set(x + Math.cos(around) * out, height * (0.15 + r() * 0.8), z + Math.sin(around) * out * 0.6);
      puff.userData = { age: -r() * 0.12, size: height * (0.55 + r() * 0.35), spin: (r() - 0.5) * 1.5,
                        driftX: Math.cos(around) * 0.5, driftZ: Math.sin(around) * 0.3 };
      this.smokeScene.add(puff);
      this.puffs.push(puff);
    }
  }

  // Each frame. lumps: [{ key, x, z, height, sure }] (key: anything that stays the same for one lump);
  // poofs: [{ key?, x, z, height, width }]: lumps just decided (their butterflies fly off) or a fruit appearing.
  update(lumps, poofs, seconds) {
    this.time += seconds;
    const s = this.settings;
    const live = new Set();
    for (const lump of lumps) {
      live.add(lump.key);
      let swarm = this.swarms.get(lump.key);
      if (!swarm) { swarm = { lump: {}, birds: [] }; this.swarms.set(lump.key, swarm); }
      Object.assign(swarm.lump, lump);
      const want = this.howMany(lump.sure);
      swarm.birds = swarm.birds.filter((b) => !b.leaving);
      // (more: one comes every so often, not all at once, so the cloud thickens as the lump gets surer)
      swarm.addIn = (swarm.addIn || 0) - seconds;
      if (swarm.birds.length < want && (swarm.addIn <= 0 || swarm.birds.length < s.butterfliesFew)) {
        const b = this.addButterfly(swarm.lump);
        if (b) swarm.birds.push(b);
        swarm.addIn = 0.25;
      }
      while (swarm.birds.length > want + 1) this.release(swarm.birds.pop());
    }
    // decided lumps (and new fruit): smoke, and their butterflies fly off
    for (const p of poofs) {
      if (s.poofs !== false) this.poof(p.x, p.z, p.height, p.width);
      const swarm = p.key !== undefined && this.swarms.get(p.key);
      if (swarm) { for (const b of swarm.birds) this.release(b); this.swarms.delete(p.key); }
    }
    // lumps that went away without being decided (walked out of view): their butterflies wander off too
    for (const [key, swarm] of this.swarms) {
      if (live.has(key)) continue;
      for (const b of swarm.birds) this.release(b);
      this.swarms.delete(key);
    }

    this.moveAll(seconds);
    this.moveSmoke(seconds);
  }

  moveAll(seconds) {
    const t = this.time, ease = Math.min(1, seconds * 3);
    this.flock = this.flock.filter((b) => !(b.leaving && b.size <= 0.01 && b.life > 0.5));
    let n = 0;
    for (const b of this.flock) {
      b.life += seconds;
      let wantX, wantY, wantZ;
      if (!b.leaving) {
        // circle the lump, bobbing up and down, the ring wider for wider lumps
        const L = b.lump, ring = b.ring * Math.max(1, (L.width || 0.5) / 0.6);
        b.angle += b.orbit * seconds;
        const tx = L.x + Math.cos(b.angle) * ring, tz = L.z + Math.sin(b.angle) * ring * 0.7;
        const ty = Math.max(0.2, b.high * (L.height || 1.5)) + Math.sin(t * 2.3 + b.bob) * 0.15;
        // (steer toward the spot: quick enough to keep up with someone running)
        wantX = (tx - b.x) * 3; wantY = (ty - b.y) * 3; wantZ = (tz - b.z) * 3;
        b.size = Math.min(1, b.size + seconds * 2.5);
      } else {
        wantX = b.goX; wantY = b.goY; wantZ = b.goZ;
        if (b.life > 1.6) b.size = Math.max(0, b.size - seconds * 0.8);        // (fade away once well off)
      }
      // (a flutter: butterflies never fly straight)
      wantX += Math.sin(t * 5.1 + b.bob * 3) * 0.6; wantY += Math.sin(t * 7.3 + b.bob) * 0.5; wantZ += Math.cos(t * 4.7 + b.bob * 2) * 0.6;
      b.vx += (wantX - b.vx) * ease; b.vy += (wantY - b.vy) * ease; b.vz += (wantZ - b.vz) * ease;
      const speed = Math.hypot(b.vx, b.vy, b.vz), top = this.settings.butterflyTopSpeed;
      if (speed > top) { b.vx *= top / speed; b.vy *= top / speed; b.vz *= top / speed; }
      b.x += b.vx * seconds; b.y = Math.max(0.12, b.y + b.vy * seconds); b.z += b.vz * seconds;
      if (Math.hypot(b.vx, b.vz) > 0.05) {
        let turn = Math.atan2(b.vx, b.vz) - b.heading;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        b.heading += turn * Math.min(1, seconds * 6);
      }
      // wings: fast beats, wide open to nearly closed above the back
      b.flap += b.flapRate * seconds;
      const open = 0.1 + 1.25 * (0.5 + 0.5 * Math.sin(b.flap));
      if (b.size > 0.01) { this.place(n, b, open); n++; }
    }
    for (const mesh of [this.rightWings, this.leftWings, this.bodies]) {
      mesh.count = n;
      if (!n) continue;                                  // (nothing to draw: nothing to send to the graphics chip)
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  // Put butterfly b's two wings and body in slot n.
  place(n, b, open) {
    const size = b.scale * b.size, m = this.m, q = this.q, e = this.e;
    const pitch = Math.max(-0.5, Math.min(0.5, -b.vy * 0.25));
    for (const side of [1, -1]) {
      e.set(pitch, b.heading, side * open);             // (turned to face where it flies, then the wing raised)
      q.setFromEuler(e);
      this.sc.set(side * size * 0.5, size * 0.5, size * 0.5);
      m.compose(this.v.set(b.x, b.y, b.z), q, this.sc);
      const mesh = side === 1 ? this.rightWings : this.leftWings;
      mesh.setMatrixAt(n, m);
      mesh.setColorAt(n, this.tint.copy(b.colour).multiplyScalar(0.72 + 0.28 * Math.cos(open)));
    }
    e.set(pitch, b.heading, 0); q.setFromEuler(e);
    this.sc.set(size * 0.5, size * 0.5, size * 0.45);
    m.compose(this.v.set(b.x, b.y, b.z), q, this.sc);
    this.bodies.setMatrixAt(n, m);
  }

  // Smoke puffs swell, drift and fade out over poofSeconds.
  moveSmoke(seconds) {
    const life = this.settings.poofSeconds ?? 0.9;
    for (const puff of this.puffs) {
      const d = puff.userData;
      d.age += seconds;
      const t = Math.max(0, d.age / life);
      puff.scale.setScalar(d.size * (0.45 + 0.75 * Math.sqrt(t)));
      puff.position.x += d.driftX * seconds; puff.position.z += d.driftZ * seconds; puff.position.y += 0.35 * seconds;
      puff.material.rotation += d.spin * seconds;
      puff.material.opacity = d.age < 0 ? 0 : t < 0.15 ? t / 0.15 : Math.max(0, 1 - (t - 0.15) / 0.85);
    }
    this.puffs = this.puffs.filter((puff) => {
      if (puff.userData.age < life) return true;
      this.smokeScene.remove(puff);
      puff.material.dispose();
      return false;
    });
  }

  get count() { return this.flock.length; }
}
