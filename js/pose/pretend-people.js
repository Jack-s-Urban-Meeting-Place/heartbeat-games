// pretend-people.js — made-up skeletons for testing without a camera.
// Two "players" take turns standing still, flying (arms out, leaning left and
// right) and climbing (hands up, reaching one after the other), and a smaller
// person walks past in the background (too far away to be a player).
// Each body is 33 points in the same form the real tracker gives.
//
// (Copied from JUMP's Detection Games project, pose/ folder, where it was made and tested for the Heartbeat
// Games' camera mode. Both are MIT-licensed JUMP projects. A fix here may be worth making there too.)

class PretendPeople {
  // game: "fly" (Fly Together, ?camera=pretend) or "climb" (Climb Together, ?camera=pretend-climb)
  constructor(game = "fly") {
    // A short "script" for each player: [seconds, what they do]
    // Fly Together: stand, hold wings out level (joins, and the nest's first step), lean left (the nest's second
    // step), level again (3, 2, 1), then fly, banking both ways. The plans repeat.
    // Climb Together: arms out to join, then (from about 7 s, when a test presses Start) the escape's checklist:
    // hands up and still, climb on the spot, climb to the left, climb to the right, freeze; then climb, stopping now
    // and then to freeze (for the cat and the crow), and steering both ways.
    // (Long steps: a test browser without a graphics card can run the game at half speed.)
    const climb = [[2, "still"], [3, "level"], [2, "still"], [10, "handsup"], [12, "climb"], [12, "climbleft"], [12, "climbright"],
      [8, "handsup"], [16, "climb"], [5, "handsup"], [10, "climbleft"], [5, "handsup"], [10, "climbright"], [5, "handsup"], [60, "climb"]];
    this.scripts = game === "climb" ? [
      { x: 0.4, scale: 0.09, plan: climb },
      { x: 0.6, scale: 0.085, plan: climb }
    ] : [
      { x: 0.3, scale: 0.09, plan: [[2, "still"], [6, "level"], [5, "left"], [8, "level"], [60, "fly"]] },
      { x: 0.7, scale: 0.085, plan: [[2.5, "still"], [5.5, "level"], [5, "left"], [8, "level"], [60, "fly"]] }
    ];
  }

  poses(t) {
    this.now = this.actionAt(this.scripts[0].plan, t).name;      // (what Player 1 is doing: for tests)
    const bodies = [];
    this.scripts.forEach((script, i) => {
      const action = this.actionAt(script.plan, t);
      if (action.name === "gone") return;
      bodies.push(makeSkeleton({
        cx: script.x + 0.03 * Math.sin(t * 0.4 + i),
        shoulderY: 0.3,
        scale: script.scale,
        action: action.name,
        time: action.time,
        speed: i === 0 ? 1 : 0.8
      }));
    });
    // someone walking past far behind (small)
    const walkX = ((t * 0.05) % 1.3) - 0.15;
    bodies.push(makeSkeleton({ cx: walkX, shoulderY: 0.42, scale: 0.03, action: "still", time: t, speed: 1 }));
    return bodies;
  }

  actionAt(plan, t) {
    const total = plan.reduce((sum, [seconds]) => sum + seconds, 0);
    let left = t % total;
    for (const [seconds, name] of plan) {
      if (left < seconds) return { name, time: left };
      left -= seconds;
    }
    return { name: "still", time: 0 };
  }
}

// Builds a stick figure facing the camera. The person's LEFT side is on the
// picture's RIGHT (higher x), just like a real camera picture before mirroring.
// The body is designed in SHOULDER WIDTHS around the middle of the shoulders
// (dx right, dy down), then placed in the picture. The picture is 16:9, so a
// step down is scaled by 16/9 to keep the body's proportions right.
const PRETEND_PICTURE_ASPECT = 16 / 9;

function makeSkeleton({ cx, shoulderY, scale: s, action, time, speed }) {
  const place = (dx, dy) => ({ x: cx + dx * s, y: shoulderY + dy * s * PRETEND_PICTURE_ASPECT, z: 0, v: 0.99 });
  const points = Array.from({ length: 33 }, () => place(0, -0.8));   // face points sit near the nose
  const set = (i, [dx, dy]) => { points[i] = place(dx, dy); };
  set(0, [0, -0.9]);                       // nose
  set(11, [0.5, 0]);                       // left shoulder
  set(12, [-0.5, 0]);                      // right shoulder
  set(23, [0.35, 1.6]);                    // hips
  set(24, [-0.35, 1.6]);
  set(25, [0.35, 2.5]);                    // knees
  set(26, [-0.35, 2.5]);
  set(27, [0.35, 3.3]);                    // ankles
  set(28, [-0.35, 3.3]);

  let leftWrist, rightWrist;
  if (action === "level" || action === "left") {
    // arms out and still: level, or leaning left (left hand lower), as the nest's checklist asks
    const lean = action === "left" ? 0.4 : 0, reach = 1.6;
    leftWrist = [0.5 + reach * Math.cos(lean), reach * Math.sin(lean)];
    rightWrist = [-0.5 - reach * Math.cos(lean), -reach * Math.sin(lean)];
  } else if (action === "fly") {
    // arms out, leaning left and right like a bird banking
    const lean = 0.45 * Math.sin(time * 0.9 * speed);     // radians, + = left hand lower
    const reach = 1.6;
    const flap = 0.15 * Math.sin(time * 6);
    leftWrist = [0.5 + reach * Math.cos(lean), reach * Math.sin(lean) + flap];
    rightWrist = [-0.5 - reach * Math.cos(lean), -reach * Math.sin(lean) + flap];
  } else if (action === "climb" || action === "climbleft" || action === "climbright") {
    // hands up, reaching one after the other; to one side: reaching that way and leaning a little
    const phase = time * 2 * Math.PI * 1.1 * speed;
    const side = action === "climbleft" ? 0.45 : action === "climbright" ? -0.45 : 0;   // + = the person's left
    leftWrist = [0.35 + side, -(1.2 + 0.45 * Math.sin(phase))];
    rightWrist = [-0.35 + side, -(1.2 + 0.45 * Math.sin(phase + Math.PI))];
    for (const i of [0, 11, 12]) points[i] = { ...points[i], x: points[i].x + side * 0.3 * s };
  } else if (action === "handsup") {
    // hands up and still (the escape's first step, and freezing to hide)
    leftWrist = [0.35, -1.2];
    rightWrist = [-0.35, -1.2];
  } else {
    // arms down by their sides
    leftWrist = [0.6, 1.4];
    rightWrist = [-0.6, 1.4];
  }
  set(15, leftWrist);
  set(16, rightWrist);
  set(13, [(0.5 + leftWrist[0]) / 2, leftWrist[1] / 2 + 0.1]);     // elbows halfway
  set(14, [(-0.5 + rightWrist[0]) / 2, rightWrist[1] / 2 + 0.1]);
  for (const i of [17, 19, 21]) set(i, leftWrist);                  // hand points
  for (const i of [18, 20, 22]) set(i, rightWrist);
  return points;
}
