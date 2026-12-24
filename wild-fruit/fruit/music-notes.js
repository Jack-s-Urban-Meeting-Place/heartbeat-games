// music-notes.js — little music notes (♪ ♫) that float up out of a singing fruit's mouth, sway, and fade away.
// They live in their own small scene, drawn last, on top of everything (so notes rising into the sky band still
// show; see finish-pass.js drawOnTop).

class MusicNotes {
  constructor(THREE, settings) {
    this.THREE = THREE;
    this.settings = settings;
    this.scene = new THREE.Scene();
    this.notes = [];
    this.random = makeRandom(settings.seed + 77);
    // the note pictures, drawn once: white notes with a dark edge, tinted per note
    this.pictures = ["♪", "♫", "♬"].map((symbol) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 96;
      const ctx = canvas.getContext("2d");
      ctx.font = "bold 76px serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 7;
      ctx.strokeStyle = "rgba(40,30,60,0.85)";
      ctx.strokeText(symbol, 48, 52);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(symbol, 48, 52);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      return texture;
    });
    this.colours = ["#ffd84d", "#ff8fc8", "#8fd4ff", "#b6ff8f", "#ffffff"].map((c) => new THREE.Color(c));
    this.timers = new WeakMap();                        // singer → seconds until their next note (a WeakMap forgets fruit that
                                                        // have gone: a Map kept every fruit that ever sang, about 1 MB each)
  }

  // A singer (a fruit character) sings this frame: now and then a note comes out of its mouth.
  // small (optional): how big the notes are compared with normal ones (a singing rock's are tiny).
  sing(character, seconds, small = 1) {
    const next = (this.timers.get(character) ?? 0) - seconds;
    if (next > 0) { this.timers.set(character, next); return; }
    this.timers.set(character, this.settings.noteEverySeconds * (0.7 + this.random() * 0.6));
    const material = new this.THREE.SpriteMaterial({
      map: this.pictures[Math.floor(this.random() * this.pictures.length)],
      color: this.colours[Math.floor(this.random() * this.colours.length)],
      transparent: true, depthWrite: false
    });
    const note = new this.THREE.Sprite(material);
    const size = this.settings.noteSize * character.group.scale.x / 1.6 * small;
    note.scale.setScalar(size);
    note.position.copy(character.mouthPosition());
    note.userData = { age: 0, size, start: note.position.clone(), drift: (this.random() - 0.5) * 0.6, wobble: this.random() * 6, rise: 0.4 + 0.6 * small };
    this.scene.add(note);
    this.notes.push(note);
  }

  // Each frame: notes rise, sway side to side, grow a little, then fade out.
  update(seconds) {
    for (const note of this.notes) {
      const d = note.userData;
      d.age += seconds;
      const t = d.age / this.settings.noteSeconds;
      note.position.set(d.start.x + (d.drift * t + Math.sin(d.age * 3 + d.wobble) * 0.08) * d.rise,
                        d.start.y + (0.15 + t * 0.9) * d.rise, d.start.z + 0.05);
      note.scale.setScalar(d.size * (0.6 + 0.6 * Math.min(1, t * 3)));
      note.material.opacity = Math.min(1, t * 6) * (1 - Math.max(0, (t - 0.6) / 0.4));
      note.material.rotation = Math.sin(d.age * 2 + d.wobble) * 0.3;
    }
    this.notes = this.notes.filter((note) => {
      if (note.userData.age < this.settings.noteSeconds) return true;
      this.scene.remove(note);
      note.material.dispose();
      return false;
    });
  }
}
