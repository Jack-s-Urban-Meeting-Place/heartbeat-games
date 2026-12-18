// fruit-shapes.js — the shapes of the fruit and the rocks, made in code (no model files to load).
//
// The trick: every fruit body and every rock starts as the SAME ball of points (a sphere), and a small
// function pushes each point to where it belongs for that shape. Because they all have the same points in
// the same order, a fruit can smoothly MORPH into a rock (three.js "morph targets"): each point slides from
// its fruit place to its rock place. Halfway, you get the lumpy "fruit-rock" from the whiteboard drawing.
//
// A shape function gets a direction (x, y, z: a point on the ball, y = up) and gives back where that point
// goes. Bodies are about 1 unit tall here; the character scales them.

const FRUIT_LOOKS = {
  // colour: the main colour; spots: a second colour mixed in by the colouring function
  apple:  { colour: "#d8332b", second: "#f2c14e", stem: true,  leaf: true },
  pear:   { colour: "#b8cc4a", second: "#e2d36a", stem: true,  leaf: true },
  banana: { colour: "#f4d23c", second: "#6b4a22", stem: false, leaf: false },
  grapes: { colour: "#6d3a8e", second: "#9b62b8", stem: true,  leaf: true },
  carrot: { colour: "#ee7d22", second: "#c9611a", stem: false, leaf: false, tops: true }
};

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const FRUIT_SHAPES = {
  // A round apple, a little wider than tall, with a dip at the top (where the stem goes) and at the bottom.
  apple(x, y, z) {
    const side = Math.hypot(x, z);
    const dip = 0.16 * Math.exp(-(side * side) / 0.04);
    const yy = y * 1.05 - (y > 0 ? dip : -dip * 0.5);
    const wide = 0.5 * (1 + 0.08 * y);                  // a bit broader at the shoulders
    return [x * wide, yy * 0.5, z * wide];
  },

  // A pear: a big round bottom, a narrow neck.
  pear(x, y, z) {
    const t = (y + 1) / 2;                                // 0 at the bottom, 1 at the top
    const squeeze = 1 - 0.52 * smooth(0.42, 0.88, t);
    return [x * 0.42 * squeeze, y * 0.62, z * 0.42 * squeeze];
  },

  // A banana: a long, slightly five-sided tube, tapered at both ends and bent into a crescent.
  banana(x, y, z) {
    const length = 0.8, bendRadius = 1.0;                 // half its length, and how tight the curve is
    const t = (y + 1) / 2;
    const ridges = 1 + 0.07 * Math.cos(5 * Math.atan2(z, x));   // bananas have flat-ish sides
    const thick = 0.26 * ridges * Math.pow(Math.sin(Math.PI * Math.min(0.985, Math.max(0.015, t))), 0.6);
    const side = Math.hypot(x, z) || 1e-6;
    const out = (x / side) * thick, deep = (z / side) * thick;  // the point's place around the tube
    // the tube's middle line follows an arc (centre at x = bendRadius), so both ends curl towards +x
    const a = (y * length) / bendRadius;
    const middleX = bendRadius * (1 - Math.cos(a)), middleY = bendRadius * Math.sin(a);
    // (the point goes out from the middle line at right angles to it; written this way round so the surface still
    // faces outwards: the other way mirrored it inside out, and the banana looked see-through from behind)
    return [middleX + Math.cos(a) * out, middleY - Math.sin(a) * out, deep];
  },

  // A bunch of grapes: lots of little balls. The body's surface is the outermost grape in each direction.
  grapes(x, y, z) {
    let far = 0.18;
    for (const [cx, cy, cz, r] of GRAPE_BALLS) {
      const along = x * cx + y * cy + z * cz;
      const gap = along * along - (cx * cx + cy * cy + cz * cz) + r * r;
      if (gap > 0) far = Math.max(far, along + Math.sqrt(gap));
    }
    return [x * far, y * far, z * far];
  },

  // A carrot: a long cone, rounded at the top, with faint rings.
  carrot(x, y, z) {
    const t = (y + 1) / 2;
    const thick = 0.25 * Math.pow(smooth(-0.05, 0.95, t), 0.75) * (1 - 0.035 * Math.sin(t * 46));
    const side = Math.sqrt(Math.max(0, 1 - y * y)) || 1e-4;
    const s = thick / Math.max(side, 0.25);               // (keeps the rounded top from bulging)
    return [x * s, y * 0.78, z * s];
  }
};

// The grapes in a bunch: [x, y, z, radius], wider at the top, pointed at the bottom (made once, the same always).
const GRAPE_BALLS = (() => {
  const balls = [];
  const random = makeRandom(31);
  const rows = [[0.32, 0.34, 7], [0.16, 0.36, 7], [0.0, 0.33, 6], [-0.16, 0.27, 5], [-0.3, 0.18, 4], [-0.42, 0.08, 1]];
  rows.forEach(([y, spread, count], row) => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + row * 0.6;
      balls.push([Math.cos(a) * spread * 0.62, y * 1.05, Math.sin(a) * spread * 0.62, 0.13 + random() * 0.015]);
    }
  });
  balls.push([0, 0.2, 0, 0.2]);                           // (a middle one, so there are no holes)
  return balls;
})();

// A rock: a lumpy, faceted stone, flat on the bottom and broad (like the whiteboard's step 3).
// Made by cutting a ball with random flat planes: each direction stops at the nearest plane, so you get flat faces.
function makeRockShape(seed) {
  const random = makeRandom(seed);
  const planes = [];
  for (let i = 0; i < 22; i++) {
    const u = random() * 2 - 1, a = random() * Math.PI * 2;
    const n = [Math.sqrt(1 - u * u) * Math.cos(a), u, Math.sqrt(1 - u * u) * Math.sin(a)];
    planes.push([n, 0.78 + random() * 0.22]);
  }
  planes.push([[0, 1, 0], 0.62 + random() * 0.12]);      // a flattish top
  const wide = 0.75 + random() * 0.25, deep = 0.65 + random() * 0.25;
  return (x, y, z) => {
    let far = 1.2;
    for (const [n, d] of planes) {
      const along = x * n[0] + y * n[1] + z * n[2];
      if (along > 1e-3) far = Math.min(far, d / along);
    }
    const yy = Math.max(y * far, -0.05);                  // sits flat on the ground
    return [x * far * wide, (yy + 0.05) * 0.62, z * far * deep];
  };
}

// Colour of a fruit at a point (x, y, z on the ball): the main colour with a natural second colour mixed in.
function fruitColourAt(kind, x, y, z, THREE) {
  const look = FRUIT_LOOKS[kind];
  const main = new THREE.Color(look.colour), second = new THREE.Color(look.second);
  let mix = 0;
  if (kind === "apple") mix = smooth(0.1, 0.9, x * 0.6 + y * 0.5) * 0.7;          // a yellow blush on one side
  if (kind === "pear") mix = smooth(-0.6, 0.9, -x * 0.5 + y * 0.4) * 0.8;
  if (kind === "banana") mix = smooth(0.9, 0.99, Math.abs(y));                  // brown tips
  if (kind === "grapes") mix = 0.5 + 0.5 * Math.sin(x * 23 + y * 31 + z * 17);  // grape-to-grape shading
  if (kind === "carrot") mix = 0.5 + 0.5 * Math.sin(y * 70);
  return main.lerp(second, mix);
}

// Builds one body shape that can morph from the fruit into a rock.
// Returns a BufferGeometry with: the fruit's points and colours, plus a morph target for the rock's.
// variety (optional): { hue, saturation, lightness } nudges to this one fruit's colours, so no two look the same
// (see fruitVariety). The rock depends only on rockSeed, not on the fruit, so any fruit can come out of the same rock.
function makeMorphingBody(THREE, kind, rockSeed, variety = null) {
  const ball = new THREE.SphereGeometry(1, 96, 64);       // (fine enough for smooth outlines up close)
  const fruitShape = FRUIT_SHAPES[kind];
  const rockShape = makeRockShape(rockSeed);
  const rockColour = new THREE.Color(window.FRUIT_SETTINGS ? FRUIT_SETTINGS.rockColor : "#8f8a80");
  const random = makeRandom(rockSeed + 1);
  const start = ball.attributes.position;
  const fruitPoints = [], rockPoints = [], fruitColours = [], rockColours = [];
  // put the fruit's lowest point at 0, so it sits on its legs (found first)
  let lowest = Infinity, highest = -Infinity;
  for (let i = 0; i < start.count; i++) {
    const p = fruitShape(start.getX(i), start.getY(i), start.getZ(i));
    lowest = Math.min(lowest, p[1]); highest = Math.max(highest, p[1]);
  }
  const scale = 1 / (highest - lowest);                   // every fruit body ends up 1 unit tall
  for (let i = 0; i < start.count; i++) {
    const x = start.getX(i), y = start.getY(i), z = start.getZ(i);
    const p = fruitShape(x, y, z);
    fruitPoints.push(p[0] * scale, (p[1] - lowest) * scale, p[2] * scale);
    const r = rockShape(x, y, z);
    rockPoints.push(r[0], r[1], r[2]);
    const c = fruitColourAt(kind, x, y, z, THREE);
    if (variety) c.offsetHSL(variety.hue, variety.saturation, variety.lightness);
    fruitColours.push(c.r, c.g, c.b);
    const shade = 0.82 + random() * 0.08 + 0.12 * y;      // rocks: a bit lighter on top, speckled
    rockColours.push(rockColour.r * shade, rockColour.g * shade, rockColour.b * shade);
  }
  const body = new THREE.BufferGeometry();
  body.setIndex(ball.index);
  body.setAttribute("position", new THREE.Float32BufferAttribute(fruitPoints, 3));
  body.setAttribute("color", new THREE.Float32BufferAttribute(fruitColours, 3));
  body.computeVertexNormals();
  const rock = new THREE.BufferGeometry();                // (only to work out the rock's normals)
  rock.setIndex(ball.index);
  rock.setAttribute("position", new THREE.Float32BufferAttribute(rockPoints, 3));
  rock.computeVertexNormals();
  body.morphAttributes.position = [rock.attributes.position];
  body.morphAttributes.normal = [rock.attributes.normal];
  body.morphAttributes.color = [new THREE.Float32BufferAttribute(rockColours, 3)];
  body.morphTargetsRelative = false;
  ball.dispose();
  return body;
}

// A random nudge to a fruit's colours, within the amounts in FRUIT_SETTINGS.colourVariety: a slightly redder or
// yellower apple, a greener or riper banana, a darker or lighter grape. random: a makeRandom() function.
function fruitVariety(random) {
  const v = (window.FRUIT_SETTINGS && FRUIT_SETTINGS.colourVariety) || { hue: 0, saturation: 0, lightness: 0 };
  const either = (amount) => (random() * 2 - 1) * amount;
  return { hue: either(v.hue), saturation: either(v.saturation), lightness: either(v.lightness) };
}

// Where a point on the ball ends up on the fruit's surface (to place eyes, arms, stems).
function fruitSurfacePoint(kind, x, y, z) {
  const length = Math.hypot(x, y, z);
  return FRUIT_SHAPES[kind](x / length, y / length, z / length);
}
