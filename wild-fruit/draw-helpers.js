// draw-helpers.js — small drawing tools shared by every scene, plus the
// cute cartoon face that every character wears.
//
// SCENES is the list every scene file adds itself to (see themes/*.js).

window.SCENES = window.SCENES || {};

// A random-number maker that gives the SAME numbers every time for the same seed.
// Scenes use it so shelves, skylines and seaweed don't change every frame.
function makeRandom(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fillEllipse(ctx, cx, cy, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(cx, cy, Math.max(0, rx), Math.max(0, ry), 0, 0, Math.PI * 2);
  ctx.fill();
}

// Soft dark oval on the floor under a character.
function groundShadow(ctx, cx, y, width) {
  fillEllipse(ctx, cx, y, width * 0.55, width * 0.12, "rgba(0,0,0,0.22)");
}

// Makes things "pop" in: overshoots a little past 1, then settles.
function easeOutBack(x) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

// The cartoon face. Eyes open + smile when awake (a face was seen),
// eyes closed + floating "z" when asleep (person turned away).
// ink = colour of the mouth and closed eyes (use a light colour on dark things).
function drawCuteFace(ctx, x, y, size, track, t, ink = "#2a1a1a") {
  const eyeGap = size * 0.3;
  const eyeR = size * 0.13;
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1.5, size * 0.045);

  // rosy cheeks
  fillEllipse(ctx, x - size * 0.42, y + size * 0.14, size * 0.1, size * 0.06, "rgba(255,110,140,0.45)");
  fillEllipse(ctx, x + size * 0.42, y + size * 0.14, size * 0.1, size * 0.06, "rgba(255,110,140,0.45)");

  if (track.awake) {
    const blinking = (t + track.seed * 7) % 4 < 0.13; // a quick blink every 4 seconds
    for (const side of [-1, 1]) {
      const ex = x + side * eyeGap;
      if (blinking) {
        ctx.beginPath();
        ctx.moveTo(ex - eyeR, y);
        ctx.lineTo(ex + eyeR, y);
        ctx.stroke();
      } else {
        fillEllipse(ctx, ex, y, eyeR, eyeR * 1.15, "#ffffff");
        const px = ex + track.lookX * eyeR * 0.4;
        fillEllipse(ctx, px, y + eyeR * 0.15, eyeR * 0.62, eyeR * 0.7, "#151515");
        fillEllipse(ctx, px - eyeR * 0.2, y - eyeR * 0.15, eyeR * 0.2, eyeR * 0.2, "#ffffff");
      }
    }
    // smile
    ctx.beginPath();
    ctx.arc(x, y + size * 0.1, size * 0.17, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else {
    // sleeping: closed eyes, little "o" mouth, and floating z's
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(x + side * eyeGap, y - eyeR * 0.3, eyeR, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(x, y + size * 0.22, size * 0.05, 0, Math.PI * 2);
    ctx.stroke();
    const rise = (t * 0.4 + track.seed) % 1;
    ctx.globalAlpha *= 1 - rise;
    ctx.fillStyle = ink;
    ctx.font = `bold ${Math.round(size * 0.3 * (0.6 + rise))}px sans-serif`;
    ctx.fillText("z", x + size * 0.45 + rise * size * 0.3, y - size * 0.35 - rise * size * 0.6);
  }
  ctx.restore();
}
