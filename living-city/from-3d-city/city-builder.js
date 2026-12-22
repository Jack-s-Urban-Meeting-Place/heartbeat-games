// city-builder.js — builds the low white city on the floor and makes buildings
// grow into skyscrapers when a person stands on them (and shrink back after).
// The city is either a REAL map (settings.map, e.g. downtown Boise from OpenStreetMap: see map-layout.js)
// or, with no map, a made-up grid of blocks.
//
// Every building is one box in a single "InstancedMesh": one shape drawn
// thousands of times, each with its own position, size and tint. That's what
// keeps it smooth on a big screen.

class City {
  constructor(THREE, parentScene, settings) {
    this.THREE = THREE;
    this.settings = settings;
    // Everything the city adds goes in one group, so the whole city can be taken away and rebuilt
    // (the city is rebuilt at a new scale once the depth camera has measured the floor).
    this.group = new THREE.Group();
    this.parentScene = parentScene;
    parentScene.add(this.group);
    const scene = this.group;
    this.lots = [];   // one entry per building: where it is and how tall it is now
    const random = makeRandom(settings.seed);
    this.random = random;

    // Boxes grow upwards from the ground, so move the shape's bottom to 0.
    const box = new THREE.BoxGeometry(1, 1, 1);
    box.translate(0, 0.5, 0);

    const map = settings.map && window.CITY_MAPS && window.CITY_MAPS[settings.map];
    if (map) {
      this.buildFromMap(THREE, scene, map, box, random);
      return;
    }
    if (settings.map) console.warn(`Map "${settings.map}" not found: using a made-up city.`);
    this.credit = "";

    const curbs = [];
    const parks = [];
    const trees = [];
    const pitch = settings.blockSize + settings.roadWidth;
    const halfWidth = settings.cityWidth / 2;

    for (let x = -halfWidth; x <= halfWidth; x += pitch) {
      for (let distance = settings.cityStart + pitch / 2; distance <= settings.cityDepth; distance += pitch) {
        const z = -distance;
        curbs.push({ x, z });
        if (random() < settings.parkChance) {
          parks.push({ x, z });
          for (let t = 0; t < 5; t++) {
            trees.push({ x: x + (random() - 0.5) * 0.5, z: z + (random() - 0.5) * 0.5, r: 0.05 + random() * 0.04 });
          }
          continue;
        }
        const downtown = distance > settings.backdropFrom;
        const split = 1 + Math.floor(random() * 3);       // 1, 2 or 3 buildings across
        const lotSize = (settings.blockSize - 0.04) / split;
        for (let i = 0; i < split; i++) {
          for (let j = 0; j < split; j++) {
            const base = downtown && random() < 0.45
              ? settings.backdropMin + random() * (settings.backdropMax - settings.backdropMin)
              : settings.lowMin + random() * (settings.lowMax - settings.lowMin);
            this.lots.push({
              x: x - settings.blockSize / 2 + 0.02 + lotSize * (i + 0.5),
              z: z - settings.blockSize / 2 + 0.02 + lotSize * (j + 0.5),
              w: 0, d: 0, turn: 0,
              size: lotSize * (0.72 + random() * 0.2),
              base,                 // resting height
              height: base,         // current height
              speed: 0,             // current growing speed (for the springy motion)
              heightRandom: 0.75 + random() * 0.25,
              tint: new THREE.Color(1, 1, 1),
              tintTarget: new THREE.Color(1, 1, 1),
              tintAmount: 0
            });
          }
        }
      }
    }

    for (const lot of this.lots) lot.w = lot.d = lot.size;
    this.addBuildings(THREE, scene, box);

    // --- white curb slabs under each block, park lawns and round trees ---
    const plain = new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.9 });
    scene.add(this.makeStatic(box, plain, curbs, (b) => [b.x, 0, b.z, settings.blockSize, 0.02, settings.blockSize]));
    const lawn = new THREE.MeshStandardMaterial({ color: 0xa9c99a, roughness: 1 });
    scene.add(this.makeStatic(box, lawn, parks, (b) => [b.x, 0.02, b.z, settings.blockSize - 0.06, 0.008, settings.blockSize - 0.06]));
    this.addTrees(THREE, scene, trees);
  }

  // A real map: buildings, streets, parks, water and trees from map-layout.js.
  buildFromMap(THREE, scene, map, box, random) {
    const s = this.settings;
    const layout = makeMapLayout(THREE, map, s, random);
    this.lots = layout.lots;
    this.credit = map.credit;
    this.addBuildings(THREE, scene, box);
    const flat = (shapes, colour, y) => {
      const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shapes), new THREE.MeshStandardMaterial({ color: colour, roughness: 1, side: THREE.DoubleSide }));
      mesh.rotation.x = -Math.PI / 2;            // lay the flat sheet down on the floor
      mesh.position.y = y;
      mesh.receiveShadow = s.shadows;
      return mesh;
    };
    const streets = new THREE.Mesh(layout.roads, new THREE.MeshStandardMaterial({ color: s.mapStreetColor, roughness: 1, side: THREE.DoubleSide }));
    streets.receiveShadow = s.shadows;
    scene.add(streets);
    if (layout.parkShapes.length) scene.add(flat(layout.parkShapes, 0xa9c99a, 0.002));
    if (layout.waterShapes.length) scene.add(flat(layout.waterShapes, s.mapWaterColor, 0.003));
    this.addTrees(THREE, scene, layout.trees);
  }

  addTrees(THREE, scene, trees) {
    const sphere = new THREE.IcosahedronGeometry(1, 2);
    const leaves = new THREE.MeshStandardMaterial({ color: 0x9cc78c, roughness: 0.9 });
    scene.add(this.makeStatic(sphere, leaves, trees, (t) => [t.x, 0.03 + t.r, t.z, t.r, t.r, t.r]));
  }

  addBuildings(THREE, scene, box) {
    const settings = this.settings;
    // --- buildings ---
    // window styles and rooftop shapes (building-styles.js); the buildings get their own copy of the box shape,
    // as it carries each building's window style
    this.styles = new BuildingStyles(THREE, settings, this.lots, scene, this.random);
    const buildingBox = box.clone();
    this.styles.addTo(buildingBox);
    this.buildings = new THREE.InstancedMesh(buildingBox, makeWindowMaterial(THREE, settings), this.lots.length);
    this.buildings.castShadow = settings.shadows;
    this.buildings.receiveShadow = settings.shadows;
    this.buildings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.matrix = new THREE.Matrix4();
    this.white = new THREE.Color(1, 1, 1);
    this.lots.forEach((lot, i) => this.buildings.setColorAt(i, this.white));
    this.position = new THREE.Vector3();
    this.turn = new THREE.Quaternion();
    this.size = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
    this.lots.forEach((lot, i) => this.placeBuilding(lot, i));
    this.buildings.instanceMatrix.needsUpdate = true;
    scene.add(this.buildings);
  }

  // Takes the whole city out of the 3D scene and frees its memory on the graphics card.
  dispose() {
    this.parentScene.remove(this.group);
    this.group.traverse((thing) => {
      if (thing.geometry) thing.geometry.dispose();
      if (thing.material) thing.material.dispose();
    });
  }

  makeStatic(geometry, material, items, place) {
    const mesh = new this.THREE.InstancedMesh(geometry, material, Math.max(1, items.length));
    mesh.count = items.length;
    items.forEach((item, i) => {
      const [x, y, z, sx, sy, sz] = place(item);
      this.matrix.makeScale(sx, sy, sz).setPosition(x, y, z);
      mesh.setMatrixAt(i, this.matrix);
    });
    mesh.castShadow = this.settings.shadows;
    mesh.receiveShadow = this.settings.shadows;
    return mesh;
  }

  // Where each building shows up in the camera's picture (needed to build a person's outline out of buildings).
  // Called whenever the camera's view is set or changes. mapper: the FloorMapper; aspect: picture height ÷ width.
  setView(mapper, aspect) {
    this.mapper = mapper;
    this.pictureAspect = aspect;
    for (const lot of this.lots) {
      const spot = mapper.pictureSpot(lot.x, lot.z, aspect);
      lot.u = spot ? spot.u : -1;              // across the picture (0→1); -1: not in view
      lot.along = -lot.z;                      // distance straight ahead along the floor (like the depth helper's)
    }
  }

  // How tall this building must be for its top to reach the person's outline (or 0 if it's not part of them).
  // Only buildings on a thin strip of floor where the person stands take part: together their rooftops draw
  // the person's shape, like a reflection made of buildings.
  outlineHeight(lot, person) {
    const s = this.settings;
    if (!this.mapper || lot.u < 0 || lot.u > 1) return 0;
    if (Math.abs(lot.along - person.along) > s.outlineDepth / 2) return 0;
    const top = person.outline[Math.min(person.outline.length - 1, Math.floor(lot.u * person.outline.length))];
    if (top > 1) return 0;
    return Math.max(0, this.mapper.heightAt({ x: lot.x, z: lot.z }, lot.u, top, this.pictureAspect));
  }

  // people: [{ x, z, height, tint (THREE.Color), outline?, along? }] — where each person stands on the floor.
  // With an outline (from the depth camera), buildings rise to the person's shape; without one, a cluster of
  // towers rises around their feet.
  update(people, seconds) {
    const s = this.settings;
    const fade = Math.min(1, seconds / s.tintFadeSeconds);
    let moved = false;
    let recoloured = false;
    this.lots.forEach((lot, i) => {
      // 1. How tall should this building want to be?
      let target = lot.base;
      let raisedBy = null;
      for (const person of people) {
        if (person.outline && this.settings.buildOutline) {
          const tower = this.outlineHeight(lot, person);
          if (tower > target) { target = tower; raisedBy = person; }
          continue;
        }
        const distance = Math.hypot(lot.x - person.x, lot.z - person.z);
        if (distance < s.raiseRadius) {
          // tallest in the middle, a bit shorter at the edge, each building slightly different
          const tower = person.height * s.towerScale * lot.heightRandom * (1 - 0.35 * (distance / s.raiseRadius));
          if (tower > target) { target = tower; raisedBy = person; }
        } else if (distance < s.swellRadius) {
          const swell = lot.base + person.height * 0.25 * (1 - (distance - s.raiseRadius) / (s.swellRadius - s.raiseRadius));
          if (swell > target) target = swell;
        }
      }

      // 2. Spring towards it: speed up, overshoot a little, settle. (A building that's at rest is skipped:
      //    with tens of thousands of buildings, only redrawing the moving ones keeps it smooth.)
      if (Math.abs(lot.speed) > 1e-5 || Math.abs(target - lot.height) > 1e-4) {
        lot.speed = (lot.speed + (target - lot.height) * s.springStrength) * s.springDamping;
        lot.height = Math.max(0.01, lot.height + lot.speed);
        this.placeBuilding(lot, i);
        this.styles.placeTop(lot);
        moved = true;
      }

      // 3. Colour: take on the person's tint while raised, fade back to white afterwards.
      if (raisedBy) {
        lot.tintTarget.copy(raisedBy.tint);
        lot.tintAmount = Math.min(1, lot.tintAmount + 0.08);
      } else {
        lot.tintAmount = Math.max(0, lot.tintAmount - fade);
      }
      if (lot.tintAmount > 0 || lot.wasTinted) {
        lot.tint.copy(this.white).lerp(lot.tintTarget, lot.tintAmount);
        this.buildings.setColorAt(i, lot.tint);
        lot.wasTinted = lot.tintAmount > 0;
        recoloured = true;
      }
    });
    if (moved) this.buildings.instanceMatrix.needsUpdate = true;
    if (recoloured) this.buildings.instanceColor.needsUpdate = true;
  }

  placeBuilding(lot, i) {
    this.position.set(lot.x, 0.02, lot.z);
    this.turn.setFromAxisAngle(this.up, lot.turn);
    this.size.set(lot.w, lot.height, lot.d);
    this.matrix.compose(this.position, this.turn, this.size);
    this.buildings.setMatrixAt(i, this.matrix);
  }
}
