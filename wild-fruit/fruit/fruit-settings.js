// fruit-settings.js — every knob for "Wild Fruit" (game 3 of the Heartbeat Games): the fruit meadow game
// (wild-fruit.html) and its Game Lab (wild-fruit-lab.html). Distances are in metres in the REAL room: the meadow is laid on the room's floor,
// and each person becomes a fruit about as tall as they are.

window.FRUIT_SETTINGS = {
  // ---- The camera (used until the depth camera measures the real floor) ----
  cameraHeight: 2.02,        // 79-80 inches above the floor, on top of the TV
  cameraTiltDegrees: 34,     // pointing well down (measured on the real mount, 2026-12-16), so small children close by are seen
  cameraFovDegrees: 75,      // the Astra 2's colour camera sees about 75° side to side
  // The TV view is two cameras, like a stage set (tv-view.js): the meadow and the fruit are seen exactly as the real
  // camera sees them (so small children close to the screen are in it), and the far hills, mountains and sky come
  // from a second camera looking out at the horizon, shown in the top band of the screen.
  skyBand: 0.27,             // share of the screen, from the top, that shows the far scenery
  skyBlend: 0.12,            // how soft the blend between the meadow and the far scenery is
  horizonFromTop: 0.17,      // where the horizon sits in that band (share of the screen from the top)
  nearLiftDegrees: 4,        // tilt the meadow's camera up a touch from the real one (0 = an exact mirror)
  mirror: true,              // like a mirror: step to your left, your fruit moves to the left of the screen

  // ---- Finding people (the depth camera helper: depth-bridge/start-depth-helper.bat) ----
  depthHelper: "ws://localhost:8792",
  depthHeightSmoothing: 0.15,
  depthWalkedDistance: 0.3,  // metres someone must move before they count as a real person (never "furniture")
  confirmWalkers: false,     // false: anyone standing still for ~20 s is learned as furniture by the depth helper
                             // (their rock then simply carries on as a furniture rock). This also stops flickering
                             // tables being mistaken for people who "walked" and never learned.
  tints: ["#f26b52", "#4d94f2", "#f2b33a", "#5cc46a", "#ac6cf2", "#f27fb2"],   // (needed by depth-people.js)

  // ---- Fruit arms copy people's arms (skeleton tracking on the Astra's colour camera: skeleton-arms.js) ----
  armsFromSkeletons: true,   // false: the fruit swing their arms (and legs) by themselves
  armFilter: true,           // leave out sudden arm jumps that go straight back (the tracker's mistakes, not the person's)
  armLongest: 0.95,          // an upper arm or forearm longer than this in the picture can't be right (1 = as long as the body from
                             // shoulders to hips; real ones are about 0.5 to 0.65), so the fruit's arm stays where it was
  armJumpDegrees: 90,        // a turn bigger than this between two of the tracker's answers waits for the next answer to
                             // agree (~0.1 s) before the fruit copies it. Smaller = steadier, but quick arms arrive late
  armKeepGoing: 1.5,         // an arm already turning that way may turn further at once: this many times its last turn is added
  legsFromSkeletons: false,  // true: the fruit's legs copy people's legs too (tried 2026-12-16: looked odd, so off)
  legDepthTrust: 0.6,        // how much to believe the tracker's guess of how far forward a knee or foot is (0-1)
  requireSkeleton: true,     // a new fruit only appears for someone the skeleton tracker sees (stops tables and chairs
                             // in the background turning into fruit). Ignored when skeleton tracking isn't running.
  poseModel: "lite",         // MediaPipe pose model: "lite" (quickest), "full" or "heavy" (most accurate)
  trackerInBackground: true, // find skeletons in a background worker, so drawing never waits for it (false = the old way:
                             // each new camera picture held up a frame by ~30 ms, and the meadow stuttered)
  trackerOn: "processor",    // the background tracker uses the "processor" (leaves the graphics card free for the meadow;
                             // ~80 ms a picture, so arms update ~12 times a second, eased) or the "graphics card"
  maxSkeletons: 4,           // how many people's skeletons to look for at once
  preferCamera: /orbbec|astra/i,          // which camera to use for skeletons (by its name)...
  avoidCamera: /depth|\bir\b|infrared/i,  // ...and never one of these (the Astra's depth and infrared cameras)

  // ---- Fruit characters ----
  fruits: ["apple", "pear", "banana", "grapes", "carrot",
           "strawberry", "pineapple", "watermelon", "aubergine", "corn", "broccoli", "pumpkin"],   // each new person gets one of
                             // these at random, one that nobody else is while there are any left
  fruitHeightShare: 0.95,    // a fruit (with its legs) stands this tall compared with the person
  minFruitHeight: 0.8,       // ...but never smaller than this (small children) or bigger than this:
  maxFruitHeight: 2.0,
  walkStepLength: 0.55,      // metres per step: how fast the legs swing for a given walking speed
  blinkEverySeconds: 4,
  colourVariety: { hue: 0.015, saturation: 0.1, lightness: 0.05 },    // how different each fruit's colours can be
  newFruitFromRock: true,    // a rock that wakes up comes out as a different fruit
  lookAround: true,          // fruit watch another fruit or a crow with their eyes...
  lookEverySeconds: [2, 5],  // ...and pick something new to watch after this many seconds (shortest, longest)

  // ---- Gestures (with skeleton tracking): arms out = a crow lands on your hand, one arm up = a toothy grin,
  //      both arms up = singing with music notes. Holding a gesture never turns you to stone. ----
  noteEverySeconds: 0.4,     // a new music note this often while singing
  noteSeconds: 2.6,          // how long each note floats before it fades away
  noteSize: 0.18,            // metres
  singingRock: true,         // sing (both arms up) and hold still: you turn into a singing rock with tiny eyes...
  rockNoteSize: 0.5,         // ...and tiny notes (this share of a normal note's size)
  crowArmWingspan: 0.7,      // a crow landing on a hand or head is smaller than one on the ground (metres)
  crowFlockWingspan: 0.5,    // ...and the ones that squeeze in along the arms smaller still
  crowOnArmAfterSeconds: 1.2,// arms held out this long and a crow comes to land on a hand
  crowFlockEverySeconds: 2.5,// keep holding your arms out: another crow lands this often...
  maxCrowsOnArms: 12,        // ...up to this many (hands, arms, shoulders and head)
  crowScareSpeed: 0.35,      // walk faster than this (metres per second) and the crows on you scatter

  // ---- Garlands: two people who move their arms in time grow a garland of flowers between them (garlands.js) ----
  garlands: true,            // false = no garlands
  garlandReach: 4,           // metres: people further apart than this can't join up
  garlandWindow: 2.5,        // seconds of movement compared (longer = harder to fool, slower to start)
  garlandMoved: 0.12,        // how much hands must move about to count as moving (more = only big movements count)
  garlandMatch: 0.7,         // how alike two people's movements must be (1 = exactly) for the garland to grow...
  garlandKeepMatch: 0.55,    // ...and, once it has joined up, to keep it
  garlandLag: 0.2,           // seconds one may be behind the other and still be "in time"
  garlandGrowSeconds: 9.5,   // moving in time from nothing to every flower open takes this long (joined up at half of it)
  garlandFadeSeconds: 6,     // out of time, a whole garland takes this long to draw back (longer = more garlands by accident)
  garlandShoot: 0.08,        // two people both moving, but not in time, get a shoot this long (share of a whole garland)
  garlandSag: 0.14,          // how far it hangs down in the middle (share of the distance between the hands)
  garlandThick: 0.02,        // metres: half the vine's thickness
  garlandFlowerSize: 0.26,   // metres across
  garlandColours: { apple: "#ff5a4f", pear: "#f6ffb0", banana: "#ffe03d", grapes: "#c07bff", carrot: "#ff9a2e",
                    strawberry: "#ff8fb0", pineapple: "#ffd23d", watermelon: "#ff6f7d", aubergine: "#b98cff", corn: "#fff07a", broccoli: "#ffffff", pumpkin: "#ffb14a" },   // (each fruit's flowers)

  // ---- Garland show: while the meadow is empty, two pretend fruit show how a garland is made (garland-show.js) ----
  garlandShow: true,         // false = the empty meadow stays empty
  garlandShowAfter: 12,      // seconds the meadow must be empty before the two walk in
  garlandShowEvery: 25,      // seconds of peace between one show and the next
  garlandShowFruits: ["apple", "banana", "pear"],   // which fruit play in it (raised arms are hard to see on the carrot and grapes)

  // ---- Ladybird bridge: two neighbours who each hold out the arm nearest the other (ladybird-bridge.js) ----
  ladybirds: true,           // false = no bridges
  ladybirdReach: [0.9, 2.3], // how far an arm is lifted to count as reaching out (radians: 0 = hanging down, 1.57 = straight out, 3.14 = up)
  ladybirdKeep: [0.6, 2.65], // ...and, once there's a bridge, how far it can go down or up before it lets go
  ladybirdSteady: 0.6,       // to start, arms mustn't move faster than this (radians a second), so waving doesn't make bridges
  ladybirdHoldSeconds: 0.25,  // both must reach out this long
  ladybirdLetGoSeconds: 0.6, // an arm away this long lets go
  ladybirdGrowSeconds: 0.45, // how long the grass takes to join up
  ladybirdFlySeconds: 1.2,   // how long she takes to fly in
  ladybirdFar: 2.8,          // metres between two people, side to side, at most...
  ladybirdDeep: 1.5,         // ...and nearer or further from the screen
  ladybirdLevel: 0.2,        // the two arms must differ by this much (radians) before she walks
  ladybirdSpeed: 0.8,        // metres a second, when they differ a lot
  ladybirdClimbs: 1,         // 1 = she walks to the higher hand (-1 = to the lower one: only for a test)
  ladybirdLine: true,        // three or more in a row share one ladybird (false = one on each bridge)
  ladybirdHopSeconds: 0.8,   // how long she takes to fly over someone's head, from one hand to the other
  ladybirdRestSeconds: 4,    // in a row: with the same person this long, she goes to someone else who's calling (99 = they can keep her)
  ladybirdBuds: true,        // in a row, everybody has a bud above their head that opens when she comes (false = no buds, nothing to finish)
  ladybirdBudTall: 0.24,     // metres: the stalk above the head
  ladybirdBudLow: 0.4,       // ...and the stalk from the grass, for somebody whose head is outside the picture
  ladybirdBudSize: 0.2,      // metres: the closed bud
  ladybirdBudFlower: 0.4,    // metres across: the open flower
  ladybirdBudMemory: 5,      // seconds somebody can be out of the row (a tired arm) and still find their flower open
  ladybirdBloomSeconds: 6,   // when everybody has had her, the whole row is in flower this long; then the buds close again
  ladybirdFamily: 5,         // little ladybirds that can join her, one for each crossing
  ladybirdSize: 0.32,        // metres long (she's the hero: it must read from across the room)
  ladybirdGrass: 0.03,       // metres: half the grass's thickness

  // ---- Hold still = turn into a rock ----
  stillSeconds: 3,           // hold still this long and you start turning into a rock
  rockSeconds: 5,            // how long the change takes (fruit → lumpy fruit-rock → rock)
  wakeSeconds: 0.8,          // move again and you pop back into a fruit this fast
  stillTolerance: 0.15,      // metres you can sway and still count as "holding still" (more far away)
  armsStillDegrees: 25,      // moving an arm more than this (degrees) counts as moving (only with skeleton tracking)

  // ---- Crows: now and then one lands on the grass or a rock, and flies off when someone comes near ----
  crows: true,
  maxCrows: 3,
  crowEverySeconds: [15, 40],   // a new crow comes after somewhere between these many seconds
  crowScareDistance: 1.6,       // metres: anyone closer than this and the crow flies off
  crowVisitAfterSeconds: 5,     // someone who's been a rock this long gets a crow on their rock (it flies off when they move)
  crowWingspan: 1.3,            // metres (a real crow's is about 0.9; bigger reads better on the big screen).
                                // The crow is the Heartbeat Games' (../games/lib/crow.js).

  // ---- Butterflies: an answer for "lumps" the game hasn't decided about yet (butterflies.js) ----
  // Someone the depth camera sees but the skeleton tracker hasn't caught yet (running in, half hidden), or a thing
  // that might become a rock, gets a little cloud of butterflies that follows it. When it's decided (a fruit or a
  // rock) there's a poof of smoke and the butterflies fly off. Every new fruit appears in a poof.
  butterflies: true,         // false = no butterflies
  butterfliesFew: 5,         // butterflies round a lump when it's first seen
  butterfliesMany: 12,       // ...and when it's nearly decided
  lumpSureSeconds: 4,        // a lump seen moving this long counts as lumpSureShare of the way to decided
  lumpSureShare: 0.7,        // (holding still takes it the rest of the way: a rock at blobToRockSeconds, or a fruit)
  butterflySize: 0.2,        // metres from wing tip to wing tip (real ones are 5-10 cm; bigger reads on the big screen)
  butterflyTopSpeed: 4.5,    // metres a second: fast enough to keep up with someone running
  butterflyColours: ["#ff9a1f", "#ffe14d", "#ffffff", "#7fc8ff", "#ff8fc8", "#b38bff"],
  butterfliesMost: 150,      // never more than this many at once
  poofs: true,               // false = no puff of smoke when a fruit or rock appears
  poofSeconds: 0.9,          // how long the smoke takes to swell and fade
  poofPuffs: 9,              // soft puffs in each poof

  // With pretend people (no depth camera: a laptop, or online), the mouse is a person and W, A, D move its arms
  // (fruit/mouse-person.js, where its own numbers are). false = pretend people only.
  mousePerson: true,

  // ---- When the depth camera loses somebody (usually because a friend walks in front of them) ----
  hiddenSeconds: 6,          // their fruit waits this long while somebody stands between them and the camera (0 = it goes after 1.5 s)

  // ---- Rocks for the room's tables and chairs ----
  thingRocks: true,          // the depth camera's still things (tables, chairs) appear as rocks
  rockColor: "#8f8a80",
  blobToRockSeconds: 4,      // with skeleton tracking: a shape with no skeleton that stays put this long becomes a rock
                             // (a table the depth helper hasn't learned as furniture yet)
  stillShapeTolerance: 0.5,  // metres a table's middle may wander (as the camera sees more or less of it) and still be "still"
  rockKeepSeconds: 8,        // a table's rock stays this long after the camera stops seeing the table (no flicker)
  minRockWidth: 0.25,        // still things narrower than this (table edges, legs) don't become rocks
  maxRockHeight: 1.3,        // rocks are never taller than this (a tall shelf becomes a big boulder, not a spire)

  // ---- The meadow ----
  grassBlades: 70000,        // blades of grass near the camera (fewer = faster on slow computers)
  grassReach: 16,            // grass blades grow out to this distance; beyond, the ground is painted grass
  grassWidth: 12,            // ...and this wide each side at the far end
  grassHeight: 0.22,         // a blade's height (varies ±50%)
  flowerCount: 700,          // wildflowers in the grass (they sway with the grass)
  flowerSize: 1,             // 1 = about as tall as the grass; bigger = taller flowers with bigger heads
  windStrength: 1.0,         // 0 = still air, 1 = a gentle breeze, 2 = windy
  windSpeed: 1.0,
  pushGrassAside: true,      // fruit part the grass as they walk through it
  groundColor: "#5c8c37",
  grassBaseColor: "#3f6e2a",
  grassTipColor: "#a7cf6a",

  // ---- Far away: hills, mountains, sky ----
  hillsFrom: 45,             // the rolling hills start about here (the camera can't see further than ~10 m anyway)
  farm: true,                // a little farm far away: barn, silo, house, fields and a tractor (farm.js)
  farmAt: null,              // where, as [x, z] in metres (z negative = away from the screen); null = pick a good spot
  tractorSpeed: 2.5,         // metres per second round the wheat field
  mountainsAt: 650,          // how far away the snowy mountains are (metres)
  mountainHeight: 115,       // how tall the peaks are (metres)
  snowLine: 0.55,            // snow above this share of mountainHeight
  cloudCount: 14,

  // ---- Weather: now and then a little storm passes over: dark clouds roll in, the wind picks up, it rains for a
  //      few seconds, then it clears and a rainbow comes out (weather.js) ----
  weather: true,             // false = always sunny
  stormEverySeconds: [120, 120],  // a storm starts this many seconds after the last one started (shortest, longest).
                                  // A storm takes about 70 s, so with 120 there's about 50 s of sunshine between.
  firstStormAfterSeconds: null,   // a number = the first storm comes this soon after the page starts (null = as above)
  stormCloudsSeconds: 20,    // how long the dark clouds take to roll in
  rainSeconds: 12,           // how long it rains
  stormClearSeconds: 14,     // how long it takes to clear up again
  rainbowSeconds: 25,        // how long the rainbow stays (then fades)
  stormWind: 2.5,            // how many times windier it gets during the storm
  rainDrops: 5000,           // fewer = faster on slow computers
  lightning: true,           // a soft flash or two while it rains (there's no thunder)
  rainbow: true,
  rainbowAt: -30,            // where the rainbow's middle is, left (-) or right (+) of straight ahead, in metres far away
  rainbowSize: 330,          // the rainbow's radius (metres, as if 480 m away; bigger = wider and flatter)
  rainbowHeight: 68,         // how high its top reaches above the ground (metres; the TV's strip of sky is low)

  skyTopColor: "#5d9fe0",
  skyHorizonColor: "#d6ebf7",
  hazeColor: "#bcd6ec",      // distant things fade towards this (air haze)
  sunDirection: [-0.5, 0.8, -0.35],   // where the sunlight comes from

  // ---- Screen ----
  showFooter: true,
  showLogo: true,
  maxPixelRatio: 1.5,        // (the Game Lab only: the game itself uses the quality levels below)

  // ---- Smoothness: quality levels (quality.js). When the game opens it tests them, best first, and keeps the first
  //      that keeps up with the screen; while playing it steps down one if frames keep coming late. ----
  refreshAfterHours: 2,      // left on all session: reload after this many hours, the next time the meadow is empty
                             // for a minute (clears anything the browser has built up; 0 = never). A health line a
                             // minute goes to health-log.txt in the HeartbeatGames folder (../js/health-report.js).
  autoQuality: true,         // false = always use startQuality (no test, no stepping down)
  startQuality: 0,           // the best level to try (0 = the first below; 2 = start the test from "medium", etc.)
  lighterAfterCrash: true,   // after a graphics crash (white screen, sad face) the page reloads itself; true = then
                             // start one level lighter than the one that crashed (for 30 minutes)
  qualityTestSeconds: 1.5,   // how long each level is tried at the start
  qualitySpare: 1.25,        // a level keeps up if even its slow frames (1 in 10) are within this many screen pictures
  qualityLateShare: 0.2,     // while playing: step down if more than this share of the last 90 frames came late
  qualityLevels: [
    // renderWidth: at most this many pixels across are drawn (the picture is stretched to the screen: on a TV across the
    //   room 1920 looks sharp); smoothEdges: 4, 2 or 0; grass, flowers, rain: share of grassBlades, flowerCount, rainDrops;
    //   shadows: the shadow picture's size (bigger = crisper shadow edges)
    { name: "best",    renderWidth: 1920, smoothEdges: 4, grass: 1.0,  flowers: 1.0, rain: 1.0, shadows: 2048 },
    { name: "high",    renderWidth: 1600, smoothEdges: 4, grass: 0.8,  flowers: 1.0, rain: 0.8, shadows: 2048 },
    { name: "medium",  renderWidth: 1440, smoothEdges: 2, grass: 0.65, flowers: 0.8, rain: 0.6, shadows: 1024 },
    { name: "low",     renderWidth: 1280, smoothEdges: 2, grass: 0.5,  flowers: 0.6, rain: 0.5, shadows: 1024 },
    { name: "lower",   renderWidth: 1024, smoothEdges: 0, grass: 0.35, flowers: 0.5, rain: 0.4, shadows: 1024 },
    { name: "lowest",  renderWidth: 854,  smoothEdges: 0, grass: 0.25, flowers: 0.4, rain: 0.3, shadows: 512 }
  ],
  seed: 7                    // change for a different meadow (rocks, flowers, clouds)
};
