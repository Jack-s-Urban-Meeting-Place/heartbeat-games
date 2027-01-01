// city-view.js: draws the trucks, houses, trees, hotels and factories, from plain shapes for now.
// Everything is made of a few shapes (box, roof, tube, ball, bit), each drawn many times in one go, so a whole city costs only a few draws.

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
      box: this.many(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), 3600),
      roof: this.many(roof, 400),
      tube: this.many(new THREE.CylinderGeometry(0.5, 0.5, 1, 10).translate(0, 0.5, 0), 400),
      ball: this.many(new THREE.IcosahedronGeometry(0.5, 2).translate(0, 0.5, 0), 500),
      bit: this.many(new THREE.IcosahedronGeometry(0.5, 1).translate(0, 0.5, 0), 900)       // (small round things: a quarter of the ball's triangles)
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
    rules.keepClear = CityView.keepClear;
    this.mostFloors = rules.s.mostFloors;
    for (const kind of Object.values(this.kinds)) kind.used = 0;
    for (const spot of rules.spots) this.givePlaces(spot, rules);
    this.called = new Map();                             // who is called, and to which tower (two towers can call the same one: the first counts)
    if (rules.s.calledCarry) for (const spot of rules.spots) if (spot.callTo && !this.called.has(spot.calling)) this.called.set(spot.calling, spot);
    for (const [id, p] of rules.people) this.truck(id, p, seconds);
    for (const spot of rules.spots) this.call(spot, seconds);
    for (const spot of rules.spots) this.spot(spot, seconds, rules);
    for (const lot of rules.lots) this.lot(lot, seconds);
    this.farCity(rules.cityShare(), seconds);
    for (const road of rules.roads) this.car(road);
    for (const id of this.trucks.keys()) if (!rules.people.has(id)) this.trucks.delete(id);
    for (const { mesh, used } of Object.values(this.kinds)) {
      mesh.count = used;
      if (!used) continue;
      // (only the ones in use go to the graphics chip: there's room for thousands more)
      for (const list of [mesh.instanceMatrix, mesh.instanceColor]) { list.clearUpdateRanges(); list.addUpdateRange(0, used * list.itemSize); }
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    }
  }

  // ---- trucks ----
  truck(id, p, seconds) {
    if (!p.real) return;
    let t = this.trucks.get(id);
    if (!t) { t = { x: p.x, z: p.z, heading: p.heading, size: 0 }; this.trucks.set(id, t); }
    const ease = Math.min(1, seconds * 10);
    // (at a finished tower it doesn't become a house: it drives into one of the parking places in front)
    // (and somebody who's called while they're a house: their truck comes out in front, with the parcel on it)
    const place = p.spot && p.spot.places ? p.spot.places.indexOf(id) : -1, out = place < 0 && p.spot && this.called.has(id);
    const stands = place >= 0 || out, to = place >= 0 ? CityView.place(p.spot, place) : out ? CityView.outFront(p.spot) : p, heading = stands ? to.heading : p.heading;
    const slow = stands || t.parked ? Math.min(1, seconds * 5) : ease;
    if (stands) t.parked = 0.6; else t.parked = Math.max(0, (t.parked || 0) - seconds);
    t.x += (to.x - t.x) * slow; t.z += (to.z - t.z) * slow;
    t.heading += Math.atan2(Math.sin(heading - t.heading), Math.cos(heading - t.heading)) * Math.min(1, seconds * 6);
    t.size += ((p.spot && !stands ? 0 : 1) - t.size) * Math.min(1, seconds * 6);     // (it shrinks away as the house springs up)
    if (t.size < 0.02) return;
    const long = this.settings.truckLength * t.size, bump = Math.abs(Math.sin(this.time * 16)) * 0.012 * Math.min(1, p.speed);
    const base = { x: t.x, z: t.z, turn: -t.heading, y: bump }, colour = CityView.truckColour(p.mark);
    this.put("box", base, 0, long * 0.16, long * 0.14, long * 0.5, long * 0.5, long * 0.7, "#f4efe2");          // the load
    this.put("box", base, 0, long * 0.42, long * 0.14, long * 0.51, long * 0.09, long * 0.71, colour);
    this.put("box", base, 0, long * 0.16, -long * 0.36, long * 0.46, long * 0.36, long * 0.26, colour);         // the cab
    this.put("box", base, 0, long * 0.32, -long * 0.37, long * 0.47, long * 0.13, long * 0.25, "#2f4350");
    for (const side of [-1, 1]) for (const along of [-0.32, 0.3]) this.put("bit", base, side * long * 0.24, 0, along * long, long * 0.1, long * 0.24, long * 0.24, "#22201e");
    this.parcel(id, p, t, base, colour, seconds);
  }

  // Whoever is called to a tower carries the missing piece there: half a floor in their own colour, with lit windows, like the floors up there.
  // When they're parked and their floor is laid, it rises from the truck to the top of the tower. t.carry: 0-1, how much of it is there.
  parcel(id, p, t, base, colour, seconds) {
    const floor = t.carry && p.spot && p.spot.floors.find((f) => f.mark === p.mark && f.grown < 1);
    const wanted = this.called.has(id) || floor ? 1 : 0;
    t.carry = Math.max(0, Math.min(1, (t.carry || 0) + (wanted ? seconds * 3 : -seconds * 4)));
    if (!t.carry) return;
    const up = floor ? Math.min(1, floor.grown / 0.85) : 0, k = up * up * (3 - 2 * up), P = CityView.PARCEL, tower = p.spot;
    const grown = t.carry * (1 + P.swell * Math.abs(Math.sin(this.time * 3)) * (1 - k)) * (floor ? Math.min(1, (1 - floor.grown) * 7) : 1);
    const at = { x: base.x, z: base.z, turn: base.turn, y: base.y + this.settings.truckLength * 0.52 * t.size };
    if (k > 0) {
      const top = 2.1 + CityView.FLOOR * tower.floors.length, arc = Math.sin(k * Math.PI) * 0.3;
      at.x += (tower.x - at.x) * k; at.z += (tower.z - at.z) * k + arc; at.y += (top - at.y) * k;
    }
    const w = P.wide * grown, h = P.tall * grown, d = P.long * grown;
    this.put("box", at, 0, 0, P.back, w, h, d, colour);
    this.put("box", at, 0, h, P.back, w * 1.08, 0.035 * grown, d * 1.08, "#ffffff");                            // (a white lid, like the white half on the crane)
    for (const i of [-1, 0, 1]) {
      this.put("box", at, i * w * 0.3, h * 0.28, P.back, w * 0.19, h * 0.46, d * 1.03, "#fff0b8");              // (windows: one thin box right through does both sides)
      this.put("box", at, 0, h * 0.28, P.back + i * d * 0.3, w * 1.03, h * 0.46, d * 0.19, "#fff0b8");
    }
  }

  // Who has which parking place in front of a finished tower: the first free one is theirs until they go. spot.places: [id or null, ...]
  givePlaces(spot, rules) {
    if (spot.level < 4) { spot.places = null; return; }
    if (!spot.places) spot.places = [null, null];
    spot.places = spot.places.map((id) => (spot.people.has(id) ? id : null));
    for (const id of spot.people) {
      if (spot.places.includes(id)) continue;
      const free = spot.places.indexOf(null);
      if (free >= 0) spot.places[free] = id; else spot.places.push(id);
    }
    while (spot.places.length > 2 && spot.places[spot.places.length - 1] === null) spot.places.pop();
    const p = rules.people.get(spot.calling);
    spot.callTo = p ? { x: p.x, z: p.z } : null;
    spot.calledMark = p ? p.mark : null;                 // (everything that's waiting for them has their colour: the line, the empty place, the gap in the floor)
  }

  // Where a parking place is: two side by side in front of the tower, and more outside those.
  static place(spot, n) {
    const side = (n % 2 ? 1 : -1) * (0.5 + Math.floor(n / 2)) * CityView.PLACE.apart;
    return { x: spot.x + side, z: spot.z + CityView.PLACE.front, heading: 0 };
  }

  static outFront(spot) { return { x: spot.x, z: spot.z + CityView.PLACE.front, heading: 0 }; }

  // Someone waits here alone: dots fly from the nearest other truck, in that truck's colour, over the roofs to the empty place.
  call(spot, seconds) {
    const on = spot.callTo && spot.places ? 1 : 0;
    spot.callShown = Math.max(0, Math.min(1, (spot.callShown || 0) + (on ? seconds * 2 : -seconds * 4)));
    if (on) { spot.callFrom = spot.callTo; spot.callColour = CityView.truckColour(spot.calledMark); spot.callPlace = spot.places.indexOf(null); }
    if (!spot.callShown || !spot.callFrom || spot.callPlace < 0) return;
    const to = CityView.place(spot, spot.callPlace), from = spot.callFrom, far = Math.hypot(to.x - from.x, to.z - from.z), n = Math.max(5, Math.round(far / 0.15)), high = 0.7 + far * 0.22;
    for (let i = 0; i < n; i++) {
      const k = (i + (this.time * 3) % 1) / n, dot = (0.085 + 0.045 * k) * spot.callShown * Math.min(1, k * 12, (1 - k) * 12);
      this.put("bit", { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k, turn: 0 }, 0, 0.3 * (1 - k) + 0.1 * k + Math.sin(k * Math.PI) * high, 0, dot, dot, dot, spot.callColour);
    }
  }

  // A little car on each road, there and back.
  car(road) {
    if (road.worn < CityView.CAR_FROM || road.laid < 1 || road.points.length < 4) return;
    if (!road.long) { road.long = 0; for (let i = 1; i < road.points.length; i++) road.long += Math.hypot(road.points[i].x - road.points[i - 1].x, road.points[i].z - road.points[i - 1].z); }
    const trip = (this.time * 0.35 / road.long) % 2, back = trip > 1, along = (back ? 2 - trip : trip) * (road.points.length - 1.001);
    const i = Math.floor(along), a = road.points[i], b = road.points[i + 1], k = along - i, way = back ? -1 : 1;
    const base = { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, turn: Math.atan2((a.x - b.x) * way, (a.z - b.z) * way), y: 0.01 };
    const colour = CityView.CARS[road.to.id % CityView.CARS.length];
    const long = this.settings.carLength, lane = 0.05;
    this.put("box", base, lane, long * 0.12, 0, long * 0.52, long * 0.26, long, colour);
    this.put("box", base, lane, long * 0.38, long * 0.06, long * 0.46, long * 0.2, long * 0.52, "#cfe6ee");                  // the windows, and the roof
    this.put("box", base, lane, long * 0.57, long * 0.06, long * 0.47, long * 0.06, long * 0.54, colour);
    for (const side of [-1, 1]) for (const end of [-0.3, 0.3]) this.put("bit", base, lane + side * long * 0.25, 0, end * long, long * 0.1, long * 0.26, long * 0.26, "#22201e");
  }

  // ---- what grows at a spot ----
  spot(spot, seconds, rules) {
    const plan = CityView.planFor(spot), level = spot.level, here = { x: spot.x, z: spot.z, turn: plan.turn };
    // the first house, until the hotel or factory takes its place
    const up = pop(level, 0, 0.7), big = CityView.bigGrown(spot);
    if (big < 0.5) this.house(here, 0, 0, 0.5, up * (1 - big * 2), plan.wall, plan.roof, plan.wing);
    const tower = Math.max(0, Math.min(1, level - 3));   // (visits make the hotel or factory grow into a tower)
    if (tower > 0) this.tower(here, tower, plan, spot, seconds);
    else if (big > 0) (plan.factory ? this.factory(here, big, plan) : this.hotel(here, big, plan));
    // small houses round about, one by one
    CityView.makeWay(spot, rules, seconds);
    plan.houses.forEach((h, i) => {
      const grown = CityView.houseGrown(spot, i);
      if (grown <= 0) return;
      const x = spot.x + h.x, z = spot.z + h.z, y = -this.duck(h, 0.36, x, z, 0.18, seconds);
      this.house({ x, z, turn: h.turn, y }, 0, 0, 0.3, grown, h.wall, h.roof);
    });
    // trees: they never sink (all beside or behind: in front they hid the houses, the roads and the trucks)
    plan.trees.forEach((t, i) => {
      this.tree(spot.x + t.x, spot.z + t.z, t.tall * CityView.treeGrown(spot, i) * (1 - (t.away || 0)), t.round, t.green, t, seconds);
    });
    // vegetables in rows, and weeds when the garden goes wild
    const beds = CityView.gardens(spot), weeds = spot.wild;
    for (const plant of CityView.plants(spot, rules)) {
      const bed = beds[plant.bed], n = plant.n;
      if (bed.grown <= 0 || plant.lots.some((lot) => lot.fill > 0.1)) continue;      // (the city has built here)
      const wobble = Math.sin(n * 7.3 + spot.id) * weeds * 0.05, tall = bed.grown * (bed.tall + weeds * (0.09 + 0.07 * Math.sin(n * 3.1))), wide = 0.075 + weeds * 0.05;
      this.put("bit", { x: plant.x, z: plant.z, turn: 0 }, wobble, 0, wobble, wide, tall, wide, weeds > 0.5 ? "#5d8f2f" : bed.colour);
    }
    const park = CityView.parking(spot);
    if (park.grown > 0) CityView.parked(spot, rules).forEach((car) => {
      const base = { x: car.x, z: car.z, turn: park.turn }, long = 0.3 * pop(level, 2.6 + car.n * 0.1, 2.7 + car.n * 0.1);
      this.put("box", base, 0, long * 0.1, 0, long * 0.54, long * 0.28, long, car.colour);
      this.put("box", base, 0, long * 0.38, -long * 0.06, long * 0.46, long * 0.2, long * 0.52, "#cfe6ee");
      this.put("box", base, 0, long * 0.56, -long * 0.06, long * 0.46, long * 0.05, long * 0.52, car.colour);
      for (const end of [-0.3, 0.3]) this.put("box", base, 0, 0, end * long, long * 0.58, long * 0.18, long * 0.18, "#22201e");
    });
    // the fields further out: rows of crops
    for (const crop of CityView.crops(spot, rules)) {
      const field = crop.field, grown = CityView.fieldGrown(spot, field);
      if (grown <= 0 || crop.lots.some((lot) => lot.fill > 0.1)) continue;
      this.put("box", { x: crop.x, z: crop.z, turn: field.turn }, 0, 0, 0, crop.w * grown, (field.tall + weeds * 0.07) * grown, 0.055, weeds > 0.5 ? "#5d8f2f" : field.colour);
    }
  }

  // size: how wide; grown 0-1: it springs up out of the ground, and sinks back into it.
  // wing: a lower part beside it with its own roof, on this side (-1 or 1; 0: none).
  house(at, x, z, size, grown, wall, roof, wing = 0) {
    if (grown <= 0) return;
    const y = (Math.min(1, grown) - 1) * size * 1.2, s = size * Math.max(1, grown);
    this.put("box", at, x, y, z, s, s * 0.6, s * 0.85, wall);
    this.put("roof", at, x, y + s * 0.6, z, s * 1.2, s * 0.48, s * 1.0, roof);
    this.put("box", at, x + s * 0.14, y, z + s * 0.43, s * 0.2, s * 0.38, 0.02, "#7a4a2c");                       // door
    this.put("box", at, x - s * 0.2, y + s * 0.2, z + s * 0.43, s * 0.22, s * 0.2, 0.02, "#40607a");              // window
    this.put("box", at, x + s * 0.28, y + s * 0.72, z - s * 0.2, s * 0.12, s * 0.4, s * 0.12, "#9a5a48");         // chimney
    if (!wing) return;
    const side = x + wing * s * 0.72;
    this.put("box", at, side, y, z + s * 0.08, s * 0.6, s * 0.42, s * 0.8, wall);
    this.put("roof", at, side, y + s * 0.42, z + s * 0.08, s * 0.76, s * 0.36, s * 0.94, roof);
    this.put("box", at, side, y, z + s * 0.49, s * 0.32, s * 0.32, 0.02, "#7a4a2c");
    this.put("ball", at, side + wing * s * 0.5, y, z + s * 0.34, s * 0.34, s * 0.3, s * 0.34, "#5b9a3a");                     // a round bush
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

  // ---- the whole city (storyboard 4) ----
  // The tallest a building here can be without hiding a truck from the big screen's view (which is where the camera is: x 0, z 0).
  // except: not counting trucks this close to its middle
  mostTall(x, z, half, except = 0) {
    let most = Infinity;
    const eye = this.settings.cameraHeight, show = this.settings.truckLength;
    for (const t of this.trucks.values()) {
      if (t.size < 0.3 || Math.hypot(t.x - x, t.z - z) < except) continue;
      const near = Math.max(0.5, -z - half), far = Math.max(0.5, -t.z);
      let room = Infinity;
      if (Math.hypot(t.x - x, t.z - z) < half + show * 0.5) room = 0.05;                     // (driving right through it)
      else if (near < far) {
        const k = near / far, aside = Math.abs(t.x * k - x) - half - show * 0.5;              // how far it is from being in the way
        const back = Math.min(1, (-z + Math.min(half, 0.3)) / far);                            // (the roof's far edge is what hides it: the line of sight is lower there)
        if (aside < 0.4) room = Math.max(0.05, eye * (1 - back)) + Math.max(0, aside) * 5;
      }
      most = Math.min(most, room);
    }
    return most;
  }

  // Buildings and trees duck out of the way of trucks behind them, and come back up. Returns how far down to push it.
  duck(thing, tall, x, z, half, seconds, except = 0) {
    const wanted = Math.max(0, tall - this.mostTall(x, z, half, except));
    thing.duck = (thing.duck || 0) + (wanted - (thing.duck || 0)) * Math.min(1, seconds * (wanted > (thing.duck || 0) ? 12 : 2.5));
    return thing.duck < 0.005 ? 0 : thing.duck;
  }

  // One lot: a vegetable plot (painted on the ground), then a house, then a block, a workshop or a little park.
  lot(lot, seconds) {
    if (lot.fill < 0.3) return;
    const plan = CityView.lotPlan(lot), house = pop(lot.fill, 0.36, 0.62), block = pop(lot.fill, 0.72, 0.98);
    if (plan.kind === "park") {
      plan.trees.forEach((t) => this.tree(lot.x + t.x, lot.z + t.z, t.tall * Math.min(1, house), 1, t.green, t, seconds));
      return;
    }
    const tall = block > 0 && plan.kind !== "homes" ? plan.tall : 0.42, w = plan.w, d = plan.d, down = this.duck(lot, tall, lot.x, lot.z, w / 2, seconds);
    const at = { x: lot.x, z: lot.z, turn: plan.turn, y: -down };
    if (block < 0.5) this.house(at, 0, 0, 0.42, house * (1 - Math.max(0, block) * 2), plan.wall, plan.roof);
    if (block <= 0) return;
    if (plan.kind === "homes") {                                                                // a pair of houses with pitched roofs
      for (const side of [-1, 1]) this.house(at, side * 0.165, side * plan.skew, 0.29, block, side > 0 ? plan.wall : plan.wall2, side > 0 ? plan.roof : plan.roof2);
      return;
    }
    const y = (Math.min(1, block) - 1) * tall * 1.1;
    this.put("box", at, 0, y, 0, w, tall, d, plan.wall);
    if (plan.kind === "workshop") {                                                             // a zigzag roof, as on the storyboard
      for (let i = 0; i < 4; i++) this.put("roof", at, (i - 1.5) * w / 4, y + tall, 0, w / 4, 0.1, d, plan.roof);
      this.put("box", at, -w * 0.28, y, d / 2, 0.11, 0.17, 0.02, "#5b4636");
      this.put("box", at, w * 0.14, y + 0.06, d / 2, w * 0.5, 0.08, 0.02, "#40607a");
      this.put("box", at, w * 0.08, y + tall - 0.15, d / 2 + 0.01, w * 0.72, 0.13, 0.03, "#fff6dc");        // the sign, with "writing"
      for (let i = 0; i < 5; i++) this.put("box", at, w * (0.08 + (i - 2) * 0.12), y + tall - 0.12, d / 2 + 0.03, w * (i % 2 ? 0.05 : 0.08), i % 3 ? 0.05 : 0.07, 0.01, plan.roof);
      return;
    }
    this.put("box", at, 0, y + tall, 0, w * 1.05, 0.035, d * 1.05, plan.roof);
    this.put("box", at, w * 0.2, y + tall, -d * 0.15, 0.1, 0.09, 0.1, "#8c8f92");
    for (let floor = 0; floor < plan.floors; floor++) for (let i = 0; i < 3; i++) this.put("box", at, (i - 1) * w * 0.29, y + 0.12 + floor * 0.17, d / 2, 0.085, 0.09, 0.02, "#35506a");
  }

  // up 0-1: it rises floor by floor, with a crane beside it until it's done.
  tower(at, up, plan, spot, seconds) {
    const floors = plan.factory ? 7 : 10, step = 0.18, first = plan.factory ? 0.42 : 1.05, w = plan.factory ? 0.78 : 0.66, d = 0.56;
    const built = first + (floors * step + 0.2 - first) * up, extra = CityView.FLOOR * spot.floors.reduce((sum, floor) => sum + floor.grown, 0);
    const tall = built + extra;
    // (with somebody parked in front it stays up for whoever is just arriving, or it would sink into the ground at the best moment)
    const parked = spot.places && spot.places.some((id) => id !== null), down = this.duck(spot, tall, spot.x, spot.z, w / 2, seconds, parked ? CityView.ARRIVING : 0);
    const base = { ...at, y: -down }, wall = plan.factory ? "#b0654c" : plan.wall;
    this.put("box", base, 0, 0, 0, w, built, d, wall);
    let at0 = built;                                     // (the floors of the people who met here, each in its own colour)
    for (const floor of spot.floors) {
      const high = CityView.FLOOR * floor.grown;
      this.put("box", base, 0, at0, 0, w * 1.04, high, d * 1.04, CityView.truckColour(floor.mark));
      if (floor.grown >= 1) for (let i = 0; i < 4; i++) this.put("box", base, (i - 1.5) * w * 0.22, at0 + 0.03, d * 0.52, w * 0.14, 0.09, 0.02, "#fff0b8");
      at0 += high;
    }
    this.put("box", base, 0, tall, 0, w * 1.05, 0.05, d * 1.05, plan.factory ? "#5b636b" : plan.roof);
    for (let floor = 0; 0.2 + floor * step + 0.11 < built; floor++) {
      for (let i = 0; i < 4; i++) this.put("box", base, (i - 1.5) * w * 0.22, 0.2 + floor * step, d / 2, w * 0.14, 0.11, 0.02, "#35506a");
      for (const side of [-1, 1]) this.put("box", base, side * w / 2, 0.2 + floor * step, 0, 0.02, 0.11, d * 0.75, "#35506a");
    }
    if (plan.factory) for (const x of [-0.2, 0.15]) {
      this.put("tube", base, x * w, tall, -d * 0.2, 0.08, 0.3, 0.08, "#8a4634");
      for (let i = 0; i < 4; i++) {
        const age = (this.time * 0.16 + i / 4 + x) % 1, k = age < 0 ? age + 1 : age, puff = (0.07 + k * 0.28) * Math.min(1, (1 - k) * 4);
        this.put("ball", base, x * w + k * 0.35, tall + 0.3 + k * 0.7, -d * 0.2, puff, puff, puff, "#e9e9ea");
      }
    }
    // the crane: it stays by the finished tower, as drawn, until there's no room for another floor
    const calls = spot.waiting !== null, laying = spot.floors.some((floor) => floor.grown < 1), busy = up < 1 || calls || laying;
    spot.load = (spot.load || 0) + ((calls ? 1 : 0) - (spot.load || 0)) * Math.min(1, seconds * 4);
    spot.swung = (spot.swung || 0) + (busy ? seconds : 0);
    if (up >= 1 && !busy && spot.floors.length >= this.mostFloors) return;
    const swing = Math.sin(spot.swung * (calls ? 1.6 : 0.5) + spot.id) * (up < 1 ? 0.5 : 0.22), mast = tall + 0.45 + spot.load * 0.3, yellow = "#e2a72a", rung = 0.17;
    const done = pop(up, 0.9, 1), side = w / 2 + 0.12 - 0.08 * done, back = -0.1 - (d / 2 - 0.02) * done;      // (then it moves to the back corner: beside the tower, five of them hid too many trucks)
    for (const x of [-0.045, 0.045]) this.put("box", base, side + x, 0, back, 0.022, mast, 0.05, yellow);
    for (let y = Math.max(0, tall - 1.5), i = 0; y + rung < mast; y += rung, i++) this.put("box", base, side + (i % 2 ? -0.04 : 0.04), y, back, 0.016, rung * 1.1, 0.03, yellow, i % 2 ? -0.45 : 0.45);
    const c = Math.cos(at.turn), s = Math.sin(at.turn), top = { x: at.x + side * c + back * s, z: at.z - side * s + back * c, turn: at.turn + swing, y: base.y };
    this.put("box", top, -0.28, mast, 0, 0.95, 0.045, 0.045, yellow);
    this.put("box", top, 0.24, mast - 0.05, 0, 0.13, 0.12, 0.1, "#5b636b");
    if (spot.load > 0.05) {                              // (somebody's here alone: their floor hangs over the tower, waiting for a second person)
      if (calls) spot.loadColour = CityView.truckColour(spot.waiting);
      const drop = 0.24 + Math.sin(this.time * 3) * 0.03, wide = spot.load * 0.62;
      this.put("box", top, -0.45, mast - drop, 0, 0.014, drop, 0.014, "#333333");
      // (half of it is theirs; the other half keeps swelling and shrinking, in the colour of whoever is called, or white: somebody's missing)
      const half = w * wide * 0.72, gap = 0.55 + 0.45 * Math.abs(Math.sin(this.time * 2.5));
      this.put("box", top, -0.45, mast - drop, 0, half * 2.1, 0.02, 0.03, "#333333");
      this.put("box", top, -0.45 - half * 0.54, mast - drop - 0.16, 0, half, 0.16, d * wide * 1.3, spot.loadColour);
      this.put("box", top, -0.45 + half * 0.54, mast - drop - 0.08 - 0.08 * gap, 0, half * gap, 0.16 * gap, d * wide * 1.3 * gap, spot.callTo ? CityView.truckColour(spot.calledMark) : "#ffffff");
      return;
    }
    this.put("box", top, -0.68, mast - 0.28, 0, 0.012, 0.28, 0.012, "#333333");
    this.put("box", top, -0.68, mast - 0.36, 0, 0.12, 0.09, 0.09, "#c9553a");
  }

  // Small roofs towards the hills, once most of the field is city: "everything is city". Nobody can go there; they cost no extra draws.
  farCity(share, seconds) {
    if (!this.far) {
      const r = makeRandom(4242), pick = (list) => list[Math.floor(r() * list.length)];
      this.far = Array.from({ length: this.settings.farRoofs }, (_, i) => {
        const z = -8.5 - Math.pow((i + r()) / this.settings.farRoofs, 1.2) * 5;
        return { x: (r() * 2 - 1) * 0.74 * -z, z, turn: (r() - 0.5) * 0.7, w: 0.42 + r() * 0.3, tall: 0.2 + r() * 0.28, flat: r() < 0.45, from: 0.6 + 0.18 * ((-z - 8.5) / 5),
          wall: pick(["#f3e3c3", "#e9c6a0", "#dfe6e6", "#c98f6b"]), roof: pick(["#b8452f", "#8a4b3a", "#4f6d86", "#77706a"]) };
      });
    }
    for (const home of this.far) {
      const grown = pop(share, home.from, home.from + 0.05);
      if (grown <= 0) continue;
      const at = { x: home.x, z: home.z, turn: home.turn, y: (Math.min(1, grown) - 1) * 0.7 - this.duck(home, home.tall + 0.2, home.x, home.z, home.w / 2, seconds) };
      this.put("box", at, 0, 0, 0, home.w, home.tall, 0.36, home.wall);
      if (home.flat) this.put("box", at, 0, home.tall, 0, home.w * 1.06, 0.04, 0.38, home.roof);
      else this.put("roof", at, 0, home.tall, 0, home.w * 1.12, 0.2, 0.42, home.roof);
    }
  }

  tree(x, z, tall, round, green, plan, seconds) {
    if (tall < 0.03) return;
    const base = { x, z, turn: x * 7, y: -this.duck(plan, tall, x, z, tall * 0.35, seconds) };
    this.put("tube", base, 0, 0, 0, tall * 0.1, tall * 0.5, tall * 0.1, "#7a5535");
    if (plan.trunk) {                                    // (the first trees: a long trunk with a round head, as drawn)
      const wide = tall * 0.5 * round;
      this.put("ball", base, 0, tall * 0.44, 0, wide, tall * 0.56, wide, green);
      this.put("ball", base, wide * 0.38, tall * 0.42, wide * 0.1, wide * 0.68, tall * 0.34, wide * 0.68, green);
      this.put("ball", base, -wide * 0.36, tall * 0.5, wide * 0.12, wide * 0.6, tall * 0.32, wide * 0.6, green);
      return;
    }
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
    const turn = (r() - 0.5) * 0.7, any = r() < 0.5 ? -1 : 1, side = -spot.roadSide || any, farm = spot.id % 2 === 0;     // (side: the garden's, away from the road)
    return (spot.plan = {
      turn: farm ? turn * 0.5 : turn, factory: farm, wing: farm ? -side : 0, wall: pick(walls), roof: pick(roofs), side,
      houses: [1.45, -1.5, 2.3, -2.4].map((a) => ({ ...around(a + (r() - 0.5) * 0.3, 0.88), turn: (r() - 0.5) * 1.2, wall: pick(walls), roof: pick(roofs) })),
      // two that come early and grow taller than the house, one on each side; then the rest
      trees: [[side * 2.0, 0.78, 0.98], [-side * 2.2, 0.92, 0.84]].map(([a, far, tall]) => ({ ...around(a, far), tall, round: 1, trunk: true, green: pick(greens) })).concat([2.75, -2.0, 1.9, -2.6, 3.4].map((a) => ({ ...around(a + (r() - 0.5) * 0.3, 0.62 + r() * 0.35), tall: 0.45 + r() * 0.3, round: 0.85 + r() * 0.35, green: pick(greens) })))
    });
  }

  // What a lot turns into: the same each time. Lower at the front, taller at the back, so the city shows.
  static lotPlan(lot) {
    if (lot.plan) return lot.plan;
    const r = makeRandom(lot.id * 613 + 11), pick = (list) => list[Math.floor(r() * list.length)], any = pick(["block", "block", "homes", "homes", "workshop", "park"]);
    const kind = Math.abs(lot.x) < 0.5 && lot.z < -4.8 && lot.z > -6 ? "workshop" : any;            // (the drawing has one in the middle)
    const walls = ["#f3e3c3", "#e9c6a0", "#dfe6e6", "#f0d0c4", "#c98f6b", "#b9c7cf"], roofs = ["#b8452f", "#8a4b3a", "#4f6d86", "#77706a", "#5d7a4c"];
    const back = Math.max(0, Math.min(1, (-lot.z - 3) / 4.5)), floors = kind === "workshop" ? 0 : 1 + Math.round(back * 2 + r() * 1.4);
    return (lot.plan = {
      kind, floors, tall: kind === "workshop" ? 0.36 : 0.14 + floors * 0.17, w: (kind === "block" ? 0.46 : 0.56) + r() * 0.1, d: 0.4 + r() * 0.08, turn: (r() - 0.5) * 0.16,
      wall: pick(walls), roof: pick(roofs), wall2: pick(walls), roof2: pick(roofs), skew: (r() - 0.5) * 0.16,
      trees: [[-0.17, -0.1], [0.16, 0.05]].map(([x, z]) => ({ x, z, tall: 0.36 + r() * 0.14, green: pick(["#4f8f35", "#6aa53b", "#3f7d3a"]) }))
    });
  }

  // The garden: three beds in a row, from beside the house outwards and a little towards us, each coming after the one before.
  // Each: { x, z, turn, w (along the row), d, grown 0-1, colour, tall }
  static gardens(spot) {
    const side = CityView.planFor(spot).side, turn = -side * 0.42, c = Math.cos(turn), s = Math.sin(turn);
    return CityView.BEDS.map((bed, i) => {
      const along = side * (0.2 + i * 0.36);
      return { x: spot.x + side * 0.3 + along * c, z: spot.z + 0.27 - along * s, turn, w: 0.33, d: 0.5, grown: Math.min(1, pop(spot.best, 1 + i * 0.16, 1.2 + i * 0.16)) * (i < 2 ? 1 - CityView.parking(spot).grown : 1), ...bed };
    });
  }

  // The parking lot, where the two beds nearest the house were (gone again when the hotel sinks): { x, z, turn, w, d, grown 0-1, places }
  static parking(spot) {
    const side = CityView.planFor(spot).side, turn = -side * 0.42, along = side * 0.4;
    return { x: spot.x + side * 0.3 + along * Math.cos(turn), z: spot.z + 0.27 - along * Math.sin(turn), turn, w: 0.74, d: 0.52, places: 3, grown: Math.max(0, Math.min(1, (spot.level - 2.45) * 5)) };
  }

  // The cars standing in it: { x, z, n, colour } (none on a road)
  static parked(spot, rules) {
    if (spot.parked && spot.parkedFor === CityView.around(spot, rules)) return spot.parked;
    spot.parkedFor = CityView.around(spot, rules);
    const park = CityView.parking(spot), roads = CityView.roadsNear(spot, rules), c = Math.cos(park.turn), s = Math.sin(park.turn);
    return (spot.parked = [0, 1, 2].map((n) => {
      const u = (n - 1) * park.w * 0.32, v = -park.d * 0.08;
      return { n, x: park.x + u * c + v * s, z: park.z - u * s + v * c, colour: CityView.CARS[(spot.id + n) % CityView.CARS.length] };
    }).filter((car) => CityView.farFromRoads(car.x, car.z, roads) > CityView.HALF_ROAD + 0.12 && !CityView.onPlaces(spot, car, 0.1)));
  }

  // Changes when something new may be in the way at a spot: a road, or the parking places of a finished tower.
  static around(spot, rules) { return rules.roadsChanged + (spot.level >= 4 ? 0.5 : 0); }
  // Is this place (with so much room round it) on the parking places in front of a finished tower?
  static onPlaces(spot, q, room) {
    const p = CityView.PLACE;
    return spot.level >= 4 && Math.abs(q.x - spot.x) < p.apart / 2 + p.wide / 2 + room && Math.abs(q.z - spot.z - p.front) < p.long / 2 + room;
  }

  static roadsNear(spot, rules, reach = 3) { return rules.roads.filter((road) => road.points.some((q) => Math.hypot(q.x - spot.x, q.z - spot.z) < reach)); }
  static farFromRoads(x, z, roads) { return roads.reduce((best, road) => Math.min(best, farFromLine(x, z, road.points)), Infinity); }
  static houseGrown(spot, i) { return pop(spot.level, 2.1 + i * 0.16, 2.4 + i * 0.16) * (1 - (CityView.planFor(spot).houses[i].away || 0)); }
  static fieldGrown(spot, field) { return pop(spot.best, field.from, field.from + 0.25); }

  // Little houses and trees never stand on a road. When one comes, a house goes down and comes up again where there's room; a tree just goes.
  // It also chooses where the fields go, once, when the hotel or factory begins.
  static makeWay(spot, rules, seconds) {
    const plan = CityView.planFor(spot);
    if (spot.wayFor !== CityView.around(spot, rules)) {
      spot.wayFor = CityView.around(spot, rules);
      const roads = CityView.roadsNear(spot, rules), park = CityView.parking(spot), clear = CityView.HALF_ROAD + 0.2;
      const others = rules.spots.filter((o) => o !== spot), taken = [];
      const free = (q) => {
        const x = spot.x + q.x, z = spot.z + q.z;
        return CityView.farFromRoads(x, z, roads) > clear && !CityView.onPlaces(spot, { x, z }, 0.15) && Math.hypot(x - park.x, z - park.z) > 0.55 && taken.every((o) => Math.hypot(o.x - q.x, o.z - q.z) > 0.42) &&
          others.every((o) => Math.hypot(o.x - x, o.z - z) > 0.75);
      };
      for (const h of plan.houses) {
        let to = free(h) ? h : null, best = Infinity;
        for (let i = 0; !to && i < 48; i++) {
          const angle = (i % 24) * (Math.PI / 12), far = i < 24 ? 0.88 : 1.15, q = { x: Math.sin(angle) * far, z: Math.cos(angle) * far * 0.85 };
          const price = Math.hypot(q.x - h.x, q.z - h.z) + (i < 24 ? 0 : 0.3);
          if (price < best && free(q)) { best = price; h.to = q; }
        }
        if (to) h.to = null;
        h.blocked = !to && best === Infinity;
        if (h.blocked) h.to = null; else taken.push(h.to || h);
      }
      for (const t of plan.trees) t.blocked = CityView.farFromRoads(spot.x + t.x, spot.z + t.z, roads) < CityView.HALF_ROAD + 0.06 || CityView.onPlaces(spot, { x: spot.x + t.x, z: spot.z + t.z }, 0.1);
    }
    for (const h of plan.houses) {
      if (h.to && ((h.away || 0) >= 1 || spot.level < 2.1)) { h.x = h.to.x; h.z = h.to.z; h.to = null; }
      h.away = Math.max(0, Math.min(1, (h.away || 0) + (h.to || h.blocked ? 1 : -1) * seconds));
    }
    for (const t of plan.trees) t.away = Math.max(0, Math.min(1, (t.away || 0) + (t.blocked ? 1 : -1) * seconds));
    if (!spot.fields && spot.level >= 2.2) spot.fields = CityView.chooseFields(spot, rules);
  }

  static chooseFields(spot, rules) {
    const plan = CityView.planFor(spot), r = makeRandom(spot.id * 331 + 7), roads = CityView.roadsNear(spot, rules, 4), beds = CityView.gardens(spot), fields = [];
    const others = rules.spots.filter((o) => o !== spot), taken = others.flatMap((o) => o.fields || []);
    const looks = [{ colour: "#a8c23a", tall: 0.07 }, { colour: "#e6cf45", tall: 0.11 }, { colour: "#6fae3c", tall: 0.09 }];
    for (let i = 0; i < 90 && fields.length < 3; i++) {
      const angle = r() * Math.PI * 2, far = 1.35 + (i / 90) * 0.9, x = spot.x + Math.sin(angle) * far, z = spot.z + Math.cos(angle) * far;
      if (z > -rules.s.lotsNear || Math.abs(x) > -z * rules.s.lotsWide || CityView.farFromRoads(x, z, roads) < CityView.HALF_ROAD + 0.4) continue;
      if (others.some((o) => Math.hypot(o.x - x, o.z - z) < 1.3) || taken.concat(fields).some((o) => Math.hypot(o.x - x, o.z - z) < 0.95)) continue;
      if (beds.some((bed) => Math.hypot(bed.x - x, bed.z - z) < 0.6) || plan.houses.some((h) => Math.hypot(spot.x + (h.to || h).x - x, spot.z + (h.to || h).z - z) < 0.62)) continue;
      fields.push({ x, z, turn: (r() - 0.5) * 0.7, w: 0.85, d: 0.62, from: 2.3 + fields.length * 0.2, ...looks[(spot.id + fields.length) % 3] });
    }
    return fields;
  }

  // The rows in the fields, in short pieces, so a road that comes later only takes the pieces it covers: { field, x, z, w, lots }
  static crops(spot, rules) {
    if (!spot.fields) return [];
    if (spot.crops && spot.cropsFor === CityView.around(spot, rules)) return spot.crops;
    spot.cropsFor = CityView.around(spot, rules);
    const roads = CityView.roadsNear(spot, rules, 4), crops = [];
    for (const field of spot.fields) {
      const c = Math.cos(field.turn), s = Math.sin(field.turn), w = field.w * 0.22;
      for (let row = 0; row < 5; row++) for (let i = 0; i < 4; i++) {
        const u = (i - 1.5) * field.w * 0.25, v = (row - 2) * field.d * 0.2, x = field.x + u * c + v * s, z = field.z - u * s + v * c;
        if (CityView.farFromRoads(x, z, roads) < CityView.HALF_ROAD + 0.12 || CityView.onPlaces(spot, { x, z }, 0.1)) continue;
        crops.push({ field, x, z, w, lots: rules.lots.filter((lot) => Math.max(Math.abs(lot.x - x), Math.abs(lot.z - z)) < rules.s.lotSize * 0.6) });
      }
    }
    return (spot.crops = crops);
  }

  // What a road between neighbours should go round: the parking lot above all.
  static keepClear(spot) {
    const plan = CityView.planFor(spot), park = CityView.parking(spot);
    return [{ x: park.x, z: park.z, r: 0.68, cost: 8 }].concat(plan.houses.map((h) => ({ x: spot.x + h.x, z: spot.z + h.z, r: 0.45, cost: 0.5 })),
      plan.trees.map((t) => ({ x: spot.x + t.x, z: spot.z + t.z, r: 0.33, cost: 0.4 })), (spot.fields || []).map((field) => ({ x: field.x, z: field.z, r: 0.7, cost: 1 })));
  }

  // Where each vegetable stands (worked out again when a road comes or goes: none grow on a road): { x, z, bed, n, lots (that could build over it) }
  static plants(spot, rules) {
    if (spot.plants && spot.plantsFor === CityView.around(spot, rules)) return spot.plants;
    spot.plantsFor = CityView.around(spot, rules);
    const near = rules.roads.filter((road) => road.points.some((q) => Math.hypot(q.x - spot.x, q.z - spot.z) < 2)), plants = [];
    CityView.gardens(spot).forEach((bed, b) => {
      const c = Math.cos(bed.turn), s = Math.sin(bed.turn);
      for (let row = 0; row < 4; row++) for (let i = 0; i < 3; i++) {
        const u = (i - 1) * bed.w * 0.31, v = (row - 1.5) * bed.d * 0.24, x = bed.x + u * c + v * s, z = bed.z - u * s + v * c;
        if (near.some((road) => farFromLine(x, z, road.points) < CityView.ROAD_CLEAR) || CityView.onPlaces(spot, { x, z }, 0.1)) continue;
        plants.push({ x, z, bed: b, n: b * 12 + row * 3 + i, lots: rules.lots.filter((lot) => Math.max(Math.abs(lot.x - x), Math.abs(lot.z - z)) < rules.s.lotSize * 0.53) });
      }
    });
    return (spot.plants = plants);
  }

  // How far the trees (the first two early) and the hotel or factory have come, 0-1.
  static treeGrown(spot, i) { return Math.max(0, Math.min(1, i < 2 ? spot.trees * 6 - i * 0.4 : spot.trees * 2.2 - (i - 2) * 0.2)); }
  static truckColour(mark) { return CityView.TRUCKS[mark % CityView.TRUCKS.length]; }
  static bigGrown(spot) { return pop(spot.level, 2.1, 2.7); }
}
CityView.BEDS = [{ colour: "#7fbf3f", tall: 0.07 }, { colour: "#e08a2c", tall: 0.06 }, { colour: "#e6cf45", tall: 0.11 }];    // lettuce, pumpkins, corn
CityView.FLOOR = 0.14;                                   // metres: how high one extra floor on a tower is
CityView.PLACE = { front: 0.72, apart: 0.46, wide: 0.4, long: 0.66 };      // metres: the parking places in front of a finished tower
CityView.PARCEL = { wide: 0.46, tall: 0.32, long: 0.34, back: 0.1, swell: 0.12 };     // metres: the piece of tower that someone who is called carries on their truck, how far behind the truck's middle, and how much it swells
CityView.ARRIVING = 0.9;                                // metres: this near to a tower where somebody is parked, a truck doesn't make it duck
CityView.HALF_ROAD = 0.27;                               // metres from the middle of a highway to its edge (highwayWide in city-settings.js)
CityView.ROAD_CLEAR = 0.3;                               // metres from the middle of a road to the nearest vegetable
CityView.CAR_FROM = 0.75;                                // a car comes when a road is this worn
CityView.TRUCKS = ["#d8432f", "#2f78c4", "#e6a11f", "#3c9a58", "#8a55b8", "#e0699a"];
CityView.CARS = ["#d8332a", "#f2b21c", "#2f78c4", "#f4f1ea"];     // (no green or brown: they vanish on grass and dirt)

// 0 before "from", 1 after "to", with a little spring just past 1 on the way
function pop(level, from, to) {
  const k = Math.max(0, Math.min(1, (level - from) / (to - from))), q = k - 1;
  return k <= 0 ? 0 : 1 + 2.4 * q * q * q + 1.4 * q * q;
}

// how far a place is from a line of points
function farFromLine(x, z, points) {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], dx = points[i].x - a.x, dz = points[i].z - a.z, k = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(a.x + dx * k - x, a.z + dz * k - z));
  }
  return best;
}
