// quality.js — keeps Wild Fruit smooth on whatever computer runs it.
//
// The meadow can be drawn at several quality levels (fruit-settings.js, qualityLevels): how many pixels are drawn,
// how smooth the edges are, how much grass, flowers and rain, how sharp the shadows. When the game opens, it:
//   1. measures how often the screen shows a new picture (60 a second on most TVs, 30 on some at 4K),
//   2. gets every shader ready (so nothing has to be prepared mid-game, which would cause a hitch),
//   3. tries the levels from the best down, about 1.5 seconds each, and keeps the first one that keeps up with the
//      screen with room to spare (a storm and a crowd of fruit cost more than the empty meadow it tests on).
// While playing, if frames start coming late for a few seconds, it steps down one level (never up: each change
// costs a small hitch itself). The game is left on all session, so a few seconds' test at the start is worth it.
//
// The level names are shown in the setup view (key D) and the browser's console.

class QualityGovernor {
  // apply(level): sets one of settings.qualityLevels (an object) on the meadow.
  constructor(settings, apply, onStatus = () => {}) {
    this.settings = settings;
    this.levels = settings.qualityLevels;
    this.apply = apply;
    this.onStatus = onStatus;
    this.level = Math.min(settings.startQuality || 0, this.levels.length - 1);
    this.phase = settings.autoQuality ? "refresh" : "fixed";
    this.times = [];                                   // frame lengths (ms) for the current measurement
    this.lastFrame = 0;
    this.screenMs = 16.7;                              // how long the screen shows each picture (measured)
    this.lateSince = null;
    this.lastChange = 0;
    this.apply(this.levels[this.level]);
  }

  get name() { return this.levels[this.level].name; }
  get testing() { return this.phase === "refresh" || this.phase === "test" || this.phase === "settle"; }

  // Call once per frame, before drawing. Returns true while the start-up test is still running.
  frame(now) {
    const ms = this.lastFrame ? now - this.lastFrame : 0;
    this.lastFrame = now;
    if (!ms || ms > 500) return this.testing;          // (the first frame, or the page was hidden)
    const s = this.settings;
    if (this.phase === "refresh") {
      // 1. the screen's own pace: the quickest frames of the first second (drawing the meadow can only make frames
      //    longer, so the quickest ones are the screen's own picture length)
      this.times.push(ms);
      if (this.times.length >= 60) {
        const sorted = [...this.times].sort((a, b) => a - b);
        this.screenMs = sorted[Math.floor(sorted.length * 0.1)] > 25 ? 33.3 : 16.7;
        this.times = [];
        this.phase = "settle"; this.phaseStart = now;
        this.onStatus(`Screen: ${Math.round(1000 / this.screenMs)} pictures a second. Testing the quality levels…`);
      }
    } else if (this.phase === "settle") {
      if (now - this.phaseStart > 400) { this.phase = "test"; this.phaseStart = now; this.times = []; }   // (let a change settle)
    } else if (this.phase === "test") {
      this.times.push(ms);
      if (now - this.phaseStart > s.qualityTestSeconds * 1000) {
        const sorted = [...this.times].sort((a, b) => a - b);
        const typical = sorted[Math.floor(sorted.length / 2)], slow = sorted[Math.floor(sorted.length * 0.9)];
        const keepsUp = typical < this.screenMs * 1.15 && slow < this.screenMs * s.qualitySpare;
        console.log(`Wild Fruit quality "${this.name}": typical frame ${typical.toFixed(1)} ms, slow ${slow.toFixed(1)} ms → ${keepsUp ? "keeps up" : "too slow"}`);
        if (keepsUp || this.level === this.levels.length - 1) {
          this.phase = "play"; this.lastChange = now; this.times = [];
          this.onStatus(`Quality: ${this.name}${keepsUp ? "" : " (the lowest)"}`);
        } else {
          this.level++; this.apply(this.levels[this.level]);
          this.phase = "settle"; this.phaseStart = now;
        }
      }
    } else if (this.phase === "play" && s.autoQuality) {
      // while playing: frames late for a few seconds in a row → one level down
      const late = ms > this.screenMs * 1.5;
      this.times.push(late ? 1 : 0);
      if (this.times.length > 90) this.times.shift();
      const lateShare = this.times.reduce((a, b) => a + b, 0) / this.times.length;
      if (this.times.length >= 90 && lateShare > s.qualityLateShare && now - this.lastChange > 8000 && this.level < this.levels.length - 1) {
        this.level++; this.apply(this.levels[this.level]);
        this.lastChange = now; this.times = [];
        console.log(`Wild Fruit: frames were coming late (${Math.round(lateShare * 100)}%), so quality is now "${this.name}"`);
        this.onStatus(`Quality: ${this.name} (stepped down while playing)`);
      }
    }
    return this.testing;
  }
}
