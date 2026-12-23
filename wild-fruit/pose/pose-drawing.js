// pose-drawing.js — draws people's skeletons as stick figures, for the setup view (key D).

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
  }
};
