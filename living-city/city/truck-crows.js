// truck-crows.js: crows following the people who are moving (the Heartbeat Games' own crow, ../games/lib/crow.js).
// When someone stops, their crows wheel away; when they set off again, crows come.

class TruckCrows {
  constructor(THREE, scene, settings) {
    window.THREE = THREE;                                // (the crow's files expect the 3D library as a global)
    window.HG = window.HG || {};
    this.ready = ["creature-kit.js", "crow-model.js", "crow.js"].reduce((before, file) => before.then(() => new Promise((done) => {
      const script = document.createElement("script");
      script.src = "../games/lib/" + file;
      script.onload = done;
      script.onerror = () => { console.warn("No crows: couldn't load " + file); done(); };
      document.head.appendChild(script);
    })), Promise.resolve());
    this.scene = scene;
    this.settings = settings;
    this.birds = [];
    this.time = 0;
  }

  update(rules, seconds) {
    if (!window.HG || !HG.Crow) return;
    this.time += seconds;
    const s = this.settings, moving = [...rules.people.values()].filter((p) => p.real && !p.spot);
    const each = Math.min(s.crowsEach, Math.max(1, Math.floor(s.mostCrows / Math.max(1, moving.length))));      // (a fair share)
    for (const p of moving) {
      for (const b of this.birds) if (b.person === p && b.n >= each) b.person = null;
      const has = this.birds.filter((b) => b.person === p).length;
      if (has < each) {
        const free = this.birds.find((b) => !b.person);
        if (free) { free.person = p; free.n = has; }
        else if (this.birds.length < s.mostCrows) this.birds.push(this.fetch(p, has));
      }
    }
    for (const b of this.birds) {
      if (b.person && !moving.includes(b.person)) b.person = null;
      if (b.person) { b.x = b.person.x; b.z = b.person.z; }
      const wide = b.person ? 0.55 : 9, high = b.person ? 1.05 + b.n * 0.25 : 5, ease = Math.min(1, seconds * (b.person ? 1.6 : 0.35));
      b.wide += (wide - b.wide) * ease; b.high += (high - b.high) * ease;
      b.angle += seconds * (2.1 / Math.max(1, b.wide));
      let x = b.x + Math.sin(b.angle + b.n * 2.7) * b.wide, z = b.z + Math.cos(b.angle + b.n * 2.7) * b.wide * 0.8;
      // someone driving along: their crows string out behind them, weaving; someone slow or turning on the spot: they circle
      b.chase += ((b.person ? Math.min(1, b.person.speed / 0.8) : 0) - b.chase) * Math.min(1, seconds * 2);
      if (b.person && b.chase > 0.01) {
        const h = b.person.heading, back = 0.15 + b.n * 0.42, weave = Math.sin(this.time * 1.7 + b.n * 2.2) * 0.3;
        x += (b.x - Math.sin(h) * back + Math.cos(h) * weave - x) * b.chase;
        z += (b.z + Math.cos(h) * back + Math.sin(h) * weave - z) * b.chase;
      }
      const was = b.crow.root.position.clone(), goal = Math.min(1, seconds * 5);
      b.crow.root.position.set(was.x + (x - was.x) * goal, b.high + Math.sin(this.time * 1.3 + b.n) * 0.06, was.z + (z - was.z) * goal);
      const dx = b.crow.root.position.x - was.x, dz = b.crow.root.position.z - was.z;
      if (Math.hypot(dx, dz) > 0.001) b.crow.root.rotation.y = Math.atan2(-dx, -dz);       // (the crow faces -z)
      b.crow.controls.flap = Math.sin(this.time * 0.9 + b.n * 2) > -0.2 ? 0.8 : 0;
      b.crow.controls.bank = -0.35;
      b.crow.update(seconds);
    }
  }

  fetch(person, n) {                                     // (they fly in from the side)
    const crow = new HG.Crow({ style: "none" });
    if (crow.skin && crow.skin.eye) crow.skin.eye.visible = false;     // (too small to see up there, and it costs a draw)
    crow.root.scale.setScalar(this.settings.crowWingspan);
    crow.root.traverse((part) => { part.layers.set(LAYER_ACTORS); part.castShadow = false; part.frustumCulled = false; });
    crow.root.position.set(person.x < 0 ? -5 : 5, 2.5, person.z - 2);
    this.scene.add(crow.root);
    return { crow, person, n, x: person.x, z: person.z, wide: 3, high: 2.5, chase: 0, angle: n * 2 };
  }
}
