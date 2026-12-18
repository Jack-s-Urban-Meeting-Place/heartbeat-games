// wild-fruit.js — button 3: Wild Fruit. Everyone in front of the screen becomes a walking fruit in a sunny meadow;
// hold still and your fruit turns into a rock. It isn't a round-based game like the other two: it's its own page
// (wild-fruit/wild-fruit.html, made in JUMP's Detection Games project), with its own depth helper
// (wild-fruit/depth-bridge), because it uses the depth camera differently (a bigger play zone, the room's furniture).
//
// So instead of the usual START screen and round, `launch()` swaps over to it (app.js calls launch() for a game that
// has one, instead of opening its START screen):
//   - camera mode at the studio: lets go of the colour camera, then asks the launcher (heartbeat-launcher.ahk) to swap
//     depth helpers by adding "switch:fruit" to the page's title (the launcher watches the title); when Wild Fruit's
//     helper answers, the page goes there. BACK in Wild Fruit swaps back (wild-fruit/fruit/heartbeat-door.js).
//   - anywhere else (keyboard mode online, the wrist sensors): opens Wild Fruit straight away with pretend people.

(function () {
  const FRUIT_PAGE = "wild-fruit/wild-fruit.html";
  const FRUIT_HELPER = "http://localhost:8793/";      // Wild Fruit's depth helper serves this folder here
  const GIVE_UP_SECONDS = 40;                          // no launcher to swap helpers (opened by hand)? Say so after this

  // Let go of the colour camera, so Wild Fruit's helper can read the camera's calibration as it starts.
  function releaseCamera() {
    for (const video of document.querySelectorAll("video")) {
      if (video.srcObject) for (const track of video.srcObject.getTracks()) track.stop();
    }
  }

  let opening = false;
  async function launch() {
    if (opening) return;
    opening = true;
    const back = location.href;
    if (!HG.playingByCamera) {                         // (no depth camera here: pretend people play)
      location.href = FRUIT_PAGE + "?demo&back=" + encodeURIComponent(back);
      return;
    }
    HG.showNotice("Opening Wild Fruit…", GIVE_UP_SECONDS * 1000);
    releaseCamera();
    HG.setTitleNote(" | switch:fruit");               // (added to the page's title: the launcher sees it)
    const started = performance.now();
    while (performance.now() - started < GIVE_UP_SECONDS * 1000) {
      try {
        await fetch(FRUIT_HELPER + FRUIT_PAGE, { mode: "no-cors", cache: "no-store" });
        location.href = FRUIT_HELPER + FRUIT_PAGE + "?swap&back=" + encodeURIComponent(back);
        return;
      } catch (error) { /* Wild Fruit's helper isn't answering yet */ }
      await new Promise((resolve) => setTimeout(resolve, 700));
    }
    // Nobody swapped the helpers (the launcher isn't running): start again as we were
    HG.setTitleNote("");
    HG.showNotice("Wild Fruit didn't start: open the games with the Start Heartbeat Games shortcut.", 6000);
    setTimeout(() => location.reload(), 6000);
  }

  HG.registerGame({
    key: 3,
    name: "Wild Fruit",
    icon: "🍎",
    colour: "#e0533d",                                 // apple red (Fly Together is purple, Climb Together green)
    menuArt: "games/art/wild-fruit-menu.jpg",
    howTo: "Walk into the meadow to become a fruit. Hold still and you turn into a rock!",
    launch
  });
})();
