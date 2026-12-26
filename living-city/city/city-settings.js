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
  growSeconds: [4, 12, 24, 60],  // standing there: seconds for each of the first three levels (the tower only grows by "juice", below)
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
  mostTrack: 160,            // the longest trail kept for one person (pieces)
  roadSeconds: 25,           // tracks to a spot take about this long to become a dirt road (and, once there's a tower, a paved one)
  roadPerTrip: 0.35,         // each later trip between the same two spots adds this much (1 = dirt road, 2 = highway)
  mostRoads: 24,             // more than this, and the least worn one goes
  roadFadeSeconds: 150       // a road to a spot that has gone fades away in this long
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
  crowsEach: 2,              // crows circling each truck...
  mostCrows: 8,              // ...and no more than this many in all
  crowWingspan: 0.42,        // metres
  truckLength: 0.5           // metres
};
