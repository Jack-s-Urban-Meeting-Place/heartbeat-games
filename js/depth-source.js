// ============================================================================
// depth-source.js: camera mode with the Orbbec Astra 2's depth (through the depth helper)
// ----------------------------------------------------------------------------
// Two parts work together (since 2.35.4):
//   - Chrome reads the Astra's COLOUR camera and finds the skeletons in it, exactly as with the colour camera alone
//     (camera-mode.js). That's the quickest way: the players' moves show without delay.
//   - The depth helper (tools/depth-bridge/, a small Python program) reads the Astra's DEPTH camera. It finds the
//     people in the play zone, gives each an id that stays the same while they move about, and sends a small
//     "who's where" map lined up with the colour picture: each person's spots hold their label number.
// Here they meet (assign()). For each skeleton:
//   - who is it? The depth person under its chest and hips. Their id travels with it (trackId), so Player 1 and
//     Player 2 are kept by depth, even when they cross or overlap.
//   - a skeleton with nobody under it is outside the play zone (at the side, walking past behind): it's left out.
//   - a joint that lands on someone NEARER the camera is hidden behind them: marked unseen, so it can't steer.
// The map is a frame or so older than the colour picture: fine, as who-is-where changes slowly.
// (2.32-2.35.3 sent the colour picture through the helper too, or found the skeletons there: each way was slower.)
// ============================================================================

HG.DepthSource = class {
  // Connects to the helper. Resolves to a DepthSource, or null if the helper isn't running.
  static connect(url, timeoutMs) {
    return new Promise((resolve) => {
      let socket;
      try { socket = new WebSocket(url); } catch (e) { resolve(null); return; }
      socket.binaryType = "arraybuffer";
      const timer = setTimeout(() => { socket.close(); resolve(null); }, timeoutMs);
      socket.onopen = () => { clearTimeout(timer); resolve(new HG.DepthSource(socket)); };
      socket.onerror = () => { clearTimeout(timer); resolve(null); };
    });
  }

  constructor(socket) {
    this.socket = socket;
    this.latest = null;            // { info, labels }
    this.closed = false;
    this.confirmed = "";
    socket.onmessage = (event) => this.receive(event.data);
    socket.onclose = () => { this.closed = true; };
  }

  // Resolves once the depth camera is running (its first map has arrived), or after timeoutMs.
  ready(timeoutMs) {
    const until = performance.now() + timeoutMs;
    return new Promise((resolve) => {
      const check = () => (this.latest || this.closed || performance.now() > until) ? resolve(!!this.latest) : setTimeout(check, 100);
      check();
    });
  }

  // One message: [JSON length][JSON][the map] (see tools/depth-bridge/depth_bridge.py).
  receive(data) {
    const textLength = new DataView(data).getUint32(0, true);
    const info = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, textLength)));
    this.latest = { info, labels: new Uint8Array(data, 4 + textLength, info.labelWidth * info.labelHeight) };
    // Ready for the next one: the helper only sends when asked, always its newest, so nothing piles up on the way.
    if (this.socket.readyState === 1) this.socket.send(JSON.stringify({ next: true }));
  }

  get status() {
    if (this.closed) return "The depth camera stopped. Trying again… (staff: Ctrl + Alt + Shift + R)";
    if (!this.latest) return "Waiting for the depth camera…";
    return this.latest.info.cameraHeight ? "" : "Depth camera: looking for the floor…";
  }

  // How old the newest map is now (from the depth picture reaching the computer): shown with showDelay.
  get age() { return this.latest ? Date.now() - this.latest.info.captured * 1000 : null; }

  // The label number at a point (x, y from 0 to 1 across and down the picture): 0 = nobody.
  labelAt(x, y) {
    const { info, labels } = this.latest;
    const col = Math.floor(x * info.labelWidth), row = Math.floor(y * info.labelHeight);
    if (col < 0 || row < 0 || col >= info.labelWidth || row >= info.labelHeight) return 0;
    return labels[row * info.labelWidth + col];
  }

  // Gives each skeleton (from the colour picture) its depth person: see the top of this file. Returns the bodies to use.
  assign(bodies) {
    if (!this.latest) return bodies;
    const people = new Map(this.latest.info.people.map((p) => [p.label, p]));
    const zoneKnown = !!this.latest.info.cameraHeight;
    const torso = [11, 12, 23, 24];                                  // shoulders and hips
    const found = bodies.map((points) => {
      const votes = new Map();
      const vote = (x, y) => { const l = this.labelAt(x, y); if (l && people.has(l)) votes.set(l, (votes.get(l) || 0) + 1); };
      for (const i of torso) if (points[i].v > 0.3) vote(points[i].x, points[i].y);
      const [a, b, c, d] = torso.map((i) => points[i]);          // (and the middle of the chest and of the belly)
      vote((a.x + b.x) / 2, (a.y + b.y) / 2); vote((a.x + b.x + c.x + d.x) / 4, (a.y + b.y + c.y + d.y) / 4);
      let best = 0, most = 0;
      for (const [l, n] of votes) if (n > most) { best = l; most = n; }
      return { points, label: best, votes: most };
    });
    // Two skeletons on one depth person (two people touching, side by side): the id goes to the surer one.
    const owner = new Map();
    for (const f of found) if (f.label && (!owner.has(f.label) || owner.get(f.label).votes < f.votes)) owner.set(f.label, f);
    const kept = [];
    for (const f of found) {
      if (!f.label && zoneKnown) continue;                           // (outside the play zone: left out)
      const me = people.get(f.label);
      f.points.trackId = f.label && owner.get(f.label) === f ? me.id : null;
      if (me) for (const p of f.points) {                            // joints hidden behind someone nearer: unseen
        const l = this.labelAt(p.x, p.y), other = l && l !== f.label && people.get(l);
        if (other && other.depth < me.depth) p.v = 0;
      }
      kept.push(f.points);
    }
    // The ids with a skeleton are people for sure: the helper never learns them as furniture. (It forgets after a
    // second, so they're sent again often: on any change, and at least twice a second.)
    const ids = kept.map((p) => p.trackId).filter((id) => id != null).sort().join(",");
    const now = performance.now();
    if ((ids !== this.confirmed || now - (this.sentAt || 0) > 500) && this.socket.readyState === 1) {
      this.confirmed = ids; this.sentAt = now;
      this.socket.send(JSON.stringify({ confirmed: ids ? ids.split(",").map(Number) : [] }));
    }
    return kept;
  }
};
