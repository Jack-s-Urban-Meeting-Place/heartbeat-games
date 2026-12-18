// load-heartbeat-creatures.js — loads the Heartbeat Games' own creatures (the crow, the cat, the chameleon) from
// their folder, ../games/lib/ (Wild Fruit lives inside the Heartbeat Games folder), into a page.
//
// Those files expect the 3D library as a global called THREE and put each creature on a global called HG
// (HG.Crow, HG.Cat, HG.Chameleon), and some of them use THREE the moment they load. So this hands them the
// library first, then loads them one after another:
//   await loadHeartbeatCreatures(THREE);     then   const crow = new HG.Crow({ style: "none" });

const HEARTBEAT_CREATURE_FILES = [
  "creature-kit.js", "glow.js",
  "crow-model.js", "crow.js",
  "cat-model.js", "cat.js",
  "chameleon-model.js", "chameleon.js"
];

function loadHeartbeatCreatures(THREE, folder = "../games/lib/") {
  window.THREE = THREE;                   // (the Heartbeat Games load three.js as a global; these files expect that)
  window.HG = window.HG || {};
  if (loadHeartbeatCreatures.done) return loadHeartbeatCreatures.done;
  loadHeartbeatCreatures.done = HEARTBEAT_CREATURE_FILES.reduce((previous, file) => previous.then(() =>
    new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = folder + file;
      script.onload = resolve;
      script.onerror = () => reject(new Error("couldn't load " + folder + file));
      document.head.appendChild(script);
    })), Promise.resolve());
  return loadHeartbeatCreatures.done;
}
