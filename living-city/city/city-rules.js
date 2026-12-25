// city-rules.js: what happens in Living City, with no drawing in it, so tools/test-living-city.mjs can play an hour in a second.
//
//   const rules = new CityRules(CITY_RULES);
//   rules.update([{ id, x, z }, ...], seconds);      people on the floor, metres (x right, z towards the camera: away is -z)
//   rules.people   Map: each person: truck (moving) or at a spot (standing still)
//   rules.spots    what grows: { x, z, level 0-3, best (its highest level), trees 0-1, wild 0-1, juice, people }
//   rules.roads    { from (a spot, or null = the edge of the field), to, points, worn: 0 tracks, 1 dirt road, 2 highway }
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
    for (const spot of this.spots) this.growSpot(spot, seconds);
    this.spots = this.spots.filter((spot) => spot.level > 0 || spot.trees > 0.05 || spot.people.size);
    this.wearRoads(seconds);
  }

  // ---- people ----
  arrive(f) {
    const p = { id: f.id, x: f.x, z: f.z, firstX: f.x, firstZ: f.z, real: false, heading: 0, speed: 0,
      stopX: f.x, stopZ: f.z, stillFor: 0, spot: null, lastSpot: null, awayFrom: new Set(), trail: [] };
    // the camera blinked: carry on as whoever was just lost here
    const i = this.lost.findIndex((l) => Math.hypot(l.x - f.x, l.z - f.z) < this.s.lostDistance);
    if (i >= 0) {
      const l = this.lost.splice(i, 1)[0];
      p.real = true; p.lastSpot = l.spot; p.awayFrom = l.awayFrom;
      if (this.spots.includes(l.spot)) this.settle(p, l.spot);
    }
    return p;
  }

  leave(id, p) {
    if (p.spot) { this.lost.push({ x: p.x, z: p.z, spot: p.spot, awayFrom: p.awayFrom, when: this.time }); p.spot.people.delete(id); }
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
      p.trail.push({ x: p.x, z: p.z, age: 0 });
      if (p.trail.length > s.mostTrack) p.trail.shift();
    }
    // running through old spots wakes them up
    for (const spot of this.spots) {
      const far = Math.hypot(p.x - spot.x, p.z - spot.z);
      if (far > s.awayDistance) p.awayFrom.add(spot);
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
    const spot = { id: this.nextSpot++, x: p.x, z: p.z, level: 0, best: 0, trees: 0, wild: 0, juice: 0, visits: 0, emptyFor: 0, people: new Set() };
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
    const stage = Math.min(2, Math.floor(spot.level));
    if (here || spot.juice > 0) {
      const speed = Math.max(here ? 1 : 0, spot.juice > 0 ? s.juiceSpeed : 0);
      spot.level = Math.min(s.mostStanding, spot.level + (speed * seconds) / s.growSeconds[stage]);
      spot.best = Math.max(spot.best, spot.level);       // (its gardens stay this big, going wild, when the houses sink)
      spot.juice = Math.max(0, spot.juice - seconds);
      spot.emptyFor = 0;
      spot.wild = Math.max(0, spot.wild - seconds / 3);
      if (spot.level > 0.8) spot.trees = Math.min(1, spot.trees + seconds / s.treeSeconds);
    } else {
      spot.emptyFor += seconds;
      if (spot.emptyFor > s.restSeconds) {
        const sinking = Math.max(0, Math.min(2, Math.ceil(spot.level) - 1));
        spot.level = Math.max(0, spot.level - seconds / (s.growSeconds[sinking] * s.sinkSlower));
      }
      spot.wild = Math.min(1, spot.wild + seconds / s.wildSeconds);
      if (spot.trees > 0) spot.trees = Math.min(1, spot.trees + seconds / (s.treeSeconds * s.treeAloneSlower));
    }
  }

  // ---- roads ----
  // The way someone came becomes a road to this spot; if there is one already, it gets more worn instead.
  joinRoad(p, spot) {
    const from = this.spots.includes(p.lastSpot) ? p.lastSpot : null;
    const points = p.trail.map(({ x, z }) => ({ x, z }));
    p.trail = [];
    if (from === spot || points.length < 3) return;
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
    this.roads.push({ from, to: spot, points, worn: 0 });
  }

  wearRoads(seconds) {
    const s = this.s;
    for (const road of this.roads) {
      const alive = this.spots.includes(road.to) && road.to.level > 0;
      if (!alive) road.worn -= seconds / s.roadFadeSeconds;
      else if (road.worn < 1) road.worn = Math.min(1, road.worn + seconds / s.roadSeconds);
    }
    this.roads = this.roads.filter((road) => road.worn > -0.3);          // (below 0: just fading tracks again)
    for (const p of this.people.values()) for (const q of p.trail) q.age += seconds;
    for (const p of this.people.values()) while (p.trail.length > 1 && p.trail[0].age > s.trackSeconds) p.trail.shift();
    for (const trail of this.trails) {
      for (const q of trail.points) q.age += seconds;
      while (trail.points.length && trail.points[0].age > s.trackSeconds) trail.points.shift();
    }
    this.trails = this.trails.filter((trail) => trail.points.length > 1);
  }
}
