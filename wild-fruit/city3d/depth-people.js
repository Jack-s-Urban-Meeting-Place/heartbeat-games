// depth-people.js — people measured by the Orbbec Astra 2 depth camera, through the depth helper
// (depth-bridge/, a small Python program; start it with depth-bridge/start-depth-helper.bat).
//
// The depth camera MEASURES how far away everything is, so no guessing is needed:
//   - where each person stands on the floor, in metres,
//   - how high their top is above the floor (their height, or more with their arms raised),
//   - where the floor is and how the camera is tilted (so the 3D city lies on the real floor).
// The helper also keeps ids for people as they move about, so each keeps their own tower colour.
//
// It never sees a picture: only these numbers and a tiny "who's where" map (for the setup view).

class DepthPeople {
  // Connects to the helper. Resolves to a DepthPeople, or null if the helper isn't running.
  static connect(url, timeoutMs, THREE, citySettings) {
    return new Promise((resolve) => {
      let socket;
      try { socket = new WebSocket(url); } catch (error) { resolve(null); return; }
      socket.binaryType = "arraybuffer";
      const timer = setTimeout(() => { socket.close(); resolve(null); }, timeoutMs);
      socket.onopen = () => { clearTimeout(timer); resolve(new DepthPeople(socket, THREE, citySettings)); };
      socket.onerror = () => { clearTimeout(timer); resolve(null); };
    });
  }

  constructor(socket, THREE, citySettings) {
    this.socket = socket;
    this.settings = citySettings;
    this.tints = citySettings.tints.map((hex) => new THREE.Color(hex));
    this.latest = null;              // { info, labels } from the helper
    this.closed = false;
    this.people = new Map();         // id → { x, z, height, firstX, firstZ, walked, missingFor }
    this.lastConfirm = 0;
    this.outlines = null;            // each person's outline (worked out once per message): label → tops
    this.outlinesFrom = null;
    socket.onmessage = (event) => this.receive(event.data);
    socket.onclose = () => { this.closed = true; };
  }

  // One message: [4 bytes: JSON length][JSON][the "who's where" map] (see depth-bridge/depth_bridge.py).
  receive(data) {
    const textLength = new DataView(data).getUint32(0, true);
    const info = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, textLength)));
    this.latest = { info, labels: new Uint8Array(data, 4 + textLength, info.labelWidth * info.labelHeight) };
    // Ready for the next one: the helper only sends when asked, always its newest, so nothing piles up.
    if (this.socket.readyState === 1) this.socket.send(JSON.stringify({ next: true }));
  }

  // The real floor, once the helper has found it: { down, cameraHeight, fovDegrees } (down: camera directions).
  floor(mirror) {
    const info = this.latest && this.latest.info;
    if (!info || !info.floorDown || !info.cameraHeight) return null;
    let [dx, dy, dz] = info.floorDown;
    if (this.settings.levelHorizon) {
      // Keep the tilt but drop any sideways lean, so the city's horizon is level on screen even if the camera
      // is mounted a little crooked. (People's floor spots don't depend on it: the helper measures them on the floor.)
      dy = Math.hypot(dx, dy);
      dx = 0;
    }
    // the city is shown like a mirror, so a camera rolled to the right looks rolled to the left
    return { down: [mirror ? -dx : dx, dy, dz], cameraHeight: info.cameraHeight, fovDegrees: info.fovDegrees || 75 };
  }

  // People for the city: [{ x, z, height, tint, id }] in city directions (x right as shown, forward = -z).
  update(mirror, seconds) {
    const s = this.settings;
    const found = this.latest ? this.latest.info.people : [];
    const seen = new Set();
    for (const p of found) {
      const x = mirror ? -p.floor[0] : p.floor[0];
      const z = -p.floor[1];
      let person = this.people.get(p.id);
      if (!person) {
        person = { id: p.id, x, z, height: p.top, firstX: x, firstZ: z, walked: false, missingFor: 0, seenFor: 0 };
        this.people.set(p.id, person);
      }
      person.x = x;                  // (the helper already smooths positions)
      person.z = z;
      person.height += (p.top - person.height) * s.depthHeightSmoothing;
      person.missingFor = 0;
      person.width = p.width;                         // (how much floor it covers: side to side, front to back)
      person.deep = p.deep;
      person.seenFor += seconds;
      // Walked = moved clearly away from where they were first seen. Far away the readings jiggle more, so the
      // move needed grows with distance; and a blip (seen only a moment) doesn't count.
      const needed = s.depthWalkedDistance * Math.max(1, p.floor[1] / 3);
      if (person.seenFor > 1.5 && Math.hypot(x - person.firstX, z - person.firstZ) > needed) person.walked = true;
      person.outline = this.outlineOf(p.label, mirror);
      person.along = p.floor[1];
      seen.add(p.id);
    }
    for (const [id, person] of this.people) {
      if (seen.has(id)) continue;
      person.missingFor += seconds;
      if (person.missingFor > 1) this.people.delete(id);
    }
    if (s.confirmWalkers !== false) this.confirmWalkers();   // (games where standing still should fade out turn this off)
    return [...this.people.values()]
      .filter((person) => person.missingFor < 0.3)
      .map((person) => ({ ...person, tint: this.tints[person.id % this.tints.length] }));
  }

  // A person's outline as the camera sees it (like their reflection): for each column across the picture, how
  // far down their top edge is (0 = top of the picture, 1 = bottom; 2 = they're not in that column). In the
  // city's left-right order (mirrored if the city is). The city raises buildings up to this outline.
  outlineOf(label, mirror) {
    const { info, labels } = this.latest;
    if (this.outlinesFrom !== this.latest) {           // (new map: work out every person's tops once)
      this.outlinesFrom = this.latest;
      this.outlines = {};
      const w = info.labelWidth, h = info.labelHeight;
      for (let row = h - 1; row >= 0; row--) {         // bottom to top, so each column ends with its topmost spot
        for (let col = 0; col < w; col++) {
          const l = labels[row * w + col];
          if (!l) continue;
          const tops = this.outlines[l] || (this.outlines[l] = new Float32Array(w).fill(2));
          tops[col] = row / h;
        }
      }
    }
    const tops = this.outlines[label];
    if (!tops) return null;
    return mirror ? tops.slice().reverse() : tops;
  }

  // The helper slowly learns anything that stays still as "furniture" and stops reporting it. People who have
  // walked about are real people, so we tell the helper never to learn them, even when they stand still a while.
  // (Furniture never walks, so it still gets learned.)
  confirmWalkers() {
    const now = performance.now();
    if (now - this.lastConfirm < 400 || this.socket.readyState !== 1) return;
    this.lastConfirm = now;
    const ids = [...this.people.values()].filter((p) => p.walked).map((p) => p.id);
    this.socket.send(JSON.stringify({ confirmed: ids }));
  }

  // Tell the helper these people are real (e.g. a skeleton was found on them), so it never learns them as furniture
  // however still they stand. (It forgets after a second, so call this at least twice a second.)
  confirm(ids) {
    if (this.socket.readyState === 1) this.socket.send(JSON.stringify({ confirmed: ids }));
  }

  get status() {
    if (this.closed) return "The depth camera helper stopped.";
    if (!this.latest) return "Waiting for the depth camera…";
    if (!this.latest.info.cameraHeight) return "Depth camera: looking for the floor…";
    return `Depth camera: ${this.latest.info.fps} pictures a second, camera ${this.latest.info.cameraHeight} m up`;
  }

  // For the setup view: paints the "who's where" map (each person in their tower colour) into a canvas area.
  paintMap(ctx, x, y, width, height, mirror) {
    if (!this.latest) return;
    const { info, labels } = this.latest;
    const image = new ImageData(info.labelWidth, info.labelHeight);
    const colourOf = {};
    for (const p of info.people) {
      const c = this.tints[p.id % this.tints.length];
      colourOf[p.label] = [c.r * 255, c.g * 255, c.b * 255];
    }
    for (let i = 0; i < labels.length; i++) {
      const c = colourOf[labels[i]];
      const o = i * 4;
      if (c) { image.data[o] = c[0]; image.data[o + 1] = c[1]; image.data[o + 2] = c[2]; image.data[o + 3] = 255; }
      else { image.data[o] = 16; image.data[o + 1] = 20; image.data[o + 2] = 24; image.data[o + 3] = 255; }
    }
    const small = document.createElement("canvas");
    small.width = info.labelWidth;
    small.height = info.labelHeight;
    small.getContext("2d").putImageData(image, 0, 0);
    ctx.save();
    if (mirror) { ctx.translate(x * 2 + width, 0); ctx.scale(-1, 1); }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(small, x, y, width, height);
    ctx.restore();
  }
}
