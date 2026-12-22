// building-styles.js — gives the city some variety: each building gets a window style, and now and then a
// shaped top. All chosen at random when the city is built (the same every time, from settings.seed).
//
// Window styles (drawn by the shader in window-material.js; the number is passed to it per building):
//   0 grid      — the classic: a window for each floor and column
//   1 ribbon    — long horizontal strips of glass, like a 1960s office block
//   2 fins      — tall vertical slots between stone fins
//   3 curtain   — almost all glass with thin lines, like a modern tower
// Tops (separate little shapes that sit on the roof and ride up and down with the building):
//   setback     — a smaller block on top (a wedding-cake tower)
//   spire       — a thin point
//   pyramid     — a four-sided pointed roof
//   plant       — a small box of rooftop machinery
// Tops only show once a building is taller than settings.topsAbove (so the low city stays plain, and a
// building "grows" its top as it rises into a skyscraper).

const TOP_KINDS = ["setback", "spire", "pyramid", "plant"];

class BuildingStyles {
  constructor(THREE, settings, lots, group, random) {
    this.THREE = THREE;
    this.settings = settings;
    this.lots = lots;
    const s = settings;

    // pick each building's window style and top
    const weights = s.windowStyleWeights;                 // how common each window style is
    const total = weights.reduce((a, b) => a + b, 0);
    this.windowStyle = new Float32Array(lots.length);
    lots.forEach((lot, i) => {
      let pick = random() * total;
      let style = 0;
      while (style < weights.length - 1 && pick >= weights[style]) { pick -= weights[style]; style++; }
      this.windowStyle[i] = style;
      lot.top = random() < s.topChance ? TOP_KINDS[Math.floor(random() * TOP_KINDS.length)] : null;
    });

    // one instanced shape per kind of top (each drawn many times)
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const spire = new THREE.ConeGeometry(0.5, 1, 8).translate(0, 0.5, 0);
    const pyramid = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0);
    const shapes = { setback: box, spire, pyramid, plant: box.clone() };
    const plain = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.8 });
    this.tops = {};
    for (const kind of TOP_KINDS) {
      const which = [];
      lots.forEach((lot, i) => { if (lot.top === kind) which.push(i); });
      const mesh = new THREE.InstancedMesh(shapes[kind], plain, Math.max(1, which.length));
      mesh.count = which.length;
      mesh.castShadow = s.shadows;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      which.forEach((lotIndex, slot) => { lots[lotIndex].topSlot = slot; });
      group.add(mesh);
      this.tops[kind] = mesh;
    }
    this.matrix = new THREE.Matrix4();
    this.position = new THREE.Vector3();
    this.turn = new THREE.Quaternion();
    this.size = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
    lots.forEach((lot) => this.placeTop(lot));
  }

  // The window style number for the shader: added to the buildings' shape as a per-building value.
  addTo(geometry) {
    geometry.setAttribute("aWindowStyle", new this.THREE.InstancedBufferAttribute(this.windowStyle, 1));
  }

  // Puts a building's top on its roof (sized to the building), or hides it while the building is low.
  placeTop(lot) {
    if (!lot.top) return;
    const s = this.settings;
    const mesh = this.tops[lot.top];
    const small = Math.min(lot.w, lot.d);
    let w = 0, d = 0, h = 0;
    if (lot.height > s.topsAbove) {
      if (lot.top === "setback") { w = lot.w * 0.62; d = lot.d * 0.62; h = lot.height * 0.14; }
      else if (lot.top === "spire") { w = d = small * 0.14; h = lot.height * 0.3; }
      else if (lot.top === "pyramid") { w = lot.w; d = lot.d; h = small * 0.7; }
      else if (lot.top === "plant") { w = lot.w * 0.35; d = lot.d * 0.3; h = small * 0.25; }
    }
    this.position.set(lot.x, 0.02 + lot.height, lot.z);
    this.turn.setFromAxisAngle(this.up, lot.turn);
    this.size.set(Math.max(w, 1e-4), Math.max(h, 1e-4), Math.max(d, 1e-4));
    this.matrix.compose(this.position, this.turn, this.size);
    mesh.setMatrixAt(lot.topSlot, this.matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }
}
