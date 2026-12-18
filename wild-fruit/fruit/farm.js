// farm.js — a little farm far away on the hills: a red barn with a silo, a white farmhouse, trees, a patchwork of
// fields (golden wheat, ploughed earth, green rows) and a red tractor slowly driving round the wheat field.
// Just a bit of life in the far distance. Made from simple shapes when the page starts; part of the far scenery.
//
// Where it goes: FRUIT_SETTINGS.farmAt ([x, z] in metres), or, if that's null, the spot on the hills (200-320 m
// away, all of it in front of the camera) where the most of the fields can be seen over the hills in between.

const FARM_COLOURS = {
  wheat: "#d8b54a", wheatRow: "#b8943a",
  ploughed: "#7a5a38", ploughedRow: "#5e4229",
  crops: "#6f9a3c", cropsSoil: "#806040",
  barn: "#a8322a", roof: "#4a4644", trim: "#f1ede4",
  house: "#efe9dc", houseRoof: "#7c3b2e", silo: "#c9c6bd",
  tree: "#3f6a2c", trunk: "#5a4230",
  tractor: "#c8302a", tyre: "#1d1d1d", glass: "#26323a"
};

class Farm {
  // landscape: the Landscape (for the height of the hills, hillHeight)
  constructor(THREE, scene, settings, landscape) {
    this.THREE = THREE;
    this.scene = scene;
    this.settings = settings;
    this.land = landscape;
    this.random = makeRandom(settings.seed + 500);
    this.group = new THREE.Group();          // (on the far scenery layer, 0, like the hills)
    scene.add(this.group);

    // the ground's grid has a point every 5 m; fields line up with it, so they lie exactly on the hills
    const snap = (v) => Math.round(v / 5) * 5;
    const [cx, cz] = (settings.farmAt || this.findSpot()).map(snap);
    this.centre = { x: cx, z: cz };
    // tilt this patch of hillside towards the camera (see Landscape.hillHeight), so the fields show as a patchwork
    // rather than a thin line
    // (high enough that the nearer hills don't hide the front of the fields)
    const grade = 0.22, halfDepth = 32;
    const frontHeight = this.clearOfHills(cx, cz + halfDepth);
    landscape.farmLand = { x: cx - 5, z: cz, halfWidth: 105, halfDepth, grade,
                           height: Math.max(this.groundAt(cx, cz) + 2, frontHeight + halfDepth * grade + 1) };

    // fields side by side across the view: wheat (with the tractor), ploughed earth, green rows
    this.wheat = { x0: cx - 50, x1: cx + 30, z0: cz - 25, z1: cz + 25 };
    this.addField(this.wheat, this.stripes(FARM_COLOURS.wheat, FARM_COLOURS.wheatRow), 40);
    this.addField({ x0: cx + 30, x1: cx + 60, z0: cz - 25, z1: cz + 25 }, this.stripes(FARM_COLOURS.ploughed, FARM_COLOURS.ploughedRow), 24);
    this.addField({ x0: cx + 60, x1: cx + 90, z0: cz - 25, z1: cz + 25 }, this.stripes(FARM_COLOURS.cropsSoil, FARM_COLOURS.crops), 16);

    // the farmyard at the left end of the fields
    this.addBarn(cx - 72, cz - 6);
    this.addSilo(cx - 61, cz - 12);
    this.addHouse(cx - 88, cz + 6);
    // trees: round the farmyard, and a row along the back of the fields and between them
    const trees = [];
    for (let i = 0; i < 6; i++) trees.push([cx - 104 + this.random() * 34, cz - 26 + this.random() * 10]);   // (behind the yard)
    trees.push([cx - 101, cz + 12], [cx - 99, cz + 3]);    // (beside the house, not in front of it)
    for (let x = cx - 50; x <= cx + 90; x += 7 + this.random() * 6) trees.push([x, cz - 29 + this.random() * 2]);
    for (let z = cz - 22; z <= cz + 22; z += 9 + this.random() * 5) trees.push([cx + 30 + (this.random() - 0.5) * 1.5, z]);
    this.addTrees(trees);

    this.tractor = this.makeTractor();
    this.path = this.loopAround(this.wheat, 5);
    this.travelled = this.random() * this.path.length;
  }

  // Height of the ground at (x, z), plus a little, so things stand on the grass rather than in it.
  groundAt(x, z) {
    return this.land.hillHeight(x, z);
  }

  // How high the ground along the farm's front edge (at z) must be for the camera to see it over the hills between.
  clearOfHills(cx, z) {
    const eye = this.settings.cameraHeight || 2;
    let needed = eye;
    for (const x of [cx - 100, cx - 50, cx, cx + 50, cx + 90]) {
      for (let k = 1; k < 40; k++) {
        const t = k / 40;
        needed = Math.max(needed, eye + (this.groundAt(x * t, z * t) + 0.5 - eye) / t);
      }
    }
    return needed;
  }

  // Look for a spot on the hills facing the camera where the fields aren't hidden behind nearer hills.
  findSpot() {
    const eye = this.settings.cameraHeight || 2;
    let best = [-40, -150], bestScore = -Infinity;
    for (let d = 200; d <= 320; d += 10) {
      for (let side = -0.5; side <= 0.5; side += 0.05) {
        const x = side * d, z = -d;
        if (x - 105 < -0.6 * d || x + 95 > 0.6 * d) continue;   // (the whole farm, yard to last field, in view)
        let seen = 0, samples = 0;
        for (const [fx, fz] of [[-40, -20], [0, -20], [40, -20], [-40, 20], [0, 20], [40, 20], [0, 0], [-75, 0]]) {
          const px = x + fx, pz = z + fz, ph = this.groundAt(px, pz) + 0.5;
          let blocked = false;
          for (let k = 1; k < 30 && !blocked; k++) {       // (walk along the line of sight, looking for a hill in the way)
            const t = k / 30;
            if (this.groundAt(px * t, pz * t) > eye + (ph - eye) * t + 0.3) blocked = true;
          }
          samples++;
          if (!blocked) seen++;
        }
        const h = this.groundAt(x, z);
        const facing = this.groundAt(x, z - 20) - this.groundAt(x, z + 20);   // (rising away from us: tilted towards us)
        const score = seen / samples * 2 + Math.atan2(h - eye, d) * 20 + facing * 0.03 - Math.abs(side) * 0.3;
        if (score > bestScore) { bestScore = score; best = [x, z]; }
      }
    }
    return best;
  }

  // A small picture of crop rows (repeated across a field): plain ground with a darker row down the middle.
  stripes(ground, row) {
    const canvas = document.createElement("canvas");
    canvas.width = 16; canvas.height = 16;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = ground; ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = row; ctx.fillRect(6, 0, 5, 16);
    const texture = new this.THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = this.THREE.RepeatWrapping;
    texture.colorSpace = this.THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  }

  // A field draped over the hills, with rows running away from the camera.
  addField(box, texture, rows) {
    const THREE = this.THREE;
    const width = box.x1 - box.x0, depth = box.z1 - box.z0;
    const geometry = new THREE.PlaneGeometry(width, depth, width / 5, depth / 5);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate((box.x0 + box.x1) / 2, 0, (box.z0 + box.z1) / 2);
    const position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) position.setY(i, this.groundAt(position.getX(i), position.getZ(i)) + 0.25);
    geometry.computeVertexNormals();
    texture.repeat.set(rows, 1);
    // (polygonOffset: drawn just in front of the grass under it, so the two never flicker through each other)
    const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    this.group.add(new THREE.Mesh(geometry, material));
  }

  // Something standing on the hill: its bottom sunk to the lowest ground under its corners (so it never floats on
  // a slope).
  standOn(thing, x, z, halfWidth, halfDepth) {
    let low = Infinity;
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) low = Math.min(low, this.groundAt(x + dx * halfWidth, z + dz * halfDepth));
    thing.position.set(x, low, z);
    this.group.add(thing);
  }

  material(colour, extra = {}) {
    return new this.THREE.MeshStandardMaterial({ color: colour, roughness: 0.85, ...extra });
  }

  // A red barn with its gable end (and big white-crossed door) facing the camera.
  addBarn(x, z) {
    const THREE = this.THREE;
    const barn = new THREE.Group();
    const w = 12, wall = 6, peak = 9.5, long = 18, below = 3;  // (walls carry on below ground, for slopes)
    const outline = new THREE.Shape();
    outline.moveTo(-w / 2, -below); outline.lineTo(w / 2, -below); outline.lineTo(w / 2, wall);
    outline.lineTo(0, peak); outline.lineTo(-w / 2, wall); outline.closePath();
    const body = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: long, bevelEnabled: false }), this.material(FARM_COLOURS.barn));
    body.position.z = -long / 2;
    barn.add(body);
    // the roof: two dark slabs a little bigger than the walls
    const slope = Math.hypot(w / 2, peak - wall), angle = Math.atan2(peak - wall, w / 2);
    for (const side of [-1, 1]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(slope + 0.8, 0.35, long + 1), this.material(FARM_COLOURS.roof));
      slab.position.set(side * w / 4, (wall + peak) / 2 + 0.15, 0);
      slab.rotation.z = -side * angle;
      barn.add(slab);
    }
    // the door: white frame with a white cross
    const front = long / 2 + 0.05;
    const trim = this.material(FARM_COLOURS.trim);
    const bar = (width, height, px, py, turn = 0) => {
      const piece = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.1), trim);
      piece.position.set(px, py, front);
      piece.rotation.z = turn;
      barn.add(piece);
    };
    bar(5, 0.35, 0, 4.6); bar(0.35, 4.6, -2.5, 2.3); bar(0.35, 4.6, 2.5, 2.3);
    const cross = Math.hypot(5, 4.6), lean = Math.atan2(4.6, 5);
    bar(cross, 0.3, 0, 2.3, lean); bar(cross, 0.3, 0, 2.3, -lean);
    bar(2, 0.25, 0, 7.6); bar(0.25, 1.4, -1, 6.9); bar(0.25, 1.4, 1, 6.9);   // (the hayloft door up top)
    this.standOn(barn, x, z, w / 2, long / 2);
  }

  addSilo(x, z) {
    const THREE = this.THREE;
    const silo = new THREE.Group();
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 18, 16), this.material(FARM_COLOURS.silo, { metalness: 0.3, roughness: 0.6 }));
    tube.position.y = 7;                                    // (2 m of it below ground, for slopes)
    const dome = new THREE.Mesh(new THREE.SphereGeometry(3, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), this.material(FARM_COLOURS.roof));
    dome.position.y = 16;
    silo.add(tube, dome);
    this.standOn(silo, x, z, 3, 3);
  }

  // A white farmhouse with a red hipped roof, windows and a chimney.
  addHouse(x, z) {
    const THREE = this.THREE;
    const house = new THREE.Group();
    const walls = new THREE.Mesh(new THREE.BoxGeometry(10, 8, 7), this.material(FARM_COLOURS.house));
    walls.position.y = 2;                                   // (3 m below ground, 5 m showing)
    const roof = new THREE.Mesh(new THREE.ConeGeometry(7.6, 3.6, 4), this.material(FARM_COLOURS.houseRoof));
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1, 1, 0.72);
    roof.position.y = 7.8;
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.9, 3, 0.9), this.material("#6e4a3c"));
    chimney.position.set(2.8, 8.4, -1);
    house.add(walls, roof, chimney);
    const glass = this.material(FARM_COLOURS.glass, { roughness: 0.3 });
    for (const [wx, wy] of [[-3, 1.4], [3, 1.4], [-3, 4], [0, 4], [3, 4]]) {
      const window_ = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.4), glass);
      window_.position.set(wx, wy, 3.52);
      house.add(window_);
    }
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.3), this.material("#5a3a2a"));
    door.position.set(0, 1.1, 3.52);
    house.add(door);
    this.standOn(house, x, z, 5, 3.5);
  }

  // Round, slightly lumpy trees (all in two draws: crowns and trunks).
  addTrees(spots) {
    const THREE = this.THREE;
    const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), this.material(FARM_COLOURS.tree, { flatShading: true }), spots.length);
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.35, 1, 5), this.material(FARM_COLOURS.trunk), spots.length);
    const place = new THREE.Object3D();
    spots.forEach(([x, z], i) => {
      const y = this.groundAt(x, z), size = 2.6 + this.random() * 2.2;
      place.position.set(x, y + 1.2, z); place.scale.set(1, 3, 1); place.rotation.set(0, 0, 0);
      place.updateMatrix(); trunks.setMatrixAt(i, place.matrix);
      place.position.set(x, y + 2.4 + size, z); place.scale.set(size, size * (0.9 + this.random() * 0.3), size);
      place.rotation.y = this.random() * 6;
      place.updateMatrix(); crowns.setMatrixAt(i, place.matrix);
    });
    this.group.add(crowns, trunks);
  }

  // A little red tractor (about 4 m long, made a bit bigger so it shows from far away), facing +x.
  makeTractor() {
    const THREE = this.THREE;
    const tractor = new THREE.Group();
    tractor.rotation.order = "YZX";                         // (turn to face its way first, then tip with the slope)
    const red = this.material(FARM_COLOURS.tractor, { roughness: 0.5 });
    const box = (w, h, d, x, y, material = red) => {
      const part = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      part.position.set(x, y, 0);
      tractor.add(part);
    };
    box(1.9, 1.0, 1.1, 0.7, 1.3);                           // the bonnet (engine)
    box(1.4, 0.6, 1.5, -0.6, 1.1);                          // under the seat
    box(1.3, 1.5, 1.4, -0.7, 2.15, this.material(FARM_COLOURS.glass, { roughness: 0.3 }));   // the cab's windows
    box(1.5, 0.15, 1.6, -0.7, 2.95);                        // the cab's roof
    box(0.12, 0.9, 0.12, 1.2, 2.2, this.material("#333333"));   // the exhaust pipe
    this.wheels = [];
    const tyre = this.material(FARM_COLOURS.tyre), hub = this.material("#e8c33a", { roughness: 0.5 });
    for (const [x, radius, width] of [[-0.75, 0.85, 0.5], [1.15, 0.48, 0.35]]) {
      for (const side of [-1, 1]) {
        const spin = new THREE.Group();
        spin.position.set(x, radius, side * (0.8 + width / 2));
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 14), tyre);
        wheel.rotation.x = Math.PI / 2;
        const middle = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.45, radius * 0.45, width + 0.02, 8), hub);
        middle.rotation.x = Math.PI / 2;
        spin.add(wheel, middle);
        spin.userData.radius = radius;
        tractor.add(spin);
        this.wheels.push(spin);
      }
    }
    tractor.scale.setScalar(1.4);
    this.group.add(tractor);
    return tractor;
  }

  // The tractor's round: a rectangle inside the field with rounded corners, as a list of points.
  loopAround(box, inset) {
    const x0 = box.x0 + inset, x1 = box.x1 - inset, z0 = box.z0 + inset, z1 = box.z1 - inset, r = 4;
    const points = [];
    const corner = (cx, cz, from) => { for (let i = 0; i <= 6; i++) { const a = from + (i / 6) * Math.PI / 2; points.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } };
    corner(x1 - r, z1 - r, 0);                              // (round the field the same way as a clock's hands, seen from above)
    corner(x0 + r, z1 - r, Math.PI / 2);
    corner(x0 + r, z0 + r, Math.PI);
    corner(x1 - r, z0 + r, Math.PI * 1.5);
    points.push(points[0]);
    const lengths = [0];
    for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    return { points, lengths, length: lengths[lengths.length - 1] };
  }

  // Where along the round the tractor is after `distance` metres: { x, z }.
  pointAlong(distance) {
    const { points, lengths, length } = this.path;
    const d = ((distance % length) + length) % length;
    let i = 1;
    while (lengths[i] < d) i++;
    const t = (d - lengths[i - 1]) / (lengths[i] - lengths[i - 1]);
    return { x: points[i - 1][0] + (points[i][0] - points[i - 1][0]) * t, z: points[i - 1][1] + (points[i][1] - points[i - 1][1]) * t };
  }

  // Each frame: the tractor trundles along, turning at the corners and tipping with the hills.
  update(seconds) {
    const speed = this.settings.tractorSpeed ?? 2.5;
    this.travelled += speed * seconds;
    const here = this.pointAlong(this.travelled), ahead = this.pointAlong(this.travelled + 1.5), behind = this.pointAlong(this.travelled - 1.5);
    const t = this.tractor;
    t.position.set(here.x, this.groundAt(here.x, here.z) + 0.25 + 0.03 * Math.sin(this.travelled * 9), here.z);   // (a little bumpy)
    t.rotation.y = Math.atan2(-(ahead.z - behind.z), ahead.x - behind.x);
    t.rotation.z = Math.atan2(this.groundAt(ahead.x, ahead.z) - this.groundAt(behind.x, behind.z), 3);
    for (const wheel of this.wheels) wheel.rotation.z -= (speed * seconds) / (wheel.userData.radius * t.scale.x);
  }
}
