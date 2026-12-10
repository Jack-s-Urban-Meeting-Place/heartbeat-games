// player-tracker.js — keeps track of who is who, and who is playing.
//
// Every frame the pose tracker just says "here are some bodies". This file:
//   - matches each body to the same person as last frame (closest shoulders),
//   - ignores people too far away (walking past in the background),
//   - lets someone JOIN by holding their arms out like a bird for a moment,
//   - gives them Player 1 (left side of the screen) or Player 2 (right side),
//   - frees their spot when they've been gone for a couple of seconds.
// Each player gets a pretend wrist sensor fed from their body's movements.
//
// (Copied from JUMP's Detection Games project, pose/ folder, where it was made and tested for the Heartbeat
// Games' camera mode. Both are MIT-licensed JUMP projects. A fix here may be worth making there too.)

class PlayerTracker {
  constructor(settings) {
    this.settings = settings;
    this.people = [];
    this.nextId = 1;
    this.slots = new Array(settings.maxPlayers).fill(null);   // slots[0] = Player 1's person id
  }

  update(bodies, dt, aspect) {
    const s = this.settings;
    const centreOf = (points) => ({
      x: (points[BODY.leftShoulder].x + points[BODY.rightShoulder].x) / 2,
      y: (points[BODY.leftShoulder].y + points[BODY.rightShoulder].y) / 2
    });

    // 1. Match bodies to people we already know, closest pairs first.
    const centres = bodies.map(centreOf);
    const pairs = [];
    this.people.forEach((person, pi) => centres.forEach((c, bi) => {
      const d = Math.hypot(person.centre.x - c.x, person.centre.y - c.y);
      if (d < s.matchDistance) pairs.push({ pi, bi, d });
    }));
    pairs.sort((a, b) => a.d - b.d);
    const usedPeople = new Set();
    const usedBodies = new Set();
    // (With the depth helper, each body carries the helper's id for that person: match on that first.
    // Someone the helper lost and found again under a new id is matched by position below.)
    bodies.forEach((points, bi) => {
      if (points.trackId == null) return;
      const pi = this.people.findIndex((person) => person.trackId === points.trackId);
      if (pi < 0 || usedPeople.has(pi)) return;
      usedPeople.add(pi);
      usedBodies.add(bi);
      Object.assign(this.people[pi], { points, centre: centres[bi], missing: 0 });
    });
    for (const { pi, bi } of pairs) {
      if (usedPeople.has(pi) || usedBodies.has(bi)) continue;
      usedPeople.add(pi);
      usedBodies.add(bi);
      Object.assign(this.people[pi], { points: bodies[bi], centre: centres[bi], missing: 0, trackId: bodies[bi].trackId ?? this.people[pi].trackId });
    }
    this.people.forEach((person, pi) => { if (!usedPeople.has(pi)) person.missing += dt; });
    bodies.forEach((points, bi) => {
      if (!usedBodies.has(bi)) this.people.push(Object.assign(this.makePerson(points, centres[bi]), { trackId: points.trackId ?? null }));
    });

    // 2. Forget people who have been gone too long (and free their player spot).
    this.people = this.people.filter((person) => {
      if (person.missing <= s.leaveSeconds) return true;
      if (person.slot !== null) this.slots[person.slot] = null;
      return false;
    });

    // 3. Read movements, handle joining, feed pretend sensors.
    for (const person of this.people) {
      if (person.missing === 0) person.controls.update(person.points, dt, aspect);
      person.tooFar = person.controls.shoulderWidth < s.minShoulderWidth;
      if (person.slot === null) {
        const wantsToJoin = !person.tooFar && (person.controls.armsOut || !s.joinWithArmsOut) && person.missing === 0;
        person.joinTime = wantsToJoin ? person.joinTime + dt : Math.max(0, person.joinTime - dt * 2);
        if (person.joinTime >= s.joinSeconds) this.giveSlot(person);
      } else {
        person.samples = person.sensor.makeSamples(person.controls, dt);
      }
    }
    return this.people;
  }

  makePerson(points, centre) {
    return {
      id: this.nextId++,
      points,
      centre,
      missing: 0,
      slot: null,           // 0 = Player 1, 1 = Player 2, null = not playing
      joinTime: 0,
      tooFar: false,
      samples: [],
      controls: new BodyControls(this.settings),
      sensor: new PretendSensor(this.settings)
    };
  }

  // Player 1 is whoever joins on the left of the SCREEN, Player 2 on the right
  // (if their side is taken, they get any free spot).
  giveSlot(person) {
    const screenX = this.settings.mirror ? 1 - person.centre.x : person.centre.x;
    const preferred = this.slots.length > 1 && screenX >= 0.5 ? 1 : 0;
    const free = this.slots[preferred] === null ? preferred : this.slots.indexOf(null);
    if (free === -1) return;
    this.slots[free] = person.id;
    person.slot = free;
    person.joinedAt = performance.now();
  }

  player(slot) {
    const id = this.slots[slot];
    return id === null ? null : this.people.find((p) => p.id === id) || null;
  }
}
