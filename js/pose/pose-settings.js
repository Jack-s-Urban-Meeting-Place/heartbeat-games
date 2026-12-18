// pose-settings.js: every setting for camera mode's skeleton tracking, in one place.
// (Camera mode: a camera watches the players instead of wrist sensors. See js/camera-mode.js.)
// "Shoulder widths" are the measuring stick for body movements, so the same numbers work
// for a small child near the camera and an adult further away.
// (Started from the same file in JUMP's Detection Games project; the camera and look settings are new here.)

window.POSE_SETTINGS = {
  // ---- The camera ----
  preferCamera: /orbbec|astra/i,  // use a camera whose name matches this if one is plugged in (the Orbbec Astra 2),
                                  // else the computer's usual camera. "?camera=<part of a name>" in the address picks another.
  avoidCamera: /depth|\bir\b|infrared/i,   // ...but not its depth or infrared picture
  cameraWidth: 1280,              // a bigger picture helps find people further away
  cameraHeight: 720,
  mirror: true,                   // show it like a mirror (natural for a screen facing the players)

  // ---- The Orbbec depth helper (tools/depth-bridge/): used when it's running, else the colour camera alone ----
  depthUrl: "ws://localhost:8790",   // where the helper is (this computer only)
  depthWaitMs: 1500,              // how long to look for it when camera mode starts
  // (the helper finds the skeletons itself: its settings, e.g. which model, are in tools/depth-bridge/settings.py)

  // ---- The tracker (Google MediaPipe Pose, runs in the browser) ----
  model: "full",                  // "lite" = fastest, "full" = balanced, "heavy" = most accurate but slow
  maxPeople: 4,                   // how many bodies to look for at once (players AND people walking past)

  // ---- Who counts as a player ----
  maxPlayers: 2,
  minShoulderWidth: 0.035,        // people smaller than this (share of picture width) are too far away to play
  joinWithArmsOut: true,          // hold your arms out like a bird to become a player
  joinSeconds: 1.0,               // ...for this long
  leaveSeconds: 2.0,              // a player who disappears this long gives up their spot
  matchDistance: 0.15,            // how far a body can move between frames and still be "the same person"

  // ---- Reading the movements ----
  armsOutSpan: 2.4,               // wrist-to-wrist distance (in shoulder widths) that counts as "arms out"
  armsOutMaxRaise: 1.0,           // wrists must be within this many shoulder widths above/below the shoulders
  tiltMaxDegrees: 40,             // tilt is capped here
  tiltSmoothing: 0.3,             // 0-1: lower = smoother but slower to react
  climbThreshold: 1.0,            // hand speed (shoulder widths per second) that counts as climbing
  climbSmoothing: 0.15,           // 0-1: lower = smoother
  climbLeanGain: 2.5,             // climbing, steering: the hips-to-hands lean is multiplied by this (a sideways reach of a
                                  // few degrees should steer; the games learn each player's "left" anyway)
  flapThreshold: 1.5,             // both hands moving up and down together this fast = a flap

  // ---- The pretend wrist sensor (what the games receive, as from a real Polar sensor) ----
  sensorRate: 52,                 // readings a second, like the Polar sensor
  climbSwingDegrees: 35,          // how far the pretend arm swings while climbing (as in keyboard.js)
  sensorNoise: 20,                // small constant jiggle, like a real sensor (milli-G)
  idleNoise: 3,                   // a free player spot sends "a sensor lying on a table" (the games leave it out)

  // ---- The little camera picture in the corner ----
  showDelay: false,               // (true while testing delay) true (or "&delay" in the page's address) = show how old the camera picture is when the
                                  // game uses it, and the game's frame time, on the little picture (for checking delay)
  previewWidth: 0.24,             // its width, as a share of the screen's width
  showCameraPicture: true,        // false = stick figures only, on a dark background (no picture of anyone shown)
  playerColors: ["#e0662b", "#7a4fd6"],   // Player 1 orange, Player 2 purple (the games' colours)
  bystanderColor: "#c8c2bb"
};
