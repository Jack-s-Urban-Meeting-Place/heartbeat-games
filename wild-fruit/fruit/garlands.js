// garlands.js — something two people can only make together. When two people move their arms IN TIME with each other
// (waving, flapping, raising them: any movement, the same or its mirror image), a garland grows between their fruit:
//   both moving, not in time yet:  a little shoot curls out of the hand each has nearest the other
//   in time:                       the shoots reach for each other, meet, and flowers open along the garland
//   out of time, or stopped:       it slowly draws back again (nothing is lost at once)
// Any number of people can join up, each two with their own garland. One person alone can't make one.
//
// Two parts: InTime is the rules (who is in time with whom; no drawing in it, so it can be tested alone) and Garlands draws them.
// The settings are in fruit-settings.js, under "Garlands".

const GARLAND_SAMPLE = 0.1;      // seconds between looks at everyone's arms (the skeleton tracker answers about this often)
const GARLAND_JOINED = 0.5;      // grown this much, the two shoots meet; from here to 1 the flowers open

class InTime {
  constructor(settings) {
    this.settings = settings;
    this.clock = 0;
    this.moves = new Map();      // player → where their hands have been lately (see hands()), newest last
    this.pairs = [];             // { a, b, grown 0..1, match -1..1, together, both } (a and b are players)
  }

  // Where each hand is, measured from its shoulder: [height, how far out to the side] for the screen's left hand, then the
  // same for the right. Height is -1 hanging down, 1 straight up. Sideways only counts for raised hands, so arms swinging
  // as someone walks don't look like waving. An arm the tracker can't see stays where it was.
  static hands(arms, last) {
    if (!arms || !(arms[-1] || arms[1])) return null;
    return [-1, 1].flatMap((side, i) => {
      const arm = arms[side];
      if (!arm) return last ? last.slice(i * 2, i * 2 + 2) : [-1, 0];
      const height = -(Math.cos(arm.upper) + Math.cos(arm.fore)) / 2, out = side * (Math.sin(arm.upper) + Math.sin(arm.fore)) / 2;
      return [height, out * Math.max(0, Math.min(1, height + 1))];
    });
  }

  // Each frame. players: the fruit's players; armsById: person id → arm angles (skeleton-arms.js), or null.
  update(players, armsById, seconds) {
    const s = this.settings, here = new Set(players);
    this.clock += seconds;
    if (this.clock >= GARLAND_SAMPLE) {
      this.clock %= GARLAND_SAMPLE;
      const most = Math.round(s.garlandWindow / GARLAND_SAMPLE);
      for (const player of here) {
        const list = this.moves.get(player) || [];
        const last = list.findLast((m) => m);
        list.push(player.missingFor > 0 || player.rock > 0.5 ? null : InTime.hands(armsById && armsById.get(player.id), last));
        if (list.length > most) list.shift();
        this.moves.set(player, list);
      }
      for (const player of this.moves.keys()) if (!here.has(player)) this.moves.delete(player);
      this.compareAll([...here].filter((p) => !p.leaving), most);
    }
    for (const pair of this.pairs) {
      const gone = !here.has(pair.a) || !here.has(pair.b) || pair.a.leaving || pair.b.leaving;
      if (gone) pair.grown -= seconds / 0.7;
      else if (pair.together) pair.grown += seconds / s.garlandGrowSeconds;
      else if (pair.both && pair.grown < s.garlandShoot) pair.grown = Math.min(s.garlandShoot, pair.grown + seconds * 0.1);
      else pair.grown = Math.max(pair.both ? s.garlandShoot : 0, pair.grown - seconds / s.garlandFadeSeconds);
      pair.grown = Math.min(1, pair.grown);
      pair.gone = gone;
    }
    this.pairs = this.pairs.filter((pair) => pair.grown > 0 || (pair.both && !pair.gone));
  }

  compareAll(players, most) {
    const s = this.settings;
    for (let i = 0; i < players.length; i++) for (let j = i + 1; j < players.length; j++) {
      const a = players[i], b = players[j];
      let pair = this.pairs.find((p) => (p.a === a && p.b === b) || (p.a === b && p.b === a));
      const near = Math.hypot(a.x - b.x, a.z - b.z) < s.garlandReach;
      const { both, match } = near ? InTime.compare(this.moves.get(a), this.moves.get(b), most, s) : { both: false, match: 0 };
      if (!pair && !both) continue;
      if (!pair) { pair = { a, b, grown: 0 }; this.pairs.push(pair); }
      pair.both = both;
      pair.match = match;
      // (once joined, a little less exact is still "together")
      pair.together = both && match > (pair.grown >= GARLAND_JOINED ? s.garlandKeepMatch : s.garlandMatch);
    }
  }

  // Are two people moving alike? both: both have moved their arms enough lately. match: 1 = exactly together, 0 = nothing alike.
  // It tries the movement as it is and as in a mirror, and lets one be up to garlandLag seconds behind the other.
  static compare(a, b, most, s) {
    const no = { both: false, match: 0 };
    if (!a || !b || a.length < most * 0.6 || b.length < most * 0.6) return no;
    const n = Math.min(a.length, b.length), lags = Math.round(s.garlandLag / GARLAND_SAMPLE);
    a = a.slice(-n); b = b.slice(-n);
    if (a.filter((m) => m).length < n * 0.7 || b.filter((m) => m).length < n * 0.7) return no;
    const PLACES = [0, 1, 2, 3], MIRROR = [2, 3, 0, 1];  // (in a mirror, one's left hand goes with the other's right)
    const moved = (list) => {                          // (how much the hands moved about: 0 = not at all)
      const seen = list.filter((m) => m);
      return Math.sqrt(PLACES.reduce((sum, k) => {
        const middle = seen.reduce((t, m) => t + m[k], 0) / seen.length;
        return sum + seen.reduce((t, m) => t + (m[k] - middle) ** 2, 0) / seen.length;
      }, 0));
    };
    if (moved(a) < s.garlandMoved || moved(b) < s.garlandMoved) return no;
    let best = 0;
    for (const order of [PLACES, MIRROR]) for (let lag = -lags; lag <= lags; lag++) {
      const steps = [];
      for (let i = 0; i < n; i++) if (a[i] && b[i + lag]) steps.push([a[i], b[i + lag]]);
      if (steps.length < n * 0.6) continue;
      let ab = 0, aa = 0, bb = 0;
      for (const k of PLACES) {
        const middleA = steps.reduce((t, m) => t + m[0][k], 0) / steps.length, middleB = steps.reduce((t, m) => t + m[1][order[k]], 0) / steps.length;
        for (const m of steps) { const p = m[0][k] - middleA, q = m[1][order[k]] - middleB; ab += p * q; aa += p * p; bb += q * q; }
      }
      if (aa > 0 && bb > 0) best = Math.max(best, ab / Math.sqrt(aa * bb));
    }
    return { both: true, match: best };
  }
}

// Draws the garlands: every vine, leaf and flower in three draws, however many there are.
class Garlands {
  static MOST = 6;               // garlands drawn at once (4 people can make 6)
  static PIECES = 44;            // short straight pieces in one vine
  static FLOWERS = 9;            // flowers along one garland

  constructor(THREE, scene, settings) {
    this.THREE = THREE;
    this.settings = settings;
    this.rules = new InTime(settings);
    this.time = 0;
    const list = (geometry, material, most) => {
      const mesh = new THREE.InstancedMesh(geometry, material, most);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.layers.set(LAYER_ACTORS);                    // (with the fruit, over the far scenery: landscape.js)
      scene.add(mesh);
      return mesh;
    };
    const all = Garlands.MOST;
    this.vine = list(new THREE.CylinderGeometry(1, 1, 1.15, 6), new THREE.MeshStandardMaterial({ color: "#4f8f2f", roughness: 0.7 }), all * Garlands.PIECES);
    const leaf = new THREE.SphereGeometry(1, 8, 6); leaf.scale(0.5, 1, 0.12); leaf.translate(0, 1, 0);
    this.leaves = list(leaf, new THREE.MeshStandardMaterial({ color: "#7cc043", roughness: 0.6 }), all * Garlands.PIECES);
    this.flowers = list(this.flowerShape(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }), all * Garlands.FLOWERS);
    this.flowers.setColorAt(0, new THREE.Color());       // (so the colours are there from the first drawing)
    this.colours = Object.fromEntries(Object.entries(settings.garlandColours).map(([kind, c]) => [kind, new THREE.Color(c)]));
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.up = new THREE.Vector3(0, 1, 0);
  }

  // One flower, 1 across, facing the camera (+z): six white petals (each flower's own colour tints them) and a dark middle.
  flowerShape() {
    const THREE = this.THREE, points = [], normals = [], colours = [];
    const add = (geometry, shade) => {
      const g = geometry.toNonIndexed();
      points.push(...g.attributes.position.array); normals.push(...g.attributes.normal.array);
      for (let i = 0; i < g.attributes.position.count; i++) colours.push(shade, shade, shade);
    };
    for (let i = 0; i < 6; i++) {
      const petal = new THREE.SphereGeometry(1, 7, 5);
      petal.scale(0.15, 0.24, 0.05); petal.translate(0, 0.27, 0); petal.rotateZ(i * Math.PI / 3);
      add(petal, 1);
    }
    const middle = new THREE.SphereGeometry(0.13, 8, 6); middle.translate(0, 0, 0.05);
    add(middle, 0.22);
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    shape.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    shape.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
    return shape;
  }

  // Each frame, after the fruit have moved (their hands are where the garlands hold on).
  // more: garlands with rules of their own, to be drawn too (the pretend pair's, garland-show.js).
  update(world, armsById, seconds, more = []) {
    this.time += seconds;
    if (this.settings.garlands === false) return;
    this.rules.update([...world.players.values()], armsById, seconds);
    this.vine.count = this.leaves.count = this.flowers.count = 0;
    const shown = [...this.rules.pairs, ...more].sort((p, q) => q.grown - p.grown).slice(0, Garlands.MOST);
    for (const player of world.players.values()) player.character.joy = 0;
    for (const pair of shown) {
      if (pair.grown > 0.3) {                            // (joining up: they smile and look at each other)
        pair.a.character.joy = pair.b.character.joy = 1;
        pair.a.watching = { player: pair.b }; pair.b.watching = { player: pair.a };
        pair.a.watchFor = pair.b.watchFor = 1;
      }
      const bridged = pair.a.bridge && pair.b.bridge && pair.grown < GARLAND_JOINED;   // (the ladybird has that hand)
      if (pair.grown > 0.005 && !bridged) this.draw(pair);
    }
    for (const mesh of [this.vine, this.leaves, this.flowers]) {
      if (!mesh.count) continue;                         // (nothing to draw: nothing to send to the graphics chip)
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  draw(pair) {
    const THREE = this.THREE, s = this.settings, { grown } = pair;
    const [a, b] = pair.a.x <= pair.b.x ? [pair.a, pair.b] : [pair.b, pair.a];       // (a on the screen's left)
    for (const p of [a, b]) p.character.group.updateMatrixWorld(true);
    const from = a.character.handPosition(1), to = b.character.handPosition(-1);
    const far = from.distanceTo(to), sag = s.garlandSag * far, reach = Math.min(1, grown / GARLAND_JOINED);
    const curl = 1 - reach;
    // a spot along the garland (0 = one hand, 1 = the other): it hangs down a little and sways; loose ends curl
    const spot = (t) => {
      const p = from.clone().lerp(to, t), fromHand = Math.min(t, 1 - t) * 2;
      p.y = Math.max(0.12, p.y - sag * 4 * t * (1 - t) + 0.03 * Math.sin(this.time * 2.2 + t * 9) * fromHand);
      if (curl > 0) {
        const turn = (fromHand / reach) * 7 + this.time * 1.5, wide = 0.09 * curl * (fromHand / reach);
        p.y += wide * Math.sin(turn) + 0.12 * curl * fromHand / reach; p.z += wide * Math.cos(turn);
      }
      return p;
    };
    const half = Garlands.PIECES / 2;
    for (const end of [0, 1]) {
      let last = spot(end);
      for (let i = 1; i <= half; i++) {
        const along = (i / half) * reach / 2, next = spot(end ? 1 - along : along);
        const way = next.clone().sub(last), long = way.length();
        if (long > 1e-5) {
          const thick = s.garlandThick * (1 - 0.6 * curl * i / half);
          this.q.setFromUnitVectors(this.up, way.divideScalar(long));
          this.put(this.vine, last.clone().lerp(next, 0.5), this.q, [thick, long, thick]);
          if (i % 2 === 0) {                             // (leaves on both sides in turn)
            const lean = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (i % 4 ? 1 : -1) * 1.0 - (end ? -1 : 1) * 0.6);
            this.put(this.leaves, next, lean, [0.055, 0.055, 0.055].map((v) => v * (1 - 0.7 * curl)));
          }
        }
        last = next;
      }
    }
    // the flowers open from the middle outwards, turn and turn about in the two fruits' colours
    const open = (grown - GARLAND_JOINED) / (1 - GARLAND_JOINED) * (Garlands.FLOWERS + 1);
    for (let k = 0; k < Garlands.FLOWERS; k++) {
      const size = Math.max(0, Math.min(1, open - Math.abs(k - (Garlands.FLOWERS - 1) / 2) * 2));
      if (size <= 0) continue;
      const p = spot((k + 0.7) / (Garlands.FLOWERS + 0.4));
      p.z += 0.05;
      this.q.setFromEuler(new THREE.Euler(-0.25, 0, Math.sin(this.time * 1.5 + k) * 0.25));
      const pop = s.garlandFlowerSize * size * (1 + 0.35 * Math.sin(size * Math.PI));
      this.flowers.setColorAt(this.flowers.count, this.colours[(k % 2 ? a : b).kind] || this.colours.apple);
      this.put(this.flowers, p, this.q, [pop, pop, pop]);
    }
  }

  put(mesh, place, turn, size) {
    this.m.compose(place, turn, new this.THREE.Vector3(...size));
    mesh.setMatrixAt(mesh.count++, this.m);
  }
}
