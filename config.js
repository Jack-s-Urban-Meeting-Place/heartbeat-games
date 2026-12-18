// ============================================================================
// Heartbeat Games settings
// ----------------------------------------------------------------------------
// This is the one place to change settings. The launcher reads the sensor
// IDs from this file too, so a replaced sensor only needs changing here.
// After editing, close the games (Alt + F4) and start them again.
// ============================================================================

window.HG_CONFIG = {
  // How players control the games:
  //   "camera"   the Orbbec Astra 2 depth camera watches the players' arms (no wristbands). The desktop
  //              shortcut also starts the depth helper (tools\depth-bridge). Players join by holding their
  //              arms out like wings: Player 1 on the left, Player 2 on the right.
  //   "sensors"  the Polar wrist sensors below, connected over Bluetooth by the launcher.
  controls: "camera",

  // With "camera": use the Astra's depth to keep players who overlap apart (true), or the colour camera alone, read
  // by Chrome itself, as in the first camera version (false: for comparing, e.g. how quick it feels).
  depthCamera: true,

  // The ID printed on each sensor, shown after "Polar Sense" (8 characters). (Only used with "sensors".)
  sensors: { 1: "22B4EA3A", 2: "22B27C35" },

  // Motion samples per second in fast motion mode: 52, 104, 208 or 416.
  sampleRate: 416,

  // Default length of a game round, in seconds (a game can choose its own).
  roundSeconds: 30,

  // Left on all session (camera mode): after this many hours the page reloads itself the next time the menu is
  // showing, clearing anything the browser has built up (0 = never). Wild Fruit has its own: fruit-settings.js.
  refreshAfterHours: 2
};
