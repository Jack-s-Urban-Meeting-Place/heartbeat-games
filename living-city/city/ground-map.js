// ground-map.js: the field seen from above, painted as one picture and laid on the ground: tracks, roads and gardens.
// The grass reads the same picture, and doesn't grow where something is painted.

class GroundMap {
  constructor(THREE, scene, landscape) {
    this.settings = landscape.settings;
    this.size = 16;                                      // metres across; it covers x -8 to 8, z 0 to -16
    this.pixels = 1024;
    this.canvas = document.createElement("canvas");
    this.canvas.width = this.canvas.height = this.pixels;
    this.ctx = this.canvas.getContext("2d");
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;                         // (sharp although it's seen at a slant)
    const material = new THREE.MeshStandardMaterial({ map: this.texture, transparent: true, roughness: 1, depthWrite: false });
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(this.size, this.size).rotateX(-Math.PI / 2).translate(0, 0.006, -this.size / 2), material);
    sheet.receiveShadow = true;
    sheet.layers.set(LAYER_MEADOW);
    scene.add(sheet);
    // shorter grass wherever the picture is painted
    const grass = landscape.grass.material;
    grass.uniforms.uPainted = { value: this.texture };
    grass.vertexShader = "uniform sampler2D uPainted;\n" + grass.vertexShader.replace("float h = aBlade.z;",
      `float h = aBlade.z * (1.0 - 0.96 * smoothstep(0.1, 0.5, texture2D(uPainted, vec2(aBlade.x / ${this.size}.0 + 0.5, -aBlade.y / ${this.size}.0)).a));`);
    grass.needsUpdate = true;
    this.wait = 0;
  }

  x(x) { return (x / this.size + 0.5) * this.pixels; }
  y(z) { return (1 + z / this.size) * this.pixels; }     // (the top of the picture is far away)

  update(rules, seconds) {
    this.wait -= seconds;
    if (this.wait > 0) return;
    this.wait = 0.12;                                    // (8 times a second is plenty)
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.pixels, this.pixels);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (const spot of rules.spots) { this.fields(spot); this.garden(spot); }
    this.lots(rules);                                    // (the city's pavement covers old gardens)
    // (fresh tracks are dark and soon go faint, so everyone can tell their own among everybody else's)
    const { trackSeconds, freshMetres, oldTracks } = rules.s, fade = (q) => (1 - q.age / trackSeconds) * oldTracks;
    for (const trail of rules.trails) this.tracks(trail.points, fade);       // (under the roads: on top they looked like railways)
    for (const p of rules.people.values()) {
      const end = p.trail.length ? p.trail[p.trail.length - 1].along : 0, fresh = (q) => Math.max(0, Math.min(1, 2 - (end - q.along) / freshMetres));
      this.tracks(p.trail, (q) => (1 - q.age / trackSeconds) * (oldTracks + (1 - oldTracks) * fresh(q)));
    }
    for (const road of rules.roads) if (road.worn < 1) this.tracks(road.points, () => Math.min(1, 1 + road.worn * 3));
    // (all the edges first, then all the middles, so crossings join up)
    for (const part of ["edge", "middle", "line"]) for (const road of rules.roads) if (road.worn > 0) this.road(road, part);
    for (const spot of rules.spots) this.places(spot, rules);
    this.texture.needsUpdate = true;
  }

  // The parking places in front of a finished tower: white outlines on dark ground, the taken ones filled with their truck's colour.
  // While one person is there, the empty place beside them blinks, in the colour of whoever is called (white if there's nobody to call).
  places(spot, rules) {
    if (!spot.places || (spot.floors.length >= rules.s.mostFloors && !spot.people.size)) return;
    const ctx = this.ctx, metre = this.pixels / this.size, { wide, long } = CityView.PLACE, w = wide * metre, d = long * metre;
    const blink = spot.people.size === 1 && Math.floor(rules.time * 2.5) % 2, called = rules.people.get(spot.calling);
    spot.places.forEach((id, n) => {
      const at = CityView.place(spot, n), x = this.x(at.x) - w / 2, y = this.y(at.z) - d / 2, p = rules.people.get(id);
      ctx.fillStyle = p ? CityView.truckColour(p.mark) : blink ? (called ? CityView.truckColour(called.mark) : "#ffffff") : "#3f4549";
      ctx.fillRect(x, y, w, d);
      ctx.lineWidth = 0.05 * metre; ctx.strokeStyle = "#ffffff";
      ctx.strokeRect(x, y, w, d);
    });
  }

  // Two dashed lines, one for each side's wheels.
  tracks(points, strength) {
    const n = points.length, ctx = this.ctx, s = this.settings, metre = this.pixels / this.size, half = (s.trackApart / 2) * metre;
    if (n < 2) return;
    // where each side's wheels were, square to the way it was going
    const wheels = points.map((q, i) => {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, long = Math.hypot(dx, dz) || 1;
      return { x: this.x(q.x), y: this.y(q.z), sx: (-dz / long) * half, sy: (dx / long) * half };
    });
    ctx.lineWidth = s.trackWide * metre; ctx.lineCap = "butt";
    ctx.setLineDash([s.trackDash * metre, s.trackGap * metre]);
    let along = points[0].along || 0;
    for (let i = 1; i < n; i++) {
      const a = wheels[i - 1], b = wheels[i];
      ctx.strokeStyle = `rgba(66, 42, 22, ${Math.max(0, Math.min(1, strength(points[i]) * 1.2)).toFixed(2)})`;
      ctx.lineDashOffset = along * metre;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(a.x + a.sx * side, a.y + a.sy * side); ctx.lineTo(b.x + b.sx * side, b.y + b.sy * side);
        ctx.stroke();
      }
      along += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
    }
    ctx.setLineDash([]); ctx.lineDashOffset = 0; ctx.lineCap = "round";
  }

  // worn 0-1: tracks widen into a dirt road; 1-2: it turns grey, with a dashed line down the middle.
  road(road, part) {
    const ctx = this.ctx, worn = road.worn, dirt = Math.min(1, worn), paved = Math.max(0, worn - 1), metre = this.pixels / this.size;
    if (part === "line" && paved < 0.3) return;
    const s = this.settings, wide = (0.12 + (s.dirtWide - 0.12) * dirt + (s.highwayWide - s.dirtWide) * paved) * metre, mix = (a, b) => Math.round(a + (b - a) * paved);
    ctx.beginPath();
    if (road.laid < 1) {                                 // (a road between neighbours, still growing from both ends)
      const some = Math.max(2, Math.round((road.points.length * road.laid) / 2));
      this.curve(road.points.slice(0, some)); this.curve(road.points.slice(-some));
    } else this.curve(road.points);
    if (part === "line") {
      ctx.setLineDash([0.2 * metre, 0.17 * metre]); ctx.lineCap = "butt"; ctx.lineWidth = 0.055 * metre; ctx.strokeStyle = `rgba(255, 244, 205, ${Math.min(1, paved * 1.5)})`;
    } else if (part === "edge") { ctx.lineWidth = wide + 6; ctx.strokeStyle = `rgba(${mix(120, 95)}, ${mix(88, 92)}, ${mix(52, 88)}, ${dirt})`; }
    else { ctx.lineWidth = wide; ctx.strokeStyle = `rgba(${mix(188, 122)}, ${mix(148, 122)}, ${mix(98, 126)}, ${dirt})`; }
    ctx.stroke();
    ctx.setLineDash([]); ctx.lineCap = "round";
  }

  curve(points) {                                        // (smooth through the middles between points)
    const ctx = this.ctx, n = points.length;
    ctx.moveTo(this.x(points[0].x), this.y(points[0].z));
    for (let i = 1; i < n - 1; i++) {
      const a = points[i], b = points[i + 1];
      ctx.quadraticCurveTo(this.x(a.x), this.y(a.z), this.x((a.x + b.x) / 2), this.y((a.z + b.z) / 2));
    }
    ctx.lineTo(this.x(points[n - 1].x), this.y(points[n - 1].z));
  }

  // The land between the spots: vegetable plots, then pavement, joined up into one city.
  lots(rules) {
    const ctx = this.ctx, metre = this.pixels / this.size, side = rules.s.lotSize * metre;
    for (const lot of rules.lots) {
      if (lot.fill < 0.03) continue;
      const x = this.x(lot.x), y = this.y(lot.z), paved = Math.max(0, Math.min(1, (lot.fill - 0.4) / 0.3)), plot = side * 0.86 * Math.min(1, lot.fill * 4);
      if (paved < 1) {
        ctx.fillStyle = "#6b4426"; ctx.fillRect(x - plot / 2, y - plot / 2, plot, plot);
        ctx.fillStyle = ["#7fbf3f", "#d8c23a", "#5f9a35"][lot.id % 3];
        for (let row = 0; row < 4; row++) ctx.fillRect(x - plot * 0.45, y + plot * (row * 0.24 - 0.43), plot * 0.9, plot * 0.13);
      }
      if (paved > 0) {
        ctx.globalAlpha = paved; ctx.fillStyle = "#a9a49a";
        ctx.fillRect(x - side * 0.53, y - side * 0.53, side * 1.06, side * 1.06);
        ctx.globalAlpha = 1;
      }
    }
    for (const spot of rules.spots) {                    // (and round each tower)
      const paved = Math.max(0, Math.min(1, (spot.level - 3) * 3));
      if (!paved) continue;
      ctx.fillStyle = `rgba(169, 164, 154, ${paved})`;
      ctx.beginPath(); ctx.arc(this.x(spot.x), this.y(spot.z), rules.s.spotClear * 1.12 * metre, 0, 7); ctx.fill();
    }
  }

  // Ploughed fields further out (storyboard 3 draws them as crossing lines).
  fields(spot) {
    const ctx = this.ctx, metre = this.pixels / this.size;
    for (const field of spot.fields || []) {
      const grown = CityView.fieldGrown(spot, field), w = field.w * metre * grown, d = field.d * metre * grown;
      if (grown <= 0) continue;
      ctx.save();
      ctx.translate(this.x(field.x), this.y(field.z)); ctx.rotate(-field.turn);
      ctx.globalAlpha = 1 - 0.75 * spot.wild;
      ctx.fillStyle = "#7a5230"; ctx.fillRect(-w / 2, -d / 2, w, d);
      ctx.fillStyle = "#573619";
      for (let i = 0; i < 5; i++) ctx.fillRect(-w / 2, d * (i * 0.2 - 0.42) , w, d * 0.05);
      for (let i = 0; i < 4; i++) ctx.fillRect(w * (i * 0.25 - 0.39), -d / 2, w * 0.03, d);
      ctx.restore();
    }
  }

  // Brown earth with rows of green; left alone, the rows disappear under weeds.
  garden(spot) {
    const ctx = this.ctx, metre = this.pixels / this.size;
    for (const bed of CityView.gardens(spot)) {
      if (bed.grown <= 0) continue;
      const w = bed.w * bed.grown * metre, d = bed.d * bed.grown * metre;
      ctx.save();
      ctx.translate(this.x(bed.x), this.y(bed.z)); ctx.rotate(-bed.turn);
      ctx.globalAlpha = 1 - 0.75 * spot.wild;
      ctx.fillStyle = "#6b4426"; ctx.fillRect(-w / 2, -d / 2, w, d);
      ctx.fillStyle = bed.colour;
      for (let row = 0; row < 4; row++) ctx.fillRect(-w * 0.45, d * ((row - 1.5) * 0.24 - 0.05), w * 0.9, d * 0.1);
      ctx.restore();
    }
    const park = CityView.parking(spot);                 // (the beds by the house turn into a parking lot)
    if (park.grown <= 0) return;
    const w = park.w * metre, d = park.d * metre;
    ctx.save();
    ctx.translate(this.x(park.x), this.y(park.z)); ctx.rotate(-park.turn);
    ctx.globalAlpha = park.grown;
    ctx.fillStyle = "#5f6468"; ctx.fillRect(-w / 2, -d / 2, w, d);
    ctx.fillStyle = "#f4f1e4";
    for (let i = 0; i <= park.places; i++) ctx.fillRect(-w * 0.48 + (w * 0.96 * i) / park.places - 0.012 * metre, -d * 0.46, 0.024 * metre, d * 0.7);
    ctx.restore();
  }
}
