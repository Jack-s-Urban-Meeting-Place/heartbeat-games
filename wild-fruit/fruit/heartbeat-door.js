// heartbeat-door.js — the way back from Wild Fruit to the Heartbeat Games menu (Wild Fruit is game 3 there).
//
// The Heartbeat Games menu opens Wild Fruit with  ?back=<the menu's address>  (and  &swap  at the studio, where the
// launcher must swap depth helpers: only one program can use the depth camera at a time). Then:
//   - the page's title starts "Heartbeat Games | P1:" like the games', so the launcher still knows its window
//     (for Alt + F4 and its other shortcuts);
//   - BACK (the Stream Deck's Ctrl + Alt + Shift + B, or 9 or Esc on the keyboard), or a game button (1 or 2), goes
//     back: it lets go of the colour camera, asks the launcher to swap helpers by adding "switch:games" to the
//     title, waits until the Heartbeat Games' helper answers, then opens the menu again.
// Opened on its own (no ?back), this does nothing.

(function heartbeatDoor() {
  const query = new URLSearchParams(location.search);
  const back = query.get("back");
  if (!back) return;
  const swap = query.has("swap");
  const baseTitle = "Heartbeat Games | P1:wildfruit | Wild Fruit";
  document.title = baseTitle;
  let leaving = false;

  // Let go of the colour camera, so the Heartbeat Games' helper can read the camera's calibration as it starts.
  function releaseCamera() {
    for (const video of document.querySelectorAll("video")) {
      if (video.srcObject) for (const track of video.srcObject.getTracks()) track.stop();
    }
  }

  async function goBack() {
    if (leaving) return;
    leaving = true;
    const message = document.getElementById("message");
    if (message) { message.textContent = "Back to the Heartbeat Games…"; message.classList.add("visible"); }
    if (!swap) { location.href = back; return; }
    releaseCamera();
    document.title = baseTitle + " | switch:games";
    // wait for the Heartbeat Games' helper (it serves the menu's page) to answer, then go
    const started = performance.now();
    for (;;) {
      try {
        await fetch(back, { mode: "no-cors", cache: "no-store" });
        if (performance.now() - started > 1500) break;    // (give the launcher a moment to stop this game's helper first)
      } catch (error) { /* not answering yet */ }
      await new Promise((resolve) => setTimeout(resolve, 700));
    }
    location.href = back;
  }

  window.addEventListener("keydown", (event) => {
    const studioButton = event.ctrlKey && event.altKey && event.shiftKey && /^(KeyB|Digit[1-2])$/.test(event.code);
    const plainKey = !event.ctrlKey && !event.altKey && !event.metaKey && /^(Escape|Digit9|Numpad9|Digit[1-2])$/.test(event.code);
    if (!studioButton && !plainKey) return;
    event.preventDefault();
    goBack();
  });
})();
