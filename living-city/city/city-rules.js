// city-rules.js: what happens in Living City, with no drawing in it, so tools/test-living-city.mjs can play an hour in a second.
//
//   const rules = new CityRules(CITY_RULES);
//   rules.update([{ id, x, z }, ...], seconds);      people on the floor, metres (x right, z towards the camera: away is -z)
//   rules.people   Map: each person: truck (moving) or at a spot (standing still)
//   rules.spots    what grows: { x, z, level 0-4, best (its highest level), trees 0-1, wild 0-1, juice, people, roadSide (-1 left, 1 right) }
//                  floors [{ mark, grown 0-1 }]: extra floors on a finished tower, one for each person who met somebody there; waiting: the
//                  mark of someone who's there alone, so far (or null). A mark is a person's number for colours: it lasts when the camera blinks
//                  calling: the id of the person a tower calls, while somebody waits there alone (or null)
//   rules.roads    { from (a spot, or null = the edge of the field), to, points, worn: 0 tracks, 1 dirt road, 2 highway }
//                  (a road between neighbours also has laid: 0-1, how much of it is there; at 1 the two ends have met)
//   rules.keepClear = (spot) => [{ x, z, r, cost }]     what a road between neighbours should go round (the drawing knows; none without it)
//   rules.lots     the land between: { x, z, fill 0-1 (garden, house, block), goal, taken (a road or a spot is there) }
//   rules.cityShare()   how much of the field is city, 0-1
//   rules.trails   tracks that lead nowhere (yet): { points: [{ x, z, age }] }

class CityRules {
  constructor(settings) {
    this.s = settings;
    this.time = 0;
    this.people = new Map();
    this.spots = [];
    this.roads = [];
    this.trails = [];                                    // (left behind by people who have gone, or who joined an old road)
    this.lost = [];                                      // people the camera lost at their houses
    this.nextSpot = 1;
    this.roadsChanged = 0;                               // (counts up whenever a road comes or goes)
    this.lots = this.makeLots();
    this.lookAgain = 0;                                  // (seconds until the lots check what's around them)
    this.lookForNeighbours = 0;
    this.keepClear = () => [];
  }

  update(found, seconds) {
    this.time += seconds;
    const seen = new Set();
    for (const f of found) {
      seen.add(f.id);
      let p = this.people.get(f.id);
      if (!p) { p = this.arrive(f); this.people.set(f.id, p); }
      this.movePerson(p, f, seconds);
    }
    for (const [id, p] of this.people) if (!seen.has(id)) this.leave(id, p);
    this.lost = this.lost.filter((l) => this.time - l.when < this.s.lostSeconds);
    for (const spot of this.spots) { this.growSpot(spot, seconds); this.layFloors(spot, seconds); }
    this.spots = this.spots.filter((spot) => spot.level > 0 || spot.trees > 0.05 || spot.people.size);
    this.joinNeighbours(seconds);
    this.wearRoads(seconds);
    this.growLots(seconds);
  }

  // ---- people ----
  arrive(f) {
    const p = { id: f.id, x: f.x, z: f.z, firstX: f.x, firstZ: f.z, real: false, heading: 0, speed: 0,
      stopX: f.x, stopZ: f.z, stillFor: 0, spot: null, lastSpot: null, awayFrom: new Set(), trail: [], mark: f.id, laid: new Set() };     // (laid: the towers they've had a floor on, until they go away)
    // the camera blinked: carry on as whoever was just lost here
    const i = this.lost.findIndex((l) => Math.hypot(l.x - f.x, l.z - f.z) < this.s.lostDistance);
    if (i >= 0) {
      const l = this.lost.splice(i, 1)[0];
      p.real = true; p.lastSpot = l.spot; p.awayFrom = l.awayFrom; p.mark = l.mark; p.laid = l.laid;
      if (this.spots.includes(l.spot)) this.settle(p, l.spot);
    }
    return p;
  }

  leave(id, p) {
    if (p.spot) { this.lost.push({ x: p.x, z: p.z, spot: p.spot, awayFrom: p.awayFrom, mark: p.mark, laid: p.laid, when: this.time }); p.spot.people.delete(id); }
    if (p.trail.length > 1) this.trails.push({ points: p.trail });
    this.people.delete(id);
  }

  movePerson(p, f, seconds) {
    const s = this.s, extra = s.toleranceFar * Math.abs(f.z), dx = f.x - p.x, dz = f.z - p.z, step = Math.hypot(dx, dz);
    p.speed += ((seconds ? step / seconds : 0) - p.speed) * Math.min(1, seconds * 5);
    p.x = f.x; p.z = f.z;
    if (!p.real) {                                       // (a chair, until it walks)
      if (Math.hypot(p.x - p.firstX, p.z - p.firstZ) < s.walkedDistance + extra) return;
      p.real = true; p.stopX = p.x; p.stopZ = p.z; p.stillFor = 0;
    }
    const moved = Math.hypot(p.x - p.stopX, p.z - p.stopZ);
    if (p.spot) {                                        // a house: until they walk off
      if (moved < s.leaveDistance + extra) return;
      p.spot.people.delete(p.id);
      p.lastSpot = p.spot; p.spot = null; p.trail = []; p.stillFor = 0;
      p.stopX = p.x; p.stopZ = p.z;
    } else if (moved > s.stopTolerance + extra) { p.stopX = p.x; p.stopZ = p.z; p.stillFor = 0; }
    else p.stillFor += seconds;
    // a truck: it turns the way it's going and leaves tracks
    const last = p.trail[p.trail.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.z - last.z) > s.trackStep) {
      if (last) p.heading = Math.atan2(p.x - last.x, -(p.z - last.z));      // (0 = driving away from us, + = to the right)
      p.trail.push({ x: p.x, z: p.z, age: 0, along: last ? last.along + Math.hypot(p.x - last.x, p.z - last.z) : 0 });     // (along: metres driven, so the dashes stay put)
      if (p.trail.length > s.mostTrack) p.trail.shift();
    }
    // running through old spots wakes them up
    for (const spot of this.spots) {
      const far = Math.hypot(p.x - spot.x, p.z - spot.z);
      if (far > s.awayDistance) { p.awayFrom.add(spot); p.laid.delete(spot); }
      else if (far < s.spotReach && p.awayFrom.has(spot)) this.visit(p, spot);
    }
    if (p.stillFor >= s.stopSeconds) this.settle(p, this.spotFor(p));
  }

  // The spot someone standing here belongs to: the nearest one, or a new one.
  spotFor(p) {
    let near = null, best = this.s.spotGap;
    for (const spot of this.spots) { const far = Math.hypot(p.x - spot.x, p.z - spot.z); if (far < best) { best = far; near = spot; } }
    if (near) return near;
    if (this.spots.length >= this.s.mostSpots) {
      const empty = this.spots.filter((spot) => !spot.people.size).sort((a, b) => a.level - b.level);
      if (empty.length) this.spots.splice(this.spots.indexOf(empty[0]), 1);
    }
    const spot = { id: this.nextSpot++, x: p.x, z: p.z, level: 0, best: 0, trees: 0, wild: 0, juice: 0, visits: 0, emptyFor: 0, people: new Set(), floors: [], waiting: null, calling: null };
    this.spots.push(spot);
    return spot;
  }

  settle(p, spot) {
    p.spot = spot; p.stopX = p.x; p.stopZ = p.z; p.speed = 0;
    spot.people.add(p.id);
    this.joinRoad(p, spot);
    p.awayFrom.delete(spot);
    p.lastSpot = spot;
  }

  visit(p, spot) {
    p.awayFrom.delete(spot);
    spot.juice = Math.min(this.s.juiceMost, spot.juice + this.s.juiceSeconds);
    spot.emptyFor = 0;
    spot.visits++;
    this.joinRoad(p, spot);
    p.lastSpot = spot;
  }

  // ---- spots ----
  growSpot(spot, seconds) {
    const s = this.s, here = spot.people.size > 0;
    const stage = Math.min(3, Math.floor(spot.level));
    if (here || spot.juice > 0) {
      const speed = Math.max(here ? 1 : 0, spot.juice > 0 ? s.juiceSpeed : 0);
      const tower = spot.juice > 0 && this.awakeHotels() >= s.towerSpots;
      const most = tower ? 4 : Math.max(s.mostStanding, spot.level);
      spot.level = Math.min(most, spot.level + (speed * seconds) / s.growSeconds[stage]);
      spot.best = Math.max(spot.best, spot.level);       // (its gardens stay this big, going wild, when the houses sink)
      spot.juice = Math.max(0, spot.juice - seconds);
      spot.emptyFor = 0;
      spot.wild = Math.max(0, spot.wild - seconds / 3);
      if (spot.level > 0.8) spot.trees = Math.min(1, spot.trees + seconds / s.treeSeconds);
    } else {
      spot.emptyFor += seconds;
      const top = spot.floors[spot.floors.length - 1];
      if (spot.emptyFor > s.restSeconds && top) {        // (first the extra floors, from the top)
        top.grown -= seconds / s.floorSinkSeconds;
        if (top.grown <= 0) spot.floors.pop();
      } else if (spot.emptyFor > s.restSeconds) {
        const sinking = Math.max(0, Math.min(3, Math.ceil(spot.level) - 1));
        spot.level = Math.max(0, spot.level - seconds / (s.growSeconds[sinking] * s.sinkSlower));
      }
      spot.wild = Math.min(1, spot.wild + seconds / s.wildSeconds);
      if (spot.trees > 0) spot.trees = Math.min(1, spot.trees + seconds / (s.treeSeconds * s.treeAloneSlower));
    }
  }

  // Two or more people at one finished tower: a floor for each of them, laid one after the other. Alone, theirs hangs from the crane.
  // To give another, you have to go away and come back.
  layFloors(spot, seconds) {
    const s = this.s, next = spot.floors.find((floor) => floor.grown < 1);
    const called = spot.calling;
    spot.waiting = spot.calling = null;
    if (next && this.isAwake(spot)) next.grown = Math.min(1, next.grown + seconds / s.floorSeconds);
    if (spot.level < 4 || !spot.people.size) return;
    for (const id of spot.people) {
      const p = this.people.get(id);
      if (!p || p.laid.has(spot) || spot.floors.length >= s.mostFloors) continue;
      if (spot.people.size < 2) { spot.waiting = p.mark; continue; }
      p.laid.add(spot);
      spot.floors.push({ mark: p.mark, grown: 0 });
    }
    if (spot.waiting !== null && s.towerCalls) spot.calling = this.whoToCall(spot, called);
  }

  // Someone waits at a tower alone: who should come? The nearest person driving about; if nobody is, the nearest one standing somewhere else.
  // It keeps asking the same one for a while (callSeconds), so the line doesn't flicker from one to another.
  whoToCall(spot, before) {
    const asked = this.people.get(before);
    if (asked && asked.spot !== spot && this.time - spot.askedAt < this.s.callSeconds) return before;
    let best = null, least = Infinity;
    for (const p of this.people.values()) {
      if (!p.real || p.spot === spot) continue;
      const price = Math.hypot(p.x - spot.x, p.z - spot.z) + (p.spot ? 20 : 0);
      if (price < least) { least = price; best = p.id; }
    }
    spot.askedAt = this.time;
    return best;
  }

  isAwake(spot) { return spot.people.size > 0 || spot.emptyFor <= this.s.restSeconds; }
  awakeHotels() { let n = 0; for (const spot of this.spots) if (spot.level >= 2.5 && this.isAwake(spot)) n++; return n; }

  // ---- the city between the spots ----
  makeLots() {
    const s = this.s, lots = [];
    for (let z = s.lotsNear, row = 0; z <= s.lotsFar; z += s.lotSize, row++) {
      const side = Math.floor((z * s.lotsWide) / s.lotSize);
      for (let i = -side; i <= side; i++) lots.push({ id: lots.length, x: (i + (row % 2 ? 0.25 : -0.25)) * s.lotSize, z: -z, fill: 0, goal: 0, taken: false, awake: false });
    }
    return lots;
  }

  farFrom(lot, points) {
    let best = Infinity;
    for (const q of points) best = Math.min(best, Math.hypot(q.x - lot.x, q.z - lot.z));
    return best;
  }

  // Someone made a trip between two spots: build on the nearest unfinished lots along the way.
  build(from, to, points) {
    const s = this.s;
    if (from.level < 1 || to.level < 1) return;          // (first a house at both ends)
    let long = 0;
    for (let i = 1; i < points.length; i++) long += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
    let left = Math.min(long, s.longestTrip) * s.buildPerMetre;
    const inReach = (lot) => [from, to].some((spot) => Math.hypot(spot.x - lot.x, spot.z - lot.z) < s.cityReach);
    const open = this.lots.filter((lot) => !lot.taken && lot.goal < 1 && inReach(lot)).map((lot) => ({ lot, far: this.farFrom(lot, points) }));
    for (const { lot } of open.sort((a, b) => a.far - b.far)) {
      const add = Math.min(left, s.lotStage, 1 - lot.goal);
      lot.goal += add; left -= add;
      if (left <= 0) break;
    }
  }

  growLots(seconds) {
    const s = this.s;
    if ((this.lookAgain -= seconds) <= 0) {              // (twice a second is plenty)
      this.lookAgain = 0.5;
      const underRoad = new Map();
      for (const road of this.roads) if (road.worn > 0.3) for (const lot of road.lots) underRoad.set(lot, Math.max(road.worn, underRoad.get(lot) || 0));
      for (const lot of this.lots) {
        let near = null, best = Infinity;
        for (const spot of this.spots) { const far = Math.hypot(spot.x - lot.x, spot.z - lot.z); if (far < best) { best = far; near = spot; } }
        lot.atSpot = best < s.spotClear && near.level > 0.5 ? near : null;
        // (and nothing is built on the parking places in front of a finished tower)
        if (!lot.atSpot) lot.atSpot = this.spots.find((spot) => spot.level >= 4 && Math.abs(lot.x - spot.x) < s.placeSide && lot.z > spot.z && lot.z - spot.z < s.placeFront) || null;
        lot.underRoad = underRoad.get(lot) || 0;             // (how worn the road is)
        lot.taken = !!lot.atSpot || lot.underRoad > 0;
        lot.awake = !!near && best < s.cityReach && this.isAwake(near);
      }
    }
    for (const lot of this.lots) {
      if (lot.taken) lot.goal = 0;                       // (it makes way for the road or the spot)
      else if (!lot.awake && lot.goal > 0) lot.goal = Math.max(0, lot.goal - seconds / s.lotSinkSeconds);
      const step = (s.lotStage * seconds) / s.lotGrowSeconds;
      lot.fill += Math.max(-step, Math.min(step, lot.goal - lot.fill));
    }
  }

  // The share of the field that's city: finished lots, paved (not dirt) roads, and the ground of hotels and factories.
  cityShare() {
    let sum = 0;
    for (const lot of this.lots) sum += lot.atSpot ? (lot.atSpot.level >= 2.5 ? 1 : 0) : lot.underRoad ? (lot.underRoad >= 1.5 ? 1 : 0) : lot.fill;
    return sum / this.lots.length;
  }

  // ---- roads ----
  // The way someone came becomes a road to this spot; if there is one already, it gets more worn instead.
  joinRoad(p, spot) {
    const from = this.spots.includes(p.lastSpot) ? p.lastSpot : null;
    const points = p.trail.map(({ x, z }) => ({ x, z }));
    p.trail = [];
    if (from === spot || points.length < 3) return;
    if (from) this.build(from, spot, points);
    const old = this.roads.find((r) => (r.from === from && r.to === spot) || (from && r.from === spot && r.to === from));
    if (old) {
      old.worn = Math.min(2, old.worn + this.s.roadPerTrip);
      this.trails.push({ points: points.map((q) => ({ ...q, age: 0 })) });
      return;
    }
    if (from) points.unshift({ x: from.x, z: from.z });
    points.push({ x: spot.x, z: spot.z });
    if (this.roads.length >= this.s.mostRoads) {
      const least = this.roads.reduce((a, b) => (b.worn < a.worn ? b : a));
      this.roads.splice(this.roads.indexOf(least), 1);
    }
    if (!spot.roadSide) {                                // (which side did the first road come in on? The garden goes on the other)
      const near = points.find((q) => Math.hypot(q.x - spot.x, q.z - spot.z) < 0.9) || points[0];
      spot.roadSide = near.x < spot.x ? -1 : 1;
    }
    this.roadsChanged++;
    this.roads.push({ from, to: spot, points, worn: 0, lots: this.lots.filter((lot) => this.farFrom(lot, points) < this.s.roadClear) });
  }

  // Two people who both stay: a road grows from each place towards the other, and joins in the middle. Nobody drives it.
  joinNeighbours(seconds) {
    const s = this.s;
    for (const road of this.roads) {
      if (road.laid === undefined || road.laid >= 1) continue;
      const both = this.spots.includes(road.from) && this.spots.includes(road.to) && road.from.people.size && road.to.people.size;
      road.laid = Math.min(1, road.laid + ((both ? 1 : -1) * 2 * s.neighbourSpeed * seconds) / road.long);
    }
    const kept = this.roads.filter((road) => !(road.laid <= 0));
    if (kept.length < this.roads.length) { this.roads = kept; this.roadsChanged++; }
    if ((this.lookForNeighbours -= seconds) > 0) return;
    this.lookForNeighbours = 0.5;
    const here = this.spots.filter((spot) => spot.people.size && spot.level >= s.neighbourLevel);
    if (here.length < 2 || this.roads.length >= s.mostRoads) return;
    // (places that can be reached from each other already don't need one more)
    const group = new Map(this.spots.map((spot) => [spot, spot])), top = (spot) => { while (group.get(spot) !== spot) spot = group.get(spot); return spot; };
    for (const road of this.roads) if (group.has(road.from) && group.has(road.to)) group.set(top(road.from), top(road.to));
    const pairs = [];
    here.forEach((a, i) => here.slice(i + 1).forEach((b) => pairs.push({ a, b, far: Math.hypot(a.x - b.x, a.z - b.z) })));
    for (const { a, b, far } of pairs.sort((p, q) => p.far - q.far)) {
      if (far > s.neighbourReach || top(a) === top(b) || this.roads.length >= s.mostRoads) continue;
      group.set(top(a), top(b));
      const { points, long } = this.wayBetween(a, b);
      this.roadsChanged++;
      this.roads.push({ from: a, to: b, points, long, worn: 1, laid: 0.001, lots: this.lots.filter((lot) => this.farFrom(lot, points) < s.roadClear) });
    }
  }

  // The best of several bends from one place's road to the other's, round whatever stands there.
  wayBetween(a, b) {
    const s = this.s, things = this.spots.flatMap((spot) => this.keepClear(spot).concat({ x: spot.x, z: spot.z, r: 0.6, cost: 40 })).filter((thing) => Math.hypot(thing.x - (a.x + b.x) / 2, thing.z - (a.z + b.z) / 2) < s.neighbourReach);
    // (it leaves from the road that's there already, a little way from the door)
    const ends = (spot) => {
      const near = this.roads.filter((road) => (road.to === spot || road.from === spot) && !(road.laid < 1)).flatMap((road) => road.points.filter((q) => {
        const far = Math.hypot(q.x - spot.x, q.z - spot.z);
        return far > 0.6 && far < 1.1;
      }));
      return near.length ? near.filter((q, i) => i % Math.ceil(near.length / 3) === 0) :      // (three to choose from is plenty)
        [{ x: spot.x, z: spot.z + 0.6, door: spot }];
    };
    // (roughly at first: a point every 30 cm is enough to choose by, and this mustn't hold up the picture)
    const line = (p, q, one, two, step) => {
      const dx = q.x - p.x, dz = q.z - p.z, far = Math.hypot(dx, dz) || 1, n = Math.max(6, Math.ceil(far / step)), points = [];
      for (let i = 0; i <= n; i++) {
        const k = i / n, m = 1 - k, c = (one * m + two * k) * 3 * k * m;      // (how far aside: bent one way near the first end, another near the second)
        points.push({ x: p.x + dx * k - (dz / far) * c, z: p.z + dz * k + (dx / far) * c });
      }
      return points;
    };
    const length = (points) => { let long = 0; for (let i = 1; i < points.length; i++) long += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z); return long; };
    let best = null;
    for (const p of ends(a)) for (const q of ends(b)) for (let bend = 0; bend < 49; bend++) {
      const one = ((bend % 7) - 3) * 0.5, two = (Math.floor(bend / 7) - 3) * 0.5, points = line(p, q, one, two, 0.3);
      let price = length(points);
      for (const thing of things) {
        if (best && price >= best.price) break;
        const near = this.farFrom(thing, points);
        if (near < thing.r) price += thing.cost * (1 - (near / thing.r) * 0.5);
      }
      for (const point of points) if (point.z > -s.lotsNear + 0.3) price += 2;      // (not out of the picture)
      if (!best || price < best.price) best = { p, q, one, two, price };
    }
    const { p, q, one, two } = best, points = line(p, q, one, two, s.trackStep);
    if (p.door) points.unshift({ x: a.x, z: a.z });
    if (q.door) points.push({ x: b.x, z: b.z });
    return { points, long: length(points) };
  }

  wearRoads(seconds) {
    const s = this.s;
    for (const road of this.roads) {
      const alive = this.spots.includes(road.to) && road.to.level > 0;
      if (!alive) road.worn -= seconds / s.roadFadeSeconds;
      else if (road.worn < 1) road.worn = Math.min(1, road.worn + seconds / s.dirtSeconds);
      else if (road.worn < 2 && road.to.level >= s.highwayLevel && !(road.laid < 1)) road.worn = Math.min(2, road.worn + seconds / s.roadSeconds);
    }
    const kept = this.roads.filter((road) => road.worn > -0.3);          // (below 0: just fading tracks again)
    if (kept.length < this.roads.length) this.roadsChanged++;
    this.roads = kept;
    for (const p of this.people.values()) for (const q of p.trail) q.age += seconds;
    for (const p of this.people.values()) while (p.trail.length > 1 && p.trail[0].age > s.trackSeconds) p.trail.shift();
    for (const trail of this.trails) {
      for (const q of trail.points) q.age += seconds;
      while (trail.points.length && trail.points[0].age > s.trackSeconds) trail.points.shift();
    }
    this.trails = this.trails.filter((trail) => trail.points.length > 1);
  }
}
