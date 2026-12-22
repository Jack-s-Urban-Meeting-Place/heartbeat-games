// ============================================================================
// health-report.js: for games left on all session (camera mode, where the depth helper serves the page).
// ----------------------------------------------------------------------------
// 1. A health line once a minute, written by the helper into health-log.txt in the HeartbeatGames folder (see
//    tools/depth-bridge/health_log.py, which also logs the computer's own numbers): how smoothly frames came (the
//    typical frame, how many were late, the worst), memory, and whatever the page adds (quality, counts, tracker speed).
//    If the games get jittery after hours, the log shows what changed, and when.
// 2. A quiet refresh: after refreshAfterHours, the page reloads itself the next time nobody is playing (for a whole
//    minute), clearing anything Chrome has built up over the hours. (Wild Fruit then re-tests its quality levels.)
// Used by heartbeat-games.html (js/app.js starts it) and wild-fruit/wild-fruit.html (fruit-main.js starts it).
// 1 and 2 do nothing when the page is opened straight from the folder (file://: there's no helper to write the log).
// 3. Graphics crashes (watchGraphics, since 2.36.5): if the graphics chip stops drawing for the page (Chrome shows a
//    white screen with a little sad face; the rest of the page keeps running), write it in the log and reload the page
//    after GRAPHICS_RELOAD_WAIT seconds, so the screen comes back by itself. Seen in the studio with four players in
//    Wild Fruit (built-in Intel graphics, which share the computer's memory).
// ============================================================================

const GRAPHICS_RELOAD_WAIT = 3;        // seconds after a graphics crash before reloading (Chrome needs a moment to reset)
const GRAPHICS_CRASH_MEMORY = 30;      // minutes a crash is remembered (across reloads): recentGraphicsCrashes() lists them

window.HealthReport = {
  // Write one line into health-log.txt now (only when the page came from the helper, http://).
  note(source, text) {
    console.warn(`${source}: ${text}`);
    if (!/^https?:$/.test(location.protocol)) return;
    fetch("/health", { method: "POST", body: `${source}: ${text}`, keepalive: true }).catch(() => {});
  },

  // The crashes remembered from the last GRAPHICS_CRASH_MEMORY minutes (this browser tab only): [{ at, ...remember }].
  recentGraphicsCrashes() {
    let list = [];
    try { list = JSON.parse(sessionStorage.getItem("hg-graphics-crashes") || "[]"); } catch (error) { list = []; }
    return list.filter((c) => Date.now() - c.at < GRAPHICS_CRASH_MEMORY * 60000);
  },

  // Watch a 3D canvas for a graphics crash.
  //   source: the log's name for the page; describe(): what was happening (text), e.g. how many players;
  //   remember(): a small object kept across the reload (e.g. the quality level), read back with recentGraphicsCrashes();
  //   reload(): true to reload the page to recover (false: wait for Chrome to give the drawing back by itself, e.g.
  //   with the wrist sensors, which a reload would disconnect).
  watchGraphics(canvas, { source, describe = () => "", remember = () => ({}), reload = () => true }) {
    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();                          // (tells Chrome we'd like the drawing back)
      let what = "", kept = {};
      try { what = describe(); } catch (error) { what = "(" + error.message + ")"; }
      try { kept = remember() || {}; } catch (error) { kept = {}; }
      const crashes = this.recentGraphicsCrashes();
      crashes.push({ at: Date.now(), ...kept });
      try { sessionStorage.setItem("hg-graphics-crashes", JSON.stringify(crashes)); } catch (error) { /* (private mode) */ }
      let reloading = true;
      try { reloading = reload(); } catch (error) { reloading = true; }
      this.note(source, `GRAPHICS CRASHED (${crashes.length} in the last ${GRAPHICS_CRASH_MEMORY} min)` +
        `${what ? "; " + what : ""}; ${reloading ? `reloading in ${GRAPHICS_RELOAD_WAIT} s` : "waiting for it to come back"}`);
      if (reloading) setTimeout(() => location.reload(), GRAPHICS_RELOAD_WAIT * 1000);
    });
    canvas.addEventListener("webglcontextrestored", () => this.note(source, "graphics came back"));
  },


  // source: a short name for the log ("games", "wild fruit"); extra(): more to say (text); idle(): true when nobody is
  // playing; refreshAfterHours: 0 = never refresh.
  start({ source, extra = () => "", idle = () => false, refreshAfterHours = 2 }) {
    if (!/^https?:$/.test(location.protocol)) return;
    const openedAt = performance.now();
    let times = [], last = 0, idleSince = null;
    const tick = (now) => {
      if (last && now - last < 5000) times.push(now - last);    // (a page hidden for a while isn't a slow frame)
      last = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    const send = (text) => fetch("/health", { method: "POST", body: `${source}: ${text}`, keepalive: true }).catch(() => {});

    setInterval(() => {
      const sorted = times.slice().sort((a, b) => a - b);
      times = [];
      const n = sorted.length;
      const typical = n ? sorted[Math.floor(n / 2)] : 0;
      const late = n ? sorted.filter((t) => t > Math.max(25, typical * 1.5)).length / n : 0;
      const memory = performance.memory ? `, memory ${Math.round(performance.memory.usedJSHeapSize / 1e6)} MB` : "";
      const hours = ((performance.now() - openedAt) / 3.6e6).toFixed(1);
      let more = "";
      try { more = extra(); } catch (error) { more = "(" + error.message + ")"; }
      send(`open ${hours} h; frames ${Math.round(n / 60)} a second, typical ${typical.toFixed(1)} ms, late ${Math.round(late * 100)}%, ` +
           `worst ${n ? sorted[n - 1].toFixed(0) : 0} ms${memory}${more ? "; " + more : ""}`);
    }, 60000);

    if (refreshAfterHours > 0) {
      setInterval(() => {
        let nobody = false;
        try { nobody = idle(); } catch (error) { nobody = false; }
        idleSince = nobody ? idleSince || performance.now() : null;
        const due = performance.now() - openedAt > refreshAfterHours * 3.6e6;
        if (due && idleSince && performance.now() - idleSince > 60000) {
          send(`quiet refresh after ${refreshAfterHours} hours (nobody playing)`);
          setTimeout(() => location.reload(), 500);
        }
      }, 5000);
    }
  }
};
