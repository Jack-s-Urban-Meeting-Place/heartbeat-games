// city-settings.js — the knobs for the 3D city scene, all in one place.
// Distances are in metres in the REAL room: the city is a tabletop-sized model
// laid on the room's floor, and a person standing on it raises skyscrapers about
// as tall as they are.

window.CITY_SETTINGS = {
  // ---- Finding people ----
  peopleFinder: "depth",   // "depth" = the Orbbec Astra 2 depth camera MEASURES where people stand and how tall
                           //           they are (start depth-bridge/start-depth-helper.bat first). If the
                           //           helper isn't running, the city uses "pose" instead.
                           // "pose"  = skeleton tracker on a webcam; works out distance from body size
                           // "blobs" = shape detector on a webcam; uses where the feet touch the floor
                           // (?pose or ?blobs at the end of the address picks one for a try)
  depthHelper: "ws://localhost:8792",  // where the depth helper answers
  levelHorizon: true,      // true: keep the city's horizon level even if the depth camera leans a little sideways
  depthHeightSmoothing: 0.15,  // 0→1: how quickly a tower follows someone raising or lowering their arms
  depthWalkedDistance: 0.3,    // metres someone must move before they count as a real person (never "furniture")
  maxPeople: 2,            // how many people the skeleton tracker looks for
  poseModel: "full",       // "lite" (fastest), "full" or "heavy" (most accurate)
  averageHeight: 1.7,      // metres. Everyone is assumed to be about this tall (1.7 m ≈ 5 ft 7 in)
  cameraHeight: 1.52,      // metres from the floor to the camera (1.52 m = 5 ft).
                           // Set to null to use the height from Room setup instead.
  startTilt: 10,           // degrees the camera points down, as a first guess (no Room setup)
  autoTilt: true,          // fine-tune the tilt from people's sizes (only without Room setup)
  matchDistance: 1.0,      // metres a person can move between frames and still be "the same person"
  positionSmoothing: 0.25, // 0→1: lower = smoother but slower to follow
  forgetAfterSeconds: 1.0, // how long someone can vanish before their tower shrinks
  handsUpBoost: 1.5,       // both hands above your head = tower this many times taller


  // ---- A real map (made by tools/fetch-map.py from OpenStreetMap) ----
  map: "boise-downtown",   // which map (a file in city3d/maps/). Set to "" for a made-up city instead
  mapAnchor: [43.6144, -116.2080],  // latitude, longitude of the spot placed in front of the camera (JUMP)
  mapAnchorDistance: 3.5,  // metres in front of the camera where that spot sits on the floor
  mapHeading: 35,          // compass direction the screen looks along (35 = up Boise's numbered streets,
                           // towards the North End; 125 = along Main Street; 0 = north)
  mapBlocksAcross: 10,     // how many city blocks fit across the bottom edge of the screen. The city's size is
                           // worked out from the camera's height and tilt, so this holds wherever the camera is.
                           // Fewer = zoomed in (bigger buildings); more = zoomed out (each step crosses more city).
                           // Set to 0 to use mapScale instead.
  viewTilt: null,           // degrees the screen's view looks down on the map, with JUMP (mapAnchor) in the middle
                           // of the screen. 90 = straight down. null = show it from the real camera's own angle.
  mapBlockSpacing: 115,    // real metres from one street to the next (downtown Boise's blocks: about 115 m)
  mapScale: 1 / 110,       // used when mapBlocksAcross is 0: 1/110 makes a 100 m city block about 0.9 m of floor
  mapHeightBoost: 1.6,     // buildings this many times taller than true scale (true scale looks very flat)
  mapTreesPerSquareMetre: 40,
  mapGroundColor: "#eef0f2",   // the ground between streets (lots, parking)
  mapStreetColor: "#b6bac1",
  mapWaterColor: "#a9c3d9",

  // ---- City size (both kinds), and the made-up city layout (when there is no map) ----
  blockSize: 0.7,          // one city block, edge to edge
  roadWidth: 0.25,         // gap between blocks
  cityWidth: 18,           // how far the city reaches left-right
  cityStart: 0.6,          // how far in front of the camera the city begins
  cityDepth: 26,           // how far back it goes
  lowMin: 0.05,            // short buildings: smallest height
  lowMax: 0.28,            //                 tallest height
  parkChance: 0.07,        // share of blocks that are little parks with trees
  backdropFrom: 14,        // beyond this distance the city becomes a taller "downtown" skyline
  backdropMin: 0.5,
  backdropMax: 1.7,
  seed: 11,                // change for a different city layout

  // ---- How people raise towers ----
  buildOutline: true,      // with the depth camera: buildings rise to each person's outline, so people see
                           // themselves built out of buildings (like a mirror). false: towers around their feet
  outlineDepth: 0.5,       // metres: how deep a strip of floor (where the person stands) takes part in their outline
  raiseRadius: 0.45,       // buildings this close to a person's feet become skyscrapers
  swellRadius: 0.95,       // buildings this close rise a little (a skyline swells around them)
  towerScale: 1.1,         // tower height compared with the person's height
  springStrength: 0.06,    // how quickly buildings chase their new height
  springDamping: 0.84,     // lower = bouncier
  tintFadeSeconds: 4,      // how long a tower keeps its colour after the person leaves
  tints: ["#f26b52", "#4d94f2", "#f2b33a", "#5cc46a", "#ac6cf2", "#f27fb2"],

  // ---- Look ----
  skyColor: "#f3f4f6",
  roadColor: "#c9cbcf",
  fogNear: 9,              // things start fading into the haze here...
  fogFar: 30,              // ...and are gone here
  shadows: true,           // turn off on slow computers
  windowStyleWeights: [5, 2, 2, 2],  // how common each window style is: grid, ribbon, fins, curtain glass
  topChance: 0.3,          // share of buildings with a shaped top (setback, spire, pyramid or rooftop machinery)
  topsAbove: 0.3,          // tops show only on buildings taller than this (metres), so they appear as one grows
  windowsAbove: 0.32,      // only parts higher than this get windows (keeps the low city plain)
  floorHeight: 0.05,       // window grid size
  columnWidth: 0.035
};
