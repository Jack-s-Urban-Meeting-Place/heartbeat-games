// city-view.js: draws the trucks, houses, trees, hotels and factories, from plain shapes for now.
// Everything is made of a few shapes (box, roof, tube, ball), each drawn many times in one go, so a whole city costs only a few draws.

class CityView {
  constructor(THREE, scene, settings) {
    this.THREE = THREE;
    this.settings = settings;
    this.time = 0;
    this.trucks = new Map();                             // each person's truck: { x, z, heading, size }
    const roof = new THREE.BufferGeometry();             // (a gable roof, 1 unit each way, standing on y = 0, ridge along z)
    const A = [-0.5, 0, 0.5], B = [0.5, 0, 0.5], C = [0, 1, 0.5], D = [-0.5, 0, -0.5], E = [0.5, 0, -0.5], F = [0, 1, -0.5];
    roof.setAttribute("position", new THREE.Float32BufferAttribute([A, B, C, E, D, F, B, E, F, B, F, C, D, A, C, D, C, F].flat(), 3));
    roof.computeVertexNormals();
    this.kinds = {
      box: this.many(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), 1600),
      roof: this.many(roof, 220),
      tube: this.many(new THREE.CylinderGeometry(0.5, 0.5, 1, 10).translate(0, 0.5, 0), 400),
      ball: this.many(new THREE.IcosahedronGeometry(0.5, 2).translate(0, 0.5, 0), 500)
    };
    for (const kind of Object.values(this.kinds)) scene.add(kind.mesh);
    this.matrix = new THREE.Matrix4(); this.place = new THREE.Vector3(); this.size = new THREE.Vector3();
    this.turn = new THREE.Quaternion(); this.angles = new THREE.Euler(0, 0, 0, "YXZ"); this.colour = new THREE.Color();
  }

  many(geometry, most) {
    const mesh = new this.THREE.InstancedMesh(geometry, new this.THREE.MeshStandardMaterial({ roughness: 0.85 }), most);
    mesh.setColorAt(0, new this.THREE.Color(1, 1, 1));   // (so the colours are there when its shader is made)
    mesh.count = 0; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
    mesh.layers.set(LAYER_ACTORS);
    return { mesh, most, used: 0 };
  }

  // Put one shape down. "base" is where its group stands and which way it's turned: { x, z, turn, y }.
  put(kind, base, x, y, z, w, h, d, colour, spin = 0) {
    const k = this.kinds[kind];
    if (k.used >= k.most || w <= 0.001 || h <= 0.001) return;
    const c = Math.cos(base.turn), s = Math.sin(base.turn);
    this.place.set(base.x + x * c + z * s, (base.y || 0) + y, base.z - x * s + z * c);
    this.matrix.compose(this.place, this.turn.setFromEuler(this.angles.set(0, base.turn, spin)), this.size.set(w, h, d));
    k.mesh.setMatrixAt(k.used, this.matrix);
    k.mesh.setColorAt(k.used++, this.colour.set(colour));
  }

  update(rules, seconds) {
    this.time += seconds;
    for (const kind of Object.values(this.kinds)) kind.used = 0;
    for (const spot of rules.spots) this.spot(spot);
    for (const road of rules.roads) this.car(road);
    for (const [id, p] of rules.people) this.truck(id, p, seconds);
    for (const id of this.trucks.keys()) if (!rules.people.has(id)) this.trucks.delete(id);
    for (const { mesh, used } of Object.values(this.kinds)) {
      mesh.count = used;
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    }
  }

  // ---- trucks ----
  truck(id, p, seconds) {
    if (!p.real) return;
    let t = this.trucks.get(id);
    if (!t) { t = { x: p.x, z: p.z, heading: p.heading, size: 0 }; this.trucks.set(id, t); }
    const ease = Math.min(1, seconds * 10);
    t.x += (p.x - t.x) * ease; t.z += (p.z - t.z) * ease;
    t.heading += Math.atan2(Math.sin(p.heading - t.heading), Math.cos(p.heading - t.heading)) * Math.min(1, seconds * 6);
    t.size += ((p.spot ? 0 : 1) - t.size) * Math.min(1, seconds * 6);     // (it shrinks away as the house springs up)
    if (t.size < 0.02) return;
    const long = this.settings.truckLength * t.size, bump = Math.abs(Math.sin(this.time * 16)) * 0.012 * Math.min(1, p.speed);
    const base = { x: t.x, z: t.z, turn: -t.heading, y: bump }, colour = CityView.TRUCKS[id % CityView.TRUCKS.length];
    this.put("box", base, 0, long * 0.16, long * 0.14, long * 0.5, long * 0.5, long * 0.7, "#f4efe2");          // the load
    this.put("box", base, 0, long * 0.42, long * 0.14, long * 0.51, long * 0.09, long * 0.71, colour);
    this.put("box", base, 0, long * 0.16, -long * 0.36, long * 0.46, long * 0.36, long * 0.26, colour);         // the cab
    this.put("box", base, 0, long * 0.32, -long * 0.37, long * 0.47, long * 0.13, long * 0.25, "#2f4350");
    for (const side of [-1, 1]) for (const along of [-0.32, 0.3]) this.put("ball", base, side * long * 0.24, 0, along * long, long * 0.1, long * 0.24, long * 0.24, "#22201e");
  }

  // A little car on each road, there and back.
  car(road) {
    if (road.worn < 0.9 || road.points.length < 4) return;
    if (!road.long) { road.long = 0; for (let i = 1; i < road.points.length; i++) road.long += Math.hypot(road.points[i].x - road.points[i - 1].x, road.points[i].z - road.points[i - 1].z); }
    const trip = (this.time * 0.35 / road.long) % 2, back = trip > 1, along = (back ? 2 - trip : trip) * (road.points.length - 1.001);
    const i = Math.floor(along), a = road.points[i], b = road.points[i + 1], k = along - i, way = back ? -1 : 1;
    const base = { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, turn: Math.atan2((a.x - b.x) * way, (a.z - b.z) * way), y: 0.01 };
    const colour = CityView.TRUCKS[(road.to.id + 2) % CityView.TRUCKS.length];
    this.put("box", base, 0.06, 0.025, 0, 0.1, 0.05, 0.2, colour);
    this.put("box", base, 0.06, 0.07, 0.01, 0.085, 0.045, 0.1, "#2f4350");
  }

  // ---- what grows at a spot ----
  spot(spot) {
    const plan = CityView.planFor(spot), level = spot.level, here = { x: spot.x, z: spot.z, turn: plan.turn };
    // the first house, until the hotel or factory takes its place
    const up = pop(level, 0, 0.7), big = pop(level, 2, 2.7);
    if (big < 0.5) this.house(here, 0, 0, 0.5, up * (1 - big * 2), plan.wall, plan.roof);
    if (big > 0) (plan.factory ? this.factory(here, big, plan) : this.hotel(here, big, plan));
    // small houses round about, one by one
    plan.houses.forEach((h, i) => {
      const grown = pop(level, 2.1 + i * 0.16, 2.4 + i * 0.16);
      this.house({ x: spot.x + h.x, z: spot.z + h.z, turn: h.turn }, 0, 0, 0.3, grown, h.wall, h.roof);
    });
    // trees: they never sink (all beside or behind: in front they hid the houses, the roads and the trucks)
    plan.trees.forEach((t, i) => {
      const grown = Math.max(0, Math.min(1, spot.trees * 2.2 - i * 0.2));
      this.tree(spot.x + t.x, spot.z + t.z, t.tall * grown, t.round, t.green);
    });
    // vegetables in rows, and weeds when the garden goes wild
    const garden = CityView.gardens(spot)[0];
    if (garden.grown > 0) {
      const weeds = spot.wild, base = { x: garden.x, z: garden.z, turn: 0 };
      for (let row = 0; row < 4; row++) for (let i = 0; i < 5; i++) {
        const n = row * 5 + i, wobble = Math.sin(n * 7.3 + spot.id) * weeds * 0.06, tall = garden.grown * (0.05 + weeds * (0.09 + 0.07 * Math.sin(n * 3.1)));
        this.put("ball", base, (i - 2) * garden.w * 0.19 + wobble, 0, (row - 1.45) * garden.d * 0.24 + wobble, 0.06 + weeds * 0.05, tall, 0.06 + weeds * 0.05, weeds > 0.5 ? "#5d8f2f" : garden.colour);
      }
    }
  }

  // size: how wide; grown 0-1: it springs up out of the ground, and sinks back into it.
  house(at, x, z, size, grown, wall, roof) {
    if (grown <= 0) return;
    const y = (Math.min(1, grown) - 1) * size * 1.2, s = size * Math.max(1, grown);
    this.put("box", at, x, y, z, s, s * 0.6, s * 0.85, wall);
    this.put("roof", at, x, y + s * 0.6, z, s * 1.2, s * 0.48, s * 1.0, roof);
    this.put("box", at, x + s * 0.14, y, z + s * 0.43, s * 0.2, s * 0.38, 0.02, "#7a4a2c");                       // door
    this.put("box", at, x - s * 0.2, y + s * 0.2, z + s * 0.43, s * 0.22, s * 0.2, 0.02, "#40607a");              // window
    this.put("box", at, x + s * 0.28, y + s * 0.72, z - s * 0.2, s * 0.12, s * 0.4, s * 0.12, "#9a5a48");         // chimney
  }

  hotel(at, grown, plan) {
    const tall = 1.05, y = (Math.min(1, grown) - 1) * tall * 1.1, w = 0.62, d = 0.46;
    this.put("box", at, 0, y, 0, w, tall, d, plan.wall);
    this.put("box", at, 0, y + tall, 0, w * 1.08, 0.05, d * 1.08, plan.roof);
    this.put("box", at, 0, y + 0.2, d * 0.62, w * 0.75, 0.04, 0.2, plan.roof);                                    // porch
    for (const side of [-1, 1]) this.put("tube", at, side * w * 0.33, y, d * 0.75, 0.03, 0.2, 0.03, "#ffffff");
    for (let floor = 0; floor < 4; floor++) for (let i = 0; i < 4; i++) {
      this.put("box", at, (i - 1.5) * w * 0.22, y + 0.29 + floor * 0.19, d / 2, 0.075, 0.11, 0.02, "#35506a");
      if (i < 3) for (const side of [-1, 1]) this.put("box", at, side * w / 2, y + 0.29 + floor * 0.19, (i - 1) * d * 0.28, 0.02, 0.11, 0.07, "#35506a");
    }
  }

  factory(at, grown, plan) {
    const tall = 0.42, y = (Math.min(1, grown) - 1) * tall * 2, w = 1.0, d = 0.55;
    this.put("box", at, 0, y, 0, w, tall, d, "#a8573f");
    for (let i = 0; i < 4; i++) {
      this.put("roof", at, (i - 1.5) * w / 4, y + tall, 0, w / 4, 0.16, d, "#5b636b");
      this.put("box", at, (i - 1.5) * w * 0.23, y + 0.08, d / 2, 0.12, 0.2, 0.02, "#33424f");
    }
    for (const x of [0.28, 0.42]) {
      this.put("tube", at, x * w, y + tall * 0.5, -d * 0.25, 0.09, 0.75, 0.09, "#8a4634");
      if (grown > 0.9) for (let i = 0; i < 6; i++) {                                                             // smoke
        const age = (this.time * 0.16 + i / 6 + x) % 1, puff = (0.08 + age * 0.32) * Math.min(1, (1 - age) * 4);
        this.put("ball", at, x * w + age * 0.35, tall * 0.5 + 0.72 + age * 0.85, -d * 0.25, puff, puff, puff, "#e9e9ea");
      }
    }
  }

  tree(x, z, tall, round, green) {
    if (tall < 0.03) return;
    const base = { x, z, turn: x * 7 };
    this.put("tube", base, 0, 0, 0, tall * 0.1, tall * 0.5, tall * 0.1, "#7a5535");
    this.put("ball", base, 0, tall * 0.36, 0, tall * 0.62 * round, tall * 0.64, tall * 0.62 * round, green);
    this.put("ball", base, tall * 0.2, tall * 0.3, tall * 0.06, tall * 0.4, tall * 0.4, tall * 0.4, green);
  }

  // Where everything goes at a spot: the same each time for the same spot. (A road usually leaves towards the camera, so
  // the front is kept clear.)
  static planFor(spot) {
    if (spot.plan) return spot.plan;
    const r = makeRandom(spot.id * 977 + 5), pick = (list) => list[Math.floor(r() * list.length)];
    const walls = ["#f3e3c3", "#e9c6a0", "#dfe6e6", "#f0d0c4", "#e6dcae"], roofs = ["#b8452f", "#8a4b3a", "#4f6d86", "#c0692f", "#5d7a4c"];
    const greens = ["#4f8f35", "#6aa53b", "#3f7d3a"], around = (angle, far) => ({ x: Math.sin(angle) * far, z: Math.cos(angle) * far * 0.8 });
    const turn = (r() - 0.5) * 0.7;
    return (spot.plan = {
      turn, factory: spot.id % 2 === 0, wall: pick(walls), roof: pick(roofs), side: r() < 0.5 ? -1 : 1, crop: pick(["#7fbf3f", "#e08a2c", "#d8c23a"]),
      houses: [1.45, -1.5, 2.3, -2.4].map((a) => ({ ...around(a + (r() - 0.5) * 0.3, 0.88), turn: (r() - 0.5) * 1.2, wall: pick(walls), roof: pick(roofs) })),
      trees: [2.75, -2.0, 1.9, -2.6, 3.4].map((a) => ({ ...around(a + (r() - 0.5) * 0.3, 0.62 + r() * 0.35), tall: 0.45 + r() * 0.3, round: 0.85 + r() * 0.35, green: pick(greens) }))
    });
  }

  // The garden beside the house, and a field in front that comes later: { x, z, w, d, grown 0-1, colour }
  static gardens(spot) {
    const plan = CityView.planFor(spot);
    return [
      { x: spot.x + plan.side * 0.62, z: spot.z + 0.34, w: 0.6, d: 0.42, grown: Math.min(1, pop(spot.best, 1, 1.5)), colour: plan.crop },
      { x: spot.x - plan.side * 0.68, z: spot.z + 0.42, w: 0.55, d: 0.36, grown: Math.min(1, pop(spot.best, 1.6, 2)), colour: "#5f9a35" }
    ];
  }
}
CityView.TRUCKS = ["#d8432f", "#2f78c4", "#e6a11f", "#3c9a58", "#8a55b8", "#e0699a"];

// 0 before "from", 1 after "to", with a little spring just past 1 on the way
function pop(level, from, to) {
  const k = Math.max(0, Math.min(1, (level - from) / (to - from))), q = k - 1;
  return k <= 0 ? 0 : 1 + 2.4 * q * q * q + 1.4 * q * q;
}
