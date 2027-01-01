// city-settings.js: every knob for "Living City" (game 4, a rough first version; see ../AGENTS.md).
// Distances are metres in the REAL room (the field lies on the room's floor); times are seconds.

window.CITY_RULES = {
  // ---- Truck or house? ----
  walkedDistance: 0.4,       // a shape must move this far once before it counts as a person (a chair never does)
  stopSeconds: 1.0,          // hold still this long and you start a spot (or carry on the one you're at)
  stopTolerance: 0.2,        // metres you can sway and still be "still"...
  toleranceFar: 0.01,        // ...plus this much for every metre away from the camera (far readings jiggle more). Too big, and
                             // someone who only turns round far away starts a spot by accident (0.03 did, in the test)
  leaveDistance: 0.4,        // walk this far from where you stopped and you're a truck again (plus the same extra)
  lostSeconds: 6,            // if the camera loses someone at their house, whoever appears there this soon is them again
  lostDistance: 0.6,         // ...and this close

  // ---- Spots ----
  spotReach: 0.75,           // stop this close to a spot and you carry it on; pass this close and you wake it up
  spotGap: 1.25,             // spots are at least this far apart (stop nearer than this and you join the nearest)
  mostSpots: 12,             // more than this, and the least grown empty one makes way

  // ---- Growing. A spot's level: 0-1 a house springs up, 1-2 trees and a garden, 2-3 a hotel or a factory among houses,
  // 3-4 a tower with a crane ----
  growSeconds: [4, 16, 20, 60],  // standing there: seconds for each of the first three levels (the tower only grows by "juice", below)
  mostStanding: 3,           // as far as a spot can grow (storyboard 3)...
  towerSpots: 3,             // ...but visits make it grow on into a tower, while at least this many hotels or factories are awake

  // ---- The city between the spots (storyboard 4). The field is divided into lots. Each trip from one spot to another
  // builds on the unfinished lots nearest to the way: first a garden, then a house, then a block ----
  lotSize: 0.68,             // metres across one lot
  lotsNear: 3.0,             // the nearest row of lots, metres from the camera...
  lotsFar: 7.8,              // ...and the furthest
  lotsWide: 0.72,            // how far they go to each side, for each metre away (about the picture's edges)
  buildPerMetre: 0.3,        // each metre of a trip builds this much of a lot (1 = a finished lot)...
  longestTrip: 4,            // ...counting no more than this many metres
  lotStage: 0.34,            // one trip adds at most this much to any one lot (about one step)
  cityReach: 2.1,            // a spot only makes city this far around itself, so a whole city needs many spots
  lotGrowSeconds: 4,         // a step springs up in about this long
  lotSinkSeconds: 300,       // when its nearest spot has gone to sleep (restSeconds), a finished lot takes this long to go
  roadClear: 0.32,           // nothing is built this close to the middle of a road...
  spotClear: 0.95,           // ...or to a spot (its own houses and trees are there)

  // ---- Coming back: "juice" ----
  awayDistance: 1.3,         // you must have been this far away for a return to count
  juiceSeconds: 5,           // each return (even just running through) makes the spot grow by itself this long...
  juiceMost: 10,             // ...and returns can pile up to this long
  juiceSpeed: 1.5,           // it grows this many times faster than when someone stands there

  // ---- Sinking back into the field, once nobody's there ----
  restSeconds: 15,           // nothing sinks for this long after someone was last there
  sinkSlower: 3,             // then a level takes this many times longer to go than it took to grow

  // ---- Trees and gardens ----
  treeSeconds: 45,           // with someone there: seconds for trees to grow up
  treeAloneSlower: 6,        // left alone they grow this many times slower, but they never shrink
  wildSeconds: 40,           // a garden left alone goes completely wild in this long

  // ---- Tracks and roads ----
  trackStep: 0.12,           // a new piece of track every so many metres
  trackSeconds: 45,          // tracks that lead nowhere fade away in this long
  freshMetres: 2.6,          // tracks are at their darkest this far behind a truck, then go fainter over as far again...
  oldTracks: 0.62,           // ...down to this much (1 = no fainter)
  mostTrack: 160,            // the longest trail kept for one person (pieces)
  dirtSeconds: 13,           // tracks to a spot take about this long to become a dirt road...
  highwayLevel: 2.5,         // ...and once it leads to a hotel or factory (a spot this grown)...
  roadSeconds: 14,           // ...it takes this long to become a highway
  roadPerTrip: 0.35,         // each later trip between the same two spots adds this much (1 = dirt road, 2 = highway)
  mostRoads: 24,             // more than this, and the least worn one goes
  roadFadeSeconds: 150,      // a road to a spot that has gone fades away in this long

  // ---- The road between neighbours: while two people both stay, their places reach out to each other ----
  neighbourLevel: 2,         // both spots must have grown this far (house, trees and garden)...
  neighbourReach: 3.9,       // ...and be no further apart than this (metres)
  neighbourSpeed: 0.16,      // the road grows this many metres a second from each end, and shrinks back if one of them leaves too soon

  // ---- Meeting at a tower: when two or more people stop at the same finished tower, the crane lays a floor in each one's colour ----
  mostFloors: 5,             // extra floors on one tower (more, and the nearest towers run out of the picture; 0 turns this off)
  floorSeconds: 1.3,         // laying one takes this long
  towerCalls: true,          // while somebody waits there alone, a dotted line joins the empty parking place to the nearest other person, in that person's colour
  calledCarry: true,         // ...and that person's truck carries the missing piece of the tower, in their own colour
  callSeconds: 10,           // it keeps asking the same person this long before it may turn to somebody nearer
  placeSide: 0.75,           // nothing is built this far to each side...
  placeFront: 1.35,          // ...and this far in front of a finished tower: the parking places are there (metres)
  floorSinkSeconds: 20       // with nobody about (restSeconds), they go again one by one, each taking this long, before the tower sinks
};

// The field: Wild Fruit's meadow (../wild-fruit/fruit/fruit-settings.js), with these changes.
window.CITY_FIELD = {
  cameraTiltDegrees: 15,     // (only until the depth camera measures it; with pretend people this is the view)
  grassHeight: 0.07,         // short grass, or the little trucks would be lost in it
  sunDirection: [-0.55, 0.8, 0.5],   // the sun over our left shoulder, so the fronts of the houses are lit
  flowerSize: 1.1,
  flowerCount: 250,
  farm: false,               // an empty field
  weather: false,            // (no storms yet)
  // rows of low hills behind the field, nearest first: where the bank starts and its top is (metres away), how low and
  // high its top gets, how many waves along it, and its colour
  hillRows: [
    { from: 14, to: 27, low: 0.15, high: 1.55, waves: 5, colour: "#5f9038", foot: "#4c812e" },
    { from: 34, to: 62, low: 0.6, high: 3.4, waves: 5, colour: "#5f9247" },
    { from: 80, to: 140, low: 2, high: 8.5, waves: 6, colour: "#6d9a63" }
  ],
  mountainHeight: 92,        // metres, for a peak of 1 below (they're about 700 m away)
  snowLine: 0.5,             // snow above this share of it
  peaks: [[-37, 0.6], [-29.5, 1], [-22, 0.62], [-15, 0.5], [-8.5, 0.3], [0, 0.24], [6, 0.2], [13, 0.52], [20, 1], [28, 0.66], [35, 0.92]],
                             // the mountains: degrees left (-) or right (+), and how tall (1 = mountainHeight)
  crowsEach: 3,              // crows following each truck...
  mostCrows: 8,              // ...and no more than this many in all, shared out
  crowWingspan: 0.42,        // metres
  truckLength: 0.5,          // metres
  farRoofs: 70,              // how many small roofs appear towards the hills when most of the field is city (0: none)
  carLength: 0.34,           // the little cars on the roads (metres)
  trackDash: 0.19,           // tracks: how long each dash is (metres)...
  trackGap: 0.15,            // ...the gap after it (much shorter, and the dashes run together far away)...
  trackWide: 0.06,           // ...how wide the line is...
  trackApart: 0.21,          // ...and how far apart the two lines are
  dirtWide: 0.3,             // how wide a dirt road is (metres)...
  highwayWide: 0.52          // ...and a highway
};
