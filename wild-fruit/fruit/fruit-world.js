// fruit-world.js — the game's rules. Each person in front of the camera becomes a random fruit that walks
// where they walk. Hold still for a few seconds and your fruit slowly hardens into a rock; move again and it
// pops back out as a different fruit. The room's tables and chairs (things the depth camera sees that don't move)
// are rocks. Each fruit's eyes watch another fruit or a crow until it leaves.
//
// People come in as { id, x, z, height } on the floor (metres, city-style directions: x right, z towards the
// camera). Things come in as { x, z, width, top }.

class FruitWorld {
  constructor(THREE, scene, settings) {
    this.THREE = THREE;
    this.scene = scene;
    this.settings = settings;
    this.players = new Map();     // person id → player
    this.thingRocks = [];         // rocks standing in for tables and chairs
    this.stillShapes = [];        // shapes with no skeleton that stay put (they become rocks after a few seconds)
    this.poofs = [];              // lumps just decided, and new fruit: a puff of smoke there (butterflies.js)
    this.nextLump = 1;
    this.notes = new MusicNotes(THREE, settings);       // music notes from singing fruit
    this.random = makeRandom(settings.seed + 100);
    this.nextSeed = 1;
    this.crows = null;            // the Crows (crows.js), set by the page: fruit like to watch them
  }

  // Which fruit a new person becomes: random, but not one that's already playing if that can be helped.
  // notThis (optional): a fruit it mustn't be (a rock waking up comes out as something new).
  pickFruit(notThis = null) {
    const inUse = new Set([...this.players.values()].map((p) => p.kind));
    const allowed = this.settings.fruits.filter((f) => f !== notThis);
    const free = allowed.filter((f) => !inUse.has(f));
    const choices = free.length ? free : allowed.length ? allowed : this.settings.fruits;
    return choices[Math.floor(this.random() * choices.length)];
  }

  addPlayer(person, kind = this.pickFruit()) {
    const character = new FruitCharacter(this.THREE, kind, this.nextSeed++ * 13 + 5);
    character.group.position.set(person.x, 0, person.z);
    character.group.scale.setScalar(0.001);
    this.scene.add(character.group);   // (character.js puts it on the players' layer)
    const player = {
      id: person.id, kind, character,
      x: person.x, z: person.z, speed: 0, heading: 0,
      height: this.fruitHeight(person.height), size: 0,
      anchorX: person.x, anchorZ: person.z, stillFor: 0, rock: 0,
      missingFor: 0, leaving: false
    };
    this.players.set(person.id, player);
    return player;
  }

  // The depth camera sometimes loses someone for a moment and finds them again under a new id. If a new id turns
  // up right where a player just went missing, or next to the person they were hidden behind, it's the same person: they
  // keep their fruit. (Guessing where they'd have walked to by now was tried, and taken out: it kept people right who
  // pass each other, and mixed up those who meet and turn back.)
  adoptPlayer(person) {
    let best = null, nearest = 0.9;
    for (const [oldId, player] of this.players) {
      if (!(player.missingFor > 0 && player.missingFor < 2) || player.leaving) continue;
      let d = Math.hypot(player.x - person.x, player.z - person.z);
      if (!player.hiddenFor) d = d < 0.9 ? 0 : 9;       // (lost in the open: the first one who was about here)
      else if (this.behind(player.hider, person)) d = Math.min(d, 0.8);
      if (d < nearest) { nearest = d; best = oldId; }
    }
    if (best === null) return null;
    const player = this.players.get(best);
    this.players.delete(best);
    player.id = person.id;
    this.players.set(person.id, player);
    return player;
  }

  // Is this spot behind somebody, as the depth camera sees it (it stands at 0, 0)? Or so close beside them that the camera
  // takes the two for one.
  behind(front, spot) {
    const away = Math.hypot(front.x, front.z) || 1, x = front.x / away, z = front.z / away;        // (the line from the camera to them)
    const past = spot.x * x + spot.z * z - away, aside = Math.abs(spot.x * z - spot.z * x);
    return past > -0.3 && past < 2 && aside < 0.6 * (1 + Math.max(0, past) / away);
  }

  // Somebody has disappeared while another person stands between them and the camera: they haven't left, they're hidden.
  // Their fruit waits for them, as long as that person is in the way (at most hiddenSeconds).
  waitIfHidden(player, seconds) {
    const s = this.settings;
    if (player.leaving || player.missingFor > 1.5) return;
    let hider = null;
    for (const other of this.players.values()) if (other !== player && !other.missingFor && this.behind(other, player)) hider = other;
    if (!hider) return;
    player.hider = hider;                              // (remembered, as they often come out just after that person has walked on)
    player.hiddenFor = (player.hiddenFor || 0) + seconds;
    if (player.hiddenFor < s.hiddenSeconds) player.missingFor = Math.min(player.missingFor, 1);
  }

  // Did this player's arms move clearly since they were last measured? (arms: { "-1": {upper, fore}, "1": ... })
  armsMoved(player, arms) {
    if (!arms) return false;
    const now = [-1, 1].flatMap((side) => (arms[side] ? [arms[side].upper, arms[side].fore] : [null, null]));
    // (legs count too: the angle of each thigh and shin from straight down)
    for (const side of [-1, 1]) {
      const leg = arms.legs && arms.legs[side];
      now.push(leg ? Math.acos(-leg.thigh[1]) * Math.sign(leg.thigh[0] || 1) : null, leg ? Math.acos(-leg.shin[1]) * Math.sign(leg.shin[0] || 1) : null);
    }
    if (!player.armsAnchor) { player.armsAnchor = now; return false; }
    const moved = now.some((angle, i) => angle !== null && player.armsAnchor[i] !== null && Math.abs(turnTo(player.armsAnchor[i], angle)) > this.settings.armsStillDegrees * Math.PI / 180);
    if (moved || now.some((a, i) => (a === null) !== (player.armsAnchor[i] === null))) player.armsAnchor = now;
    return moved;
  }

  fruitHeight(personHeight) {
    const s = this.settings;
    return Math.min(s.maxFruitHeight, Math.max(s.minFruitHeight, (personHeight || 1.6) * s.fruitHeightShare));
  }

  // Each frame. people: [{ id, x, z, height }]; things: [{ x, z, width, top }] (or null to leave rocks as they are);
  // armsById (optional): person id → their arm angles from the skeleton tracker (skeleton-arms.js).
  update(people, things, seconds, armsById = null) {
    const s = this.settings;
    const seen = new Set();
    const noSkeleton = [];                              // shapes the depth camera sees that aren't people
    for (const person of people) {
      seen.add(person.id);
      let player = this.players.get(person.id) || this.adoptPlayer(person);
      if (!player) {
        // A new fruit only for someone the skeleton tracker has seen (when it's running): tables, chairs and other
        // still things never have a skeleton. Once someone is a fruit, it keeps following them even if the skeleton
        // drops out for a moment (turning around, holding still as a rock).
        if (person.hasSkeleton === false) { noSkeleton.push(person); continue; }
        player = this.addPlayer(person);
        this.lumpBecameFruit(person, player);
      }
      player.missingFor = 0;
      player.hiddenFor = 0;
      player.leaving = false;
      player.gesture = player.character.gesture;         // (from its arms: "armsOut", "oneUp", "bothUp" or null)
      player.gestureFor = player.character.gestureFor;
      // follow the person smoothly, and work out how fast and which way they're walking
      const oldX = player.x, oldZ = player.z;
      player.x += (person.x - player.x) * Math.min(1, seconds * 10);
      player.z += (person.z - player.z) * Math.min(1, seconds * 10);
      const step = Math.hypot(player.x - oldX, player.z - oldZ);
      const speedNow = seconds > 0 ? step / seconds : 0;
      player.speed += (speedNow - player.speed) * Math.min(1, seconds * 6);
      if (step > 1e-4) player.heading = Math.atan2(player.x - oldX, player.z - oldZ);
      player.height += (this.fruitHeight(person.height) - player.height) * Math.min(1, seconds * 0.5);

      // holding still? (the camera's readings jiggle more far away, so more sway is allowed there). Moving your
      // arms counts as moving too: you're only "still" when your arms are still as well.
      const allowed = s.stillTolerance * Math.max(1, -player.z / 4);
      const armsMoved = this.armsMoved(player, armsById ? armsById.get(person.id) : null);
      // (holding a gesture isn't "holding still": a pose with your arms up or out never turns you to stone...
      // except singing: sing and hold still, and you become a singing rock, with tiny eyes and tiny notes)
      const gestureKeepsAwake = player.bridge || player.gesture && !(player.gesture === "bothUp" && s.singingRock);
      if (armsMoved || gestureKeepsAwake || Math.hypot(person.x - player.anchorX, person.z - player.anchorZ) > allowed) {
        player.anchorX = person.x; player.anchorZ = person.z; player.stillFor = 0;
      } else {
        player.stillFor += seconds;
      }
    }

    for (const [id, player] of this.players) if (!seen.has(id)) player.missingFor += seconds;
    for (const [id, player] of this.players) {
      if (!seen.has(id)) this.waitIfHidden(player, seconds);      // (only somebody who's seen right now can hide them)
      const gone = player.missingFor > 1.5;
      // a rock stays in the meadow a while after its person has gone; a fruit just shrinks away
      if (gone && player.rock < 0.9) player.leaving = true;
      if (gone && player.missingFor > 15) player.leaving = true;

      // rock or fruit?
      const becomingRock = player.stillFor > s.stillSeconds || (gone && player.rock >= 0.9);
      if (becomingRock) player.rock = Math.min(1, player.rock + seconds / s.rockSeconds);
      else player.rock = Math.max(0, player.rock - seconds / s.wakeSeconds);
      // fully stone: swap in a different fruit inside the rock (both are the same rock now, so nobody sees the
      // swap), and when the person moves, the new fruit comes out
      // (not while it's a singing rock: it comes back out as the same fruit, still singing)
      if (player.rock >= 1 && !player.swapped && s.newFruitFromRock && !player.leaving && player.gesture !== "bothUp") this.swapFruit(player);
      if (player.rock <= 0) player.swapped = false;
      player.rockFor = player.rock >= 1 ? (player.rockFor || 0) + seconds : 0;   // (how long they've been a rock: crows come)

      // pop in with a little bounce; shrink away when leaving
      const targetSize = player.leaving ? 0 : 1;
      player.size += (targetSize - player.size) * Math.min(1, seconds * (player.leaving ? 6 : 4));
      const bounce = player.leaving ? 1 : 1 + 0.12 * Math.sin(Math.min(1, player.size) * Math.PI);
      const c = player.character;
      c.group.position.set(player.x, 0, player.z);
      c.group.scale.setScalar(Math.max(0.001, player.height * player.size * bounce));
      c.update(seconds, { speed: player.rock > 0.05 ? 0 : player.speed, heading: player.heading, rock: player.rock,
                          arms: armsById ? armsById.get(id) : null, lookAt: this.lookTarget(player, seconds) });

      if (player.gesture === "bothUp" && player.rock < 0.05) this.notes.sing(c, seconds);   // (singing!)
      else if (c.rockSing > 0.5) this.notes.sing(c, seconds, s.rockNoteSize ?? 0.5);       // (a singing rock: tiny notes)
      if (player.leaving && player.size < 0.02) {
        this.scene.remove(c.group);
        c.dispose();
        this.players.delete(id);
      }
    }

    // Rocks: the helper's learned furniture, plus shapes with no skeleton that have stayed put a few seconds (a table
    // the helper hasn't learned yet, because people keep moving near it). Pieces of one table become one rock.
    const stillThings = this.updateStillShapes(noSkeleton, seconds);
    this.notes.update(seconds);
    if ((things || stillThings.length) && this.settings.thingRocks) {
      this.updateThingRocks(this.mergeThings([...(things || []), ...stillThings]), seconds);
    }
    for (const rock of this.thingRocks) {
      const gone = rock.missingFor > this.settings.rockKeepSeconds;     // (kept a while through the camera's blinks)
      rock.size += ((gone ? 0 : 1) - rock.size) * Math.min(1, seconds * 1.5);
      rock.mesh.scale.set(rock.width * rock.size, rock.top * rock.size, rock.depth * rock.size);
    }
    this.thingRocks = this.thingRocks.filter((rock) => {
      if (rock.missingFor > this.settings.rockKeepSeconds && rock.size < 0.02) { this.scene.remove(rock.mesh); rock.mesh.geometry.dispose(); return false; }
      return true;
    });
  }

  // Swap a player's fruit for a different one, made with the same rock inside (see FruitCharacter's rockSeed).
  swapFruit(player) {
    const old = player.character;
    const kind = this.pickFruit(player.kind);
    const fresh = new FruitCharacter(this.THREE, kind, this.nextSeed++ * 13 + 5, old.rockSeed);
    fresh.group.position.copy(old.group.position);
    fresh.group.scale.copy(old.group.scale);
    fresh.update(0, { rock: 1 });                       // (already stone, like the old one)
    this.scene.remove(old.group);
    old.dispose();
    this.scene.add(fresh.group);
    player.character = fresh;
    player.kind = kind;
    player.swapped = true;
    player.armsAnchor = null;
    player.watching = null;
  }

  // What a player's fruit is watching: another fruit or a crow, followed for a few seconds (lookEverySeconds), or
  // until it leaves (a fruit shrinks away, a crow flies out of the picture), then something else. Returns a point
  // or null.
  lookTarget(player, seconds) {
    if (!this.settings.lookAround || player.rock > 0.3) { player.watching = null; return null; }
    const w = player.watching;
    const stillHere = w && (w.player ? this.players.has(w.player.id) && !w.player.leaving && w.player.rock < 0.9
                                     : w.crow.state !== "gone" && w.crow.group.position.y < 6 && Math.abs(w.crow.group.position.x) < 9);
    player.watchFor = (player.watchFor || 0) - seconds;
    const bored = stillHere && player.watchFor <= 0;      // (watched it long enough: something else now)
    if (!stillHere || bored) {
      const old = bored ? player.watching : null;
      player.watching = null;
      if (bored) player.lookAgainIn = 0;
      player.lookAgainIn = (player.lookAgainIn || 0) - seconds;
      if (player.lookAgainIn <= 0) {
        player.lookAgainIn = 0.5 + this.random() * 1.5;   // (between things it gazes about for a moment)
        const choices = [];
        for (const other of this.players.values()) if (other !== player && !other.leaving && other.rock < 0.9 && other.size > 0.5) choices.push({ player: other });
        if (this.crows) for (const crow of this.crows.crows) if (crow.state !== "gone" && crow.state !== "off") choices.push({ crow });
        // (something other than what it just watched, if there's anything else)
        const fresh = choices.filter((c) => !old || (c.player || c.crow) !== (old.player || old.crow));
        const pool = fresh.length ? fresh : choices;
        if (pool.length) {
          player.watching = pool[Math.floor(this.random() * pool.length)];
          const [shortest, longest] = this.settings.lookEverySeconds;
          player.watchFor = shortest + this.random() * (longest - shortest);
        }
      }
    }
    const t = player.watching;
    if (!t) return null;
    if (t.crow) return t.crow.group.position;
    // (another fruit: look at its face)
    return new this.THREE.Vector3(t.player.x, t.player.height * 0.62, t.player.z);
  }

  // Shapes with no skeleton (only when skeleton tracking runs): remember each by where it stands; one that stays put
  // for blobToRockSeconds is a thing (a table, a chair, a bag). Returns those as things: [{ x, z, width, deep, top }].
  updateStillShapes(shapes, seconds) {
    for (const old of this.stillShapes) old.seen = false;
    for (const shape of shapes) {
      // (a table's middle wobbles as the camera sees more or less of it: it counts as moved only if it shifts a lot
      // from where it was first seen)
      let match = this.stillShapes.find((old) => !old.seen && Math.hypot(old.x - shape.x, old.z - shape.z) < 0.9);
      if (!match) { match = { x: shape.x, z: shape.z, homeX: shape.x, homeZ: shape.z, since: 0, seenFor: 0, key: this.nextLump++ }; this.stillShapes.push(match); }
      if (Math.hypot(match.homeX - shape.x, match.homeZ - shape.z) > this.settings.stillShapeTolerance) {
        match.since = 0; match.homeX = shape.x; match.homeZ = shape.z;          // (it really moved: start again)
      }
      Object.assign(match, { x: shape.x, z: shape.z, width: shape.width || 0.6, deep: shape.deep || 0.5, top: shape.height,
                             seen: true, missingFor: 0, id: shape.id });
      match.since += seconds;
      match.seenFor += seconds;
      // decided: it stayed put long enough (and is big enough) to be a rock: a poof, and its butterflies fly off
      if (!match.rock && match.since >= this.settings.blobToRockSeconds && match.width >= this.settings.minRockWidth) {
        match.rock = true;
        this.poofs.push({ key: match.key, x: match.x, z: match.z, width: match.width,
                          height: Math.min(match.top || 1, this.settings.maxRockHeight) });
      }
    }
    for (const old of this.stillShapes) if (!old.seen) old.missingFor += seconds;
    this.stillShapes = this.stillShapes.filter((old) => old.missingFor < 3);   // (pieces blink out now and then)
    return this.stillShapes.filter((old) => old.since >= this.settings.blobToRockSeconds);
  }

  // The lumps: shapes with no skeleton the game hasn't decided about yet (not a fruit, not yet a rock), for the
  // butterflies (butterflies.js). sure (0..1): how close it is to being decided: the larger of how long it has
  // stayed put (it becomes a rock at blobToRockSeconds) and how long it has been seen (up to lumpSureShare after
  // lumpSureSeconds: a lump that keeps moving is probably a person the skeleton tracker hasn't caught yet).
  lumps() {
    const s = this.settings;
    if (s.butterflies === false) return [];
    return this.stillShapes.filter((shape) => !shape.rock && shape.missingFor < 1).map((shape) => ({
      key: shape.key, x: shape.x, z: shape.z, height: shape.top || 1.5, width: shape.width,
      sure: Math.max(shape.since / s.blobToRockSeconds, Math.min(1, shape.seenFor / s.lumpSureSeconds) * s.lumpSureShare)
    }));
  }

  // A new fruit: a puff of smoke where it appears, and if it was a lump a moment ago, that lump's butterflies fly off.
  lumpBecameFruit(person, player) {
    let lump = null, nearest = 0.9;                    // (the lump it was: the nearest, within 0.9 m)
    for (const shape of this.stillShapes) {
      const d = Math.hypot(shape.x - person.x, shape.z - person.z);
      if (!shape.rock && d < nearest) { nearest = d; lump = shape; }
    }
    if (lump) this.stillShapes.splice(this.stillShapes.indexOf(lump), 1);
    if (this.poofs.length > 50) this.poofs.shift();     // (if nobody is taking them)
    this.poofs.push({ key: lump ? lump.key : undefined, x: person.x, z: person.z, height: player.height, width: person.width || 0.6 });
  }

  // The poofs asked for since last time (and forget them).
  takePoofs() { const list = this.poofs; this.poofs = []; return list; }

  // Pieces close together are one thing (a table the camera sees in a few pieces): join their outlines.
  mergeThings(things) {
    const merged = [];
    for (const t of things) {
      const box = { x0: t.x - t.width / 2, x1: t.x + t.width / 2, z0: t.z - (t.deep || t.width * 0.8) / 2,
                    z1: t.z + (t.deep || t.width * 0.8) / 2, top: t.top };
      const near = merged.find((m) => box.x0 < m.x1 + 0.25 && box.x1 > m.x0 - 0.25 && box.z0 < m.z1 + 0.25 && box.z1 > m.z0 - 0.25);
      if (near) {
        near.x0 = Math.min(near.x0, box.x0); near.x1 = Math.max(near.x1, box.x1);
        near.z0 = Math.min(near.z0, box.z0); near.z1 = Math.max(near.z1, box.z1);
        near.top = Math.max(near.top, box.top);
      } else merged.push(box);
    }
    return merged.map((m) => ({ x: (m.x0 + m.x1) / 2, z: (m.z0 + m.z1) / 2, width: m.x1 - m.x0, deep: m.z1 - m.z0, top: m.top }));
  }

  // Tables and chairs: match each thing to a rock already standing near it, or grow a new rock there.
  updateThingRocks(things, seconds) {
    for (const rock of this.thingRocks) rock.matched = false;
    for (const thing of things) {
      if (thing.width < this.settings.minRockWidth) continue;      // (slivers: table edges and legs)
      let best = null, bestDistance = 1.0;
      for (const rock of this.thingRocks) {
        const d = Math.hypot(rock.x - thing.x, rock.z - thing.z);
        if (!rock.matched && d < bestDistance) { best = rock; bestDistance = d; }
      }
      if (!best) {
        // Someone who stood still long enough becomes "furniture" to the depth camera: their own rock is already
        // here, so it simply carries on as this thing's rock (no second rock popping up on the same spot).
        let takeOver = null;
        for (const player of this.players.values()) {
          if (player.rock >= 0.9 && player.missingFor > 0 && Math.hypot(player.x - thing.x, player.z - thing.z) < 0.8) takeOver = player;
        }
        const mesh = new this.THREE.Mesh(makeRockGeometry(this.THREE, this.nextSeed++ * 17), this.rockMaterial());
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.rotation.y = this.random() * Math.PI * 2;
        mesh.layers.set(LAYER_ACTORS);
        this.scene.add(mesh);
        best = { mesh, x: thing.x, z: thing.z, width: thing.width, depth: this.rockDepth(thing),
                 top: this.rockHeight(thing), size: 0 };
        if (takeOver) {
          // swap the person's rock for this one in place: same spot, full size straight away
          this.scene.remove(takeOver.character.group);
          takeOver.character.dispose();
          this.players.delete(takeOver.id);
          best.size = 1;
          best.x = takeOver.x; best.z = takeOver.z;
        }
        this.thingRocks.push(best);
      }
      best.matched = true;
      best.missingFor = 0;
      // Steady rocks: the camera's idea of a table's middle and size jiggles as people pass and pieces join or
      // split, so a rock ignores small changes and eases slowly towards big ones.
      const steady = (now, wanted, deadband) => (Math.abs(wanted - now) > deadband ? now + (wanted - now) * 0.02 : now);
      best.x = steady(best.x, thing.x, 0.2);
      best.z = steady(best.z, thing.z, 0.2);
      best.width = steady(best.width, Math.max(0.3, thing.width), 0.15);
      best.depth = steady(best.depth, this.rockDepth(thing), 0.15);
      best.top = steady(best.top, this.rockHeight(thing), 0.1);
      best.mesh.position.set(best.x, 0, best.z);
    }
    for (const rock of this.thingRocks) if (!rock.matched) rock.missingFor = (rock.missingFor || 0) + seconds;
  }

  // How tall a table's or chair's rock is: about as tall as the thing, but never much taller than it is wide
  // (so narrow things make chunky boulders, not standing stones), and never over maxRockHeight.
  rockHeight(thing) {
    return Math.max(0.2, Math.min(thing.top, this.settings.maxRockHeight, Math.max(0.35, thing.width) * 0.9));
  }

  // How deep (front to back) a thing's rock is: as measured, within sensible limits.
  rockDepth(thing) {
    return Math.min(1.6, Math.max(0.3, thing.deep || thing.width * 0.8));
  }

  rockMaterial() {
    // (the very same stone skin as a fruit that has turned to rock: grainy, flecked and finely bumpy, fruit-skin.js)
    if (!this._rockMaterial) {
      this._rockMaterial = makeFruitMaterial(this.THREE, "apple");
      setFruitRock(this._rockMaterial, 1);
    }
    return this._rockMaterial;
  }

  // Where each fruit stands, for the grass to bend out of the way.
  pushers() {
    return [...this.players.values()].slice(0, 8).map((p) => ({ x: p.x, z: p.z, radius: 0.25 * p.height * p.size }));
  }
}

// A rock 1 unit wide, deep and tall (scaled to each table or chair), made just like a fruit's rock (fruit-shapes.js
// makeMorphingBody): the same faceted rock shape on the same finely divided ball, smoothly shaded, and the same
// speckled colouring, so table rocks and people's rocks look alike.
function makeRockGeometry(THREE, seed) {
  const ball = new THREE.SphereGeometry(1, 96, 64);
  const shape = makeRockShape(seed);
  const position = ball.attributes.position;
  const colour = new THREE.Color(window.FRUIT_SETTINGS.rockColor);
  const random = makeRandom(seed + 3);
  const colours = [];
  let minX = Infinity, maxX = -Infinity, maxY = 0, minZ = Infinity, maxZ = -Infinity;
  const points = [];
  for (let i = 0; i < position.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(position, i).normalize();
    const p = shape(v.x, v.y, v.z);
    points.push(p);
    minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]);
    minZ = Math.min(minZ, p[2]); maxZ = Math.max(maxZ, p[2]);
    maxY = Math.max(maxY, p[1]);
  }
  points.forEach((p, i) => {
    position.setXYZ(i, (p[0] - (minX + maxX) / 2) / (maxX - minX), p[1] / maxY, (p[2] - (minZ + maxZ) / 2) / (maxZ - minZ));
    const shade = 0.82 + random() * 0.08 + 0.12 * (p[1] / maxY);      // a bit lighter on top, speckled
    colours.push(colour.r * shade, colour.g * shade, colour.b * shade);
  });
  ball.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  ball.computeVertexNormals();
  return ball;
}
