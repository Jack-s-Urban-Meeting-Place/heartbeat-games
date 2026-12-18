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
// Does nothing when the page is opened straight from the folder (file://: there's no helper to write the log).
// ============================================================================

window.HealthReport = {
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
