// crows.js — now and then a crow (or two) flies in and lands on the meadow or on top of a rock, struts about,
// pecks, looks around and caws. If a person comes near, or the rock it's standing on turns back into a fruit, it
// flaps off. Someone holding their arms out gets a crow on a hand, then another every few seconds along their arms
// and on their head, up to a dozen, until they drop their arms and the whole flock takes off.
//
// The crow itself is the Heartbeat Games' crow (HG.Crow, ../games/lib/crow.js: a real bird's skeleton
// with a Blender-made feather skin), loaded by shared/load-heartbeat-creatures.js. It flies, lands, perches, pecks
// and caws when told to (crow.controls); this file decides where it goes and when.

// The spots on a fruit where a flock of crows perch, in the order they fill up (see FruitCharacter.perchPosition).
// big: a full-size arm crow (hands and head) rather than a smaller one squeezed in along an arm.
const CROW_PERCHES = [
  { part: "hand", side: 1, big: true }, { part: "hand", side: -1, big: true },
  { part: "fore", side: 1, along: 0.35 }, { part: "fore", side: -1, along: 0.35 },
  { part: "head", side: 0, big: true },
  { part: "upper", side: 1, along: 0.75 }, { part: "upper", side: -1, along: 0.75 },
  { part: "upper", side: 1, along: 0.2 }, { part: "upper", side: -1, along: 0.2 },
  { part: "fore", side: 1, along: 0.75 }, { part: "fore", side: -1, along: 0.75 },
  { part: "head", side: 1, big: true }
];

class Crows {
  constructor(THREE, scene, settings) {
    this.THREE = THREE;
    this.scene = scene;
    this.settings = settings;
    this.crows = [];
    this.random = makeRandom(settings.seed + 300);
    this.nextIn = this.waitTime() * 0.4;               // (the first one comes a bit sooner)
    this.ready = false;                                 // (the shared crow loads in the background)
    loadHeartbeatCreatures(THREE).then(() => { this.ready = !!window.HG.Crow; })
      .catch((error) => console.warn("Crows are off:", error));
  }

  waitTime() {
    const [shortest, longest] = this.settings.crowEverySeconds;
    return shortest + this.random() * (longest - shortest);
  }

  // One Heartbeat Games crow, sized for the meadow and on the players' drawing layer.
  makeCrow() {
    const bird = new window.HG.Crow({ style: "none" });   // (all black, no player colour)
    bird.root.scale.setScalar(this.settings.crowWingspan);
    bird.root.traverse((part) => { part.layers.set(LAYER_ACTORS); if (part.isMesh) part.castShadow = true; });
    this.scene.add(bird.root);
    bird.controls.mode = "fly";
    bird.controls.flap = 1;
    return { bird, group: bird.root, state: "in", t: 0, timer: 0, action: null };
  }

  // A crow arrives now (the Game Lab's button uses this too). world: the FruitWorld (for rocks and people).
  // target (optional): where to land, { x, y, z, perch }; otherwise it picks somewhere.
  // flock: true for a crow joining someone's arms (those don't count towards maxCrows).
  callOne(world, target = null, flock = false) {
    if (!this.ready || world.showOn) return;              // (showOn: no crows during the garland show, garland-show.js)
    if (flock ? this.crows.length >= this.settings.maxCrows + this.settings.maxCrowsOnArms * 2
              : this.crows.filter((c) => !this.onBody(c)).length >= this.settings.maxCrows) return;
    target = target || this.pickLandingSpot(world);
    if (!target) return;
    const crow = this.makeCrow();
    const fromSide = this.random() < 0.5 ? -1 : 1;
    crow.from = new this.THREE.Vector3(fromSide * (7 + this.random() * 3), 4 + this.random() * 2, target.z - 2 - this.random() * 3);
    crow.to = new this.THREE.Vector3(target.x, target.y, target.z);
    crow.perch = target.perch;                          // what it's standing on (a rock), if anything
    crow.group.position.copy(crow.from);
    this.crows.push(crow);
    // sometimes a friend comes along (to the grass nearby, so not when landing on someone)
    if (!flock && !(target.perch && target.perch.spot) && this.random() < 0.3 && this.crows.length < this.settings.maxCrows) {
      const friend = this.makeCrow();
      friend.from = crow.from.clone().add(new this.THREE.Vector3(fromSide * 0.8, 0.5, -0.6));
      friend.to = new this.THREE.Vector3(target.x + (this.random() - 0.5) * 1.4, 0, target.z + (this.random() - 0.5) * 0.8);
      friend.group.position.copy(friend.from);
      friend.t = -0.15;                                 // (a moment behind)
      this.crows.push(friend);
    }
  }

  // Somewhere to land: on top of a rock (half the time, if there are any), or on the grass, away from people.
  pickLandingSpot(world) {
    const rocks = [];
    for (const rock of world.thingRocks) if (rock.size > 0.9) rocks.push({ x: rock.x, z: rock.z, y: rock.top * 0.92, perch: { rock } });
    for (const player of world.players.values()) {
      if (player.rock >= 1) rocks.push({ x: player.x, z: player.z, y: player.height * 0.22, perch: { player } });
    }
    const nearPeople = (x, z) => [...world.players.values()].some((p) => p.rock < 1 && Math.hypot(p.x - x, p.z - z) < this.settings.crowScareDistance * 1.6);
    const free = rocks.filter((r) => !nearPeople(r.x, r.z));
    if (free.length && this.random() < 0.5) return free[Math.floor(this.random() * free.length)];
    for (let tries = 0; tries < 20; tries++) {
      const d = 2.5 + this.random() * 5.5;
      const x = (this.random() * 2 - 1) * (0.5 + d * 0.6);
      if (!nearPeople(x, -d)) return { x, y: 0, z: -d, perch: null };
    }
    return null;
  }

  // Each frame.
  update(seconds, world) {
    if (!this.settings.crows) return;
    this.nextIn -= seconds;
    if (this.nextIn <= 0) { this.nextIn = this.waitTime(); this.callOne(world); }
    this.flockToArms(world, seconds);
    this.visitStillPeople(world);
    for (const crow of this.crows) {
      if (crow.state === "in" || crow.state === "toRock") this.flyIn(crow, seconds);
      else if (crow.state === "landed") this.standAbout(crow, seconds, world);
      else this.flyOff(crow, seconds);
      crow.bird.update(seconds);
    }
    this.crows = this.crows.filter((crow) => {
      if (crow.state !== "gone") return true;
      this.scene.remove(crow.group);
      crow.bird.dispose();
      return false;
    });
  }

  // Someone who has been a rock for a while gets a visitor: a crow on the ground nearby flutters up onto their rock,
  // or, if there's none, one flies in to land on it. (When they move, their rock wakes up and the crow flies off.)
  // Is this crow perched on (or flying to) a spot on someone's fruit (hands, arms, head)?
  onBody(crow) {
    return !!(crow.perch && crow.perch.spot) && crow.state !== "off";
  }

  // Arms held out to the sides: a crow comes to land on a hand, then another every few seconds (along the arms, on
  // the head) for as long as the arms stay out, up to maxCrowsOnArms. A crow on the grass nearby comes first.
  flockToArms(world, seconds) {
    const s = this.settings;
    for (const player of world.players.values()) {
      if (player.gesture !== "armsOut" || (player.gestureFor || 0) < s.crowOnArmAfterSeconds || player.speed > s.crowScareSpeed) { player.flockIn = 0; continue; }
      const taken = this.crows.filter((c) => this.onBody(c) && c.perch.player === player).map((c) => c.perch.spot);
      if (taken.length >= Math.min(s.maxCrowsOnArms, CROW_PERCHES.length)) continue;
      player.flockIn = (player.flockIn || 0) - seconds;
      if (taken.length && player.flockIn > 0) continue;
      player.flockIn = s.crowFlockEverySeconds * (0.7 + this.random() * 0.6);
      // the next free spot (the first crow picks either hand)
      // (not on an arm that holds a ladybird bridge: ladybird-bridge.js)
      let free = CROW_PERCHES.filter((spot) => !taken.includes(spot) && !this.onBridge(player, spot));
      if (!free.length) continue;
      if (!taken.length && free[1] && this.random() < 0.5) free = [free[1], ...free];
      const spot = free[0];
      const at = player.character.perchPosition(spot);
      const target = { x: at.x, y: at.y, z: at.z, perch: { player, spot } };
      const walker = this.crows.find((c) => c.state === "landed" && !c.perch);
      if (walker) this.flutterTo(walker, target);
      else this.callOne(world, target, true);
      const crow = this.crows.find((c) => c.perch === target.perch);
      if (crow) crow.group.scale.setScalar(spot.big ? s.crowArmWingspan : s.crowFlockWingspan);
    }
  }

  // Is this spot on an arm that holds a ladybird bridge?
  onBridge(player, spot) { return !!player.bridge && spot.part !== "head" && player.bridge.has(spot.side); }

  visitStillPeople(world) {
    for (const player of world.players.values()) {
      if ((player.rockFor || 0) < this.settings.crowVisitAfterSeconds) continue;
      if (this.crows.some((c) => c.perch && c.perch.player === player)) continue;      // (already has one)
      const top = { x: player.x, y: player.height * 0.22, z: player.z, perch: { player } };
      const walker = this.crows.filter((c) => c.state === "landed" && !c.perch)
        .sort((a, b) => Math.hypot(a.group.position.x - top.x, a.group.position.z - top.z) - Math.hypot(b.group.position.x - top.x, b.group.position.z - top.z))[0];
      if (walker && Math.hypot(walker.group.position.x - top.x, walker.group.position.z - top.z) < 5) {
        this.flutterTo(walker, top);                    // a short flutter up from where it stands
      } else if (!walker) {
        this.callOne(world, top);
      }
      return;                                           // (one visit started at a time)
    }
  }

  // A crow on the grass flutters a short way up to a new perch (a rock, or a hand).
  flutterTo(crow, target) {
    crow.state = "toRock";
    crow.t = 0;
    crow.flightTime = 1.3;
    crow.from = crow.group.position.clone();
    crow.to = new this.THREE.Vector3(target.x, target.y, target.z);
    crow.perch = target.perch;
    crow.bird.controls.peck = 0;
  }

  // A crow on someone's arm or head follows that spot as the person sways (called before it moves each frame).
  followPerch(crow) {
    if (!crow.perch || !crow.perch.spot) return;
    crow.to.copy(crow.perch.player.character.perchPosition(crow.perch.spot));
  }

  // Where its feet should be: the bird's root is in its body, so lift it by how far down its toes reach.
  standOn(crow, spot) {
    crow.group.position.set(spot.x, spot.y - crow.bird.footHeight() * crow.group.scale.x, spot.z);
  }

  // Gliding in along a curve with full wingbeats, then braking to land.
  flyIn(crow, seconds) {
    this.followPerch(crow);
    crow.t += seconds / (crow.flightTime || 3.4);
    const t = Math.max(0, Math.min(1, crow.t));
    const ease = 1 - Math.pow(1 - t, 2);
    const p = new this.THREE.Vector3().lerpVectors(crow.from, crow.to, ease);
    p.y += Math.sin(t * Math.PI) * (crow.state === "toRock" ? 0.5 : 1.2 * (1 - t));   // (swoops; a flutter just hops up)
    const before = crow.group.position.clone();
    const c = crow.bird.controls;
    c.mode = t < (crow.state === "toRock" ? 0.3 : 0.72) ? "fly" : "land";
    c.flap = t < 0.4 ? 1 : 0.35;                        // (beats, then a glide, then the landing's braking beats)
    c.bank = Math.max(-1, Math.min(1, (p.x - before.x) * 2));
    if (t < 0.92) {
      crow.group.position.copy(p);
      this.face(crow, p.x - before.x, p.z - before.z);
    } else {
      this.standOn(crow, { x: p.x, y: crow.to.y + (1 - t) * 0.6, z: p.z });   // (the last bit: settling down onto its feet)
    }
    if (crow.t >= 1) { crow.state = "landed"; crow.timer = 0; c.mode = "perch"; c.flap = 0; c.bank = 0; }
  }

  // Perched: it glances about by itself; now and then it pecks, hops, turns or caws. It flies off if someone comes
  // near or its rock wakes up.
  standAbout(crow, seconds, world) {
    const s = this.settings, c = crow.bird.controls;
    this.followPerch(crow);
    const onHand = !!(crow.perch && crow.perch.spot);       // (on someone's hand, arm or head)
    // (arms down for a moment - not just the tracker's flicker - or walking off, and the whole flock takes off, each
    // a beat apart, scattering every which way)
    if (onHand) {
      const who = crow.perch.player;
      const disturbed = this.onBridge(who, crow.perch.spot) || who.gesture !== "armsOut" || who.speed > s.crowScareSpeed;
      crow.armsDownFor = disturbed ? (crow.armsDownFor || 0) + seconds : 0;
    }
    // (the person whose hand or rock it's on doesn't scare it; anyone else coming near does)
    const near = [...world.players.values()].some((p) => p.rock < 0.9 && !(crow.perch && crow.perch.player === p) &&
      Math.hypot(p.x - crow.group.position.x, p.z - crow.group.position.z) < s.crowScareDistance);
    const playerGone = crow.perch && crow.perch.player && !world.players.has(crow.perch.player.id);
    const perchGone = crow.perch && (playerGone ||
      (onHand && crow.armsDownFor > 0.25 + (crow.leaveDelay ?? (crow.leaveDelay = this.random() * 0.5))) ||   // (arms came down, or they moved)
      (!onHand && crow.perch.player && crow.perch.player.rock < 0.6) ||             // (their rock woke up)
      (crow.perch.rock && crow.perch.rock.missingFor > s.rockKeepSeconds * 0.5));
    if (near || perchGone || world.showOn) { this.startFlyingOff(crow, world); return; }
    crow.timer -= seconds;
    if (crow.timer <= 0) {                              // pick something to do next
      const r = this.random();
      crow.action = r < 0.3 ? "peck" : r < 0.45 && !onHand ? "turn" : r < 0.75 && !crow.perch ? "explore" : r < 0.85 ? "caw" : "wait";
      if (onHand) crow.group.rotation.y = Math.PI + (crow.perch.spot.side || (this.random() - 0.5)) * (0.3 + this.random() * 0.6);   // (looking out, a little sideways)
      crow.actionTime = 0;
      crow.timer = 0.9 + this.random() * 1.8;
      crow.turnTo = crow.group.rotation.y + (this.random() - 0.5) * 2;
      if (crow.action === "explore") this.planWalk(crow, world);
      if (crow.action === "caw") crow.bird.caw();
    }
    crow.actionTime += seconds;
    const k = crow.actionTime;
    c.peck = crow.action === "peck" ? Math.max(0, Math.sin(k * 7)) : 0;
    if (crow.action === "turn") crow.group.rotation.y += (crow.turnTo - crow.group.rotation.y) * Math.min(1, seconds * 4);
    let spot = crow.to;
    if (crow.action === "explore" && crow.walk && crow.walk.length) {
      // hop, hop, hop towards the new spot (each hop a quick little bounce), then look about there
      const hop = crow.walk[0];
      hop.t = (hop.t || 0) + seconds / 0.32;
      const h = Math.min(1, hop.t);
      spot = crow.to.clone().lerp(hop.to, h);
      spot.y += Math.sin(h * Math.PI) * 0.07;
      this.face(crow, hop.to.x - crow.to.x, hop.to.z - crow.to.z);
      if (h >= 1) {
        crow.to.copy(hop.to);
        crow.walk.shift();
        if (!crow.walk.length) { crow.action = "peck"; crow.actionTime = 0; crow.timer = 1.2 + this.random(); }   // (found something?)
      }
      crow.timer = Math.max(crow.timer, 0.2);           // (keeps going until it gets there)
    }
    this.standOn(crow, spot);
  }

  // Plan a little walk to somewhere new, 0.6 to 2 m away on the grass (in view, not near people): a row of hops.
  planWalk(crow, world) {
    for (let tries = 0; tries < 10; tries++) {
      const a = this.random() * Math.PI * 2, far = 0.6 + this.random() * 1.4;
      const goal = crow.to.clone().add(new this.THREE.Vector3(Math.sin(a) * far, 0, Math.cos(a) * far));
      const d = -goal.z;
      const inView = d > 2 && d < 9 && Math.abs(goal.x) < 0.4 + d * 0.6;
      const nearPerson = [...world.players.values()].some((p) => p.rock < 0.9 && Math.hypot(p.x - goal.x, p.z - goal.z) < this.settings.crowScareDistance * 1.3);
      if (!inView || nearPerson) continue;
      const hops = Math.max(2, Math.round(far / 0.25));
      crow.walk = [];
      for (let i = 1; i <= hops; i++) crow.walk.push({ to: crow.to.clone().lerp(goal, i / hops) });
      return;
    }
    crow.action = "wait";
  }

  startFlyingOff(crow, world) {
    const wasOnBody = !!(crow.perch && crow.perch.spot);
    crow.state = "off";
    crow.t = 0;
    if (wasOnBody) {
      // off someone's arms or head: each bird bursts away in its own random direction, some steeper than others
      const a = this.random() * Math.PI * 2, fast = 1.5 + this.random() * 2.5;
      crow.velocity = new this.THREE.Vector3(Math.sin(a) * fast, 1.2 + this.random() * 2.2, Math.cos(a) * fast);
      this.face(crow, crow.velocity.x, crow.velocity.z);
      const c = crow.bird.controls;
      c.mode = "fly"; c.flap = 1; c.peck = 0;
      return;
    }
    // away from the nearest person, up and out of the picture
    let away = new this.THREE.Vector3(this.random() - 0.5, 0, -1);
    let nearest = Infinity;
    for (const p of world.players.values()) {
      const d = Math.hypot(p.x - crow.group.position.x, p.z - crow.group.position.z);
      if (d < nearest) { nearest = d; away = new this.THREE.Vector3(crow.group.position.x - p.x, 0, crow.group.position.z - p.z); }
    }
    away.y = 0;
    away.normalize();
    crow.velocity = away.multiplyScalar(2.5).add(new this.THREE.Vector3(0, 2.2, 0));
    this.face(crow, crow.velocity.x, crow.velocity.z);
    const c = crow.bird.controls;
    c.mode = "fly"; c.flap = 1; c.peck = 0;
  }

  flyOff(crow, seconds) {
    crow.t += seconds;
    crow.velocity.y += seconds * 0.6;
    crow.group.position.addScaledVector(crow.velocity, seconds);
    if (crow.t > 4) crow.state = "gone";
  }

  // Where landed crows stand, so the grass parts around them too (like it does for the fruit).
  pushers() {
    return this.crows.filter((c) => c.state === "landed" && !c.perch)
      .map((c) => ({ x: c.group.position.x, z: c.group.position.z, radius: 0.22 * this.settings.crowWingspan }));
  }

  // Turn to face a direction along the ground (the Heartbeat Games' crow faces -z).
  face(crow, dx, dz) {
    if (Math.hypot(dx, dz) > 1e-4) crow.group.rotation.y = Math.atan2(-dx, -dz);
  }
}
