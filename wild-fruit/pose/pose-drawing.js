// pose-drawing.js — draws what the pose test page shows: stick figures with
// labels, a tilt dial, and a little graph of the pretend sensor's readings.

const PoseDrawing = {
  // One stick figure. colour: the player's colour (or grey for bystanders).
  skeleton(ctx, points, width, height, mirror, colour) {
    const X = (p) => (mirror ? 1 - p.x : p.x) * width;
    const Y = (p) => p.y * height;
    const shoulders = Math.hypot(
      (points[BODY.leftShoulder].x - points[BODY.rightShoulder].x) * width,
      (points[BODY.leftShoulder].y - points[BODY.rightShoulder].y) * height
    );
    ctx.lineCap = "round";
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(3, shoulders * 0.12);
    for (const [a, b] of BONES) {
      if (points[a].v < 0.3 || points[b].v < 0.3) continue;
      ctx.beginPath();
      ctx.moveTo(X(points[a]), Y(points[a]));
      ctx.lineTo(X(points[b]), Y(points[b]));
      ctx.stroke();
    }
    // head
    ctx.beginPath();
    ctx.arc(X(points[BODY.nose]), Y(points[BODY.nose]), shoulders * 0.4, 0, Math.PI * 2);
    ctx.stroke();
    // hands as dots
    ctx.fillStyle = colour;
    for (const i of [BODY.leftWrist, BODY.rightWrist]) {
      ctx.beginPath();
      ctx.arc(X(points[i]), Y(points[i]), ctx.lineWidth * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    return { headX: X(points[BODY.nose]), headY: Y(points[BODY.nose]) - shoulders * 0.6, size: shoulders };
  },

  // A label above someone's head, with an optional "joining" progress ring.
  label(ctx, x, y, text, colour, progress = null) {
    ctx.font = "bold 18px system-ui, sans-serif";
    const w = ctx.measureText(text).width + 20 + (progress !== null ? 26 : 0);
    ctx.fillStyle = "rgba(0,0,0,0.65)";
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 32, w, 28, 14);
    ctx.fill();
    ctx.fillStyle = colour;
    ctx.textAlign = "left";
    ctx.fillText(text, x - w / 2 + 10 + (progress !== null ? 26 : 0), y - 12);
    if (progress !== null) {
      const cx = x - w / 2 + 20;
      ctx.strokeStyle = "rgba(255,255,255,0.3)";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx, y - 18, 8, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = colour;
      ctx.beginPath(); ctx.arc(cx, y - 18, 8, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2); ctx.stroke();
    }
  },

  // A half-circle dial showing tilt (+ = leaning left, drawn as the needle tipping left).
  tiltDial(canvas, tilt, maxDegrees, colour) {
    const ctx = canvas.getContext("2d");
    const w = (canvas.width = 220);
    const h = (canvas.height = 120);
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h - 12;
    const r = h - 28;
    ctx.lineWidth = 8;
    ctx.strokeStyle = "rgba(128,128,128,0.3)";
    ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, 0); ctx.stroke();
    const angle = -Math.PI / 2 - (tilt / maxDegrees) * (Math.PI / 2);
    ctx.strokeStyle = colour;
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r); ctx.stroke();
    ctx.fillStyle = "#888";
    ctx.font = "12px system-ui, sans-serif";
    ctx.textAlign = "left"; ctx.fillText("left", 6, h - 2);
    ctx.textAlign = "right"; ctx.fillText("right", w - 6, h - 2);
    ctx.textAlign = "center"; ctx.fillStyle = colour; ctx.font = "bold 16px system-ui, sans-serif";
    ctx.fillText(`${Math.round(Math.abs(tilt))}°`, cx, cy - r / 2.5);
  },

  // The last few seconds of pretend sensor readings: x red, y green, z blue (milli-G).
  sensorGraph(canvas, history) {
    const ctx = canvas.getContext("2d");
    const w = (canvas.width = 300);
    const h = (canvas.height = 80);
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(128,128,128,0.4)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
    if (history.length < 2) return;
    ["#e5484d", "#30a46c", "#3e63dd"].forEach((colour, axis) => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      history.forEach((sample, i) => {
        const x = (i / (history.length - 1)) * w;
        const y = h / 2 - (sample[axis] / 1300) * (h / 2);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    });
  }
};
