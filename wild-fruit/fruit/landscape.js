// landscape.js — the meadow: swaying grass on the room's floor, then rolling hills (with a little farm: farm.js),
// snowy mountains, a blue sky
// with fluffy clouds, and pollen drifting in the sunshine (and now and then a little storm and a rainbow: weather.js). Everything is made in code when the page starts.
//
// Several tricks come from "Abyssal Garden" by Maksymilian Dendura (MIT licence,
// https://github.com/Noniv/abyssal-garden), rewritten here for three.js:
//   - each blade of grass is a tiny strip bent and swayed by the graphics card (vertex shader), with its own
//     random numbers, so 60,000 blades cost one draw;
//   - the sway is two layers of waves keyed to where the blade stands, so neighbours move together like gusts;
//   - grass glows where the sun shines through it (backlight), darker at the roots, brighter at the tips;
//   - far things fade into the same soft haze as the sky's horizon, so the edge of the world never shows;
//   - drifting pollen is moved entirely by the graphics card.
// Directions: x = right, y = up, z = towards the camera (the camera stands at x = 0, z = 0, looking along -z).

// The scene is sorted into three groups ("layers"), so the TV view can draw the near meadow and the far scenery
// with different cameras (see tv-view.js): 0 = far scenery (sky, ground, hills, mountains, clouds),
// 1 = the players and rocks (always drawn on top of the far scenery), 2 = the near meadow (grass, flowers, pollen),
// 3 = things only the far camera draws (the rainbow: placed to suit the far camera's view, see weather.js).
const LAYER_SCENERY = 0, LAYER_ACTORS = 1, LAYER_MEADOW = 2, LAYER_FAR_ONLY = 3;

class Landscape {
  constructor(THREE, scene, settings) {
    this.THREE = THREE;
    this.settings = settings;
    this.scene = scene;
    this.random = makeRandom(settings.seed);
    this.time = 0;
    const s = settings;

    scene.fog = new THREE.Fog(new THREE.Color(s.hazeColor), 40, 1400);
    scene.background = new THREE.Color(s.skyHorizonColor);

    this.addLights();
    this.addSky();
    // (a little farm on the hills: farm.js. Made before the ground, because it tilts its patch of hillside
    // towards us, so its fields can be seen)
    if (s.farm) this.farm = new Farm(THREE, scene, s, this);
    this.addGround();
    this.addMountains();
    this.addClouds();
    this.grass = this.addGrass();
    this.addFlowers();
    this.addPollen();
    // (now and then a little storm passes over, then a rainbow: weather.js)
    if (s.weather !== false && typeof Weather !== "undefined") this.weather = new Weather(THREE, scene, s, this);
  }

  // ---- light: a warm sun (casts shadows from fruit and rocks) and soft sky light ----
  addLights() {
    const THREE = this.THREE, s = this.settings;
    this.sunDirection = new THREE.Vector3(...s.sunDirection).normalize();
    const skyLight = new THREE.HemisphereLight(0xcfe6ff, 0x5a7a34, 1.25);
    skyLight.layers.enableAll();                         // (lights must shine on every layer)
    this.scene.add(skyLight);
    this.skyLight = skyLight;
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.6);
    sun.position.copy(this.sunDirection).multiplyScalar(30).add(new THREE.Vector3(0, 0, -6));
    sun.target.position.set(0, 0, -6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 70 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    sun.layers.enableAll();
    sun.shadow.camera.layers.enableAll();                // (so fruit and rocks on their own layer still cast shadows)
    this.scene.add(sun, sun.target);
    this.sun = sun;
  }

  // ---- the sky: blue overhead, pale at the horizon, a soft glow around the sun ----
  addSky() {
    const THREE = this.THREE, s = this.settings;
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        uTop: { value: new THREE.Color(s.skyTopColor) },
        uHorizon: { value: new THREE.Color(s.skyHorizonColor) },
        uSun: { value: this.sunDirection },
        uSunShow: { value: 1 }                             // (the storm hides the sun: weather.js)
      },
      vertexShader: `
        varying vec3 vDirection;
        void main() {
          vDirection = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uTop, uHorizon, uSun;
        uniform float uSunShow;
        varying vec3 vDirection;
        void main() {
          float up = max(vDirection.y, 0.0);
          vec3 sky = mix(uHorizon, uTop, pow(up, 0.55));
          float toSun = max(dot(vDirection, uSun), 0.0);
          sky += vec3(1.0, 0.92, 0.75) * (pow(toSun, 400.0) * 3.0 + pow(toSun, 12.0) * 0.25) * uSunShow;
          gl_FragColor = vec4(sky, 1.0);
        }`
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(950, 32, 16), material);
    sky.renderOrder = -1;
    this.skyMaterial = material;
    this.scene.add(sky);
  }

  // ---- the ground: flat where people play, rolling green hills beyond the camera's reach ----
  addGround() {
    const THREE = this.THREE, s = this.settings;
    const size = 1500, cells = 300;
    const geometry = new THREE.PlaneGeometry(size, size, cells, cells);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(0, 0, -size / 2 + 60);
    const position = geometry.attributes.position;
    const colours = [];
    const grass = new THREE.Color(s.groundColor), dry = new THREE.Color("#a9b45a"), deep = new THREE.Color("#3d6b2b");
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), z = position.getZ(i);
      const h = this.hillHeight(x, z);
      position.setY(i, h);
      // greener in the dips, sunnier on the tops, a little drier far away
      const c = grass.clone().lerp(deep, Math.max(0, 0.35 - h * 0.03)).lerp(dry, Math.min(0.35, Math.max(0, h * 0.02)));
      colours.push(c.r, c.g, c.b);
    }
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
    geometry.computeVertexNormals();
    if (!s.wholeLand) this.leaveOutUnseen(geometry, s.mountainsAt + 270);
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    // patchy grass colour on the ground (a slow noise pattern), so the field isn't one flat green
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = "varying vec3 vGroundSpot;\n" + shader.vertexShader.replace(
        "#include <worldpos_vertex>", "#include <worldpos_vertex>\nvGroundSpot = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      shader.fragmentShader = "varying vec3 vGroundSpot;\n" + NOISE_GLSL + shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float patches = noise2(vGroundSpot.xz * 0.35) * 0.6 + noise2(vGroundSpot.xz * 2.1) * 0.4;
        diffuseColor.rgb *= 0.82 + 0.32 * patches;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 1.08, 0.7), smoothstep(0.62, 0.8, patches) * 0.5);`);
    };
    const ground = new THREE.Mesh(geometry, material);
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  // The TV's cameras stand still, so most of the land can never be seen: it's too far to the side, or behind the
  // mountains. It was 4 in every 10 triangles of the whole picture. (The Lab's camera flies about, so it keeps all of it:
  // wholeLand.) Kept: about 48 degrees to each side, where the widest screens see about 45.
  leaveOutUnseen(geometry, farthest) {
    const { array } = geometry.index, at = geometry.attributes.position, kept = [];
    const seen = (i) => { const x = Math.abs(at.getX(i)), z = at.getZ(i); return x < 20 - z * 1.1 && Math.hypot(x, z) < farthest; };
    for (let i = 0; i < array.length; i += 3) if (seen(array[i]) || seen(array[i + 1]) || seen(array[i + 2])) kept.push(array[i], array[i + 1], array[i + 2]);
    geometry.setIndex(kept);
  }

  // Height of the land at (x, z): flat in the play area, rising into soft hills further out.
  hillHeight(x, z) {
    const s = this.settings;
    const distance = Math.hypot(x, z);
    const rise = smooth(s.hillsFrom, s.hillsFrom + 80, distance);
    const big = valueNoise(x * 0.006 + 3.1, z * 0.006 + 1.7) * 15;
    const small = valueNoise(x * 0.025, z * 0.025) * 4;
    let height = rise * (big + small - 4) * smooth(0, 1, distance / 120);
    // the farm's patch of hillside (farm.js sets farmLand): an even slope rising away from us, so its fields face
    // the camera instead of lying edge-on, blending softly into the hills around it
    const f = this.farmLand;
    if (f) {
      const inside = (1 - smooth(f.halfWidth, f.halfWidth + 40, Math.abs(x - f.x))) * (1 - smooth(f.halfDepth, f.halfDepth + 40, Math.abs(z - f.z)));
      const slope = f.height + (f.z - z) * f.grade;
      height += (slope - height) * inside;
    }
    return height;
  }

  // ---- snow-capped mountains: a jagged ring far away, beyond the hills ----
  addMountains() {
    const THREE = this.THREE, s = this.settings;
    const around = 220, out = 26;
    const inner = s.mountainsAt, outer = s.mountainsAt + 260;
    const points = [], colours = [], index = [];
    const rock = new THREE.Color("#7f8a99"), snow = new THREE.Color("#f6f8fb"), foot = new THREE.Color("#5f7a4c");
    let highest = 0;
    const heights = [];
    for (let i = 0; i <= around; i++) {
      const angle = -Math.PI * 0.62 + (i / around) * Math.PI * 1.24;       // a wide arc in front of the camera
      for (let j = 0; j <= out; j++) {
        const r = inner + (j / out) * (outer - inner);
        const x = Math.sin(angle) * r, z = -Math.cos(angle) * r;
        const ridge = 1 - Math.abs(valueNoise(x * 0.009 + 9, z * 0.009) * 2 - 1);    // sharp ridges
        const peaks = Math.pow(ridge, 1.6) * s.mountainHeight + valueNoise(x * 0.03, z * 0.03) * s.mountainHeight * 0.2;
        const envelope = Math.sin(Math.PI * (j / out)) ** 0.7;
        const h = peaks * envelope + this.hillHeight(x, z) - 8;
        heights.push(h);
        highest = Math.max(highest, h);
        points.push(x, h, z);
      }
    }
    for (let k = 0; k < heights.length; k++) {
      const h = heights[k];
      const wobble = valueNoise(points[k * 3] * 0.05, points[k * 3 + 2] * 0.05) * 0.12;
      // snow on every peak above the snow line (a little ragged), green foothills, grey rock between
      const c = h > s.mountainHeight * (s.snowLine + wobble) ? snow : foot.clone().lerp(rock, smooth(0.05, 0.4, h / s.mountainHeight));
      colours.push(c.r, c.g, c.b);
    }
    for (let i = 0; i < around; i++) {
      for (let j = 0; j < out; j++) {
        const a = i * (out + 1) + j, b = a + out + 1;
        index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(index);
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
    geometry.computeVertexNormals();
    const mountains = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
    this.scene.add(mountains);
  }

  // ---- fluffy clouds: bunches of soft white balls drifting slowly across ----
  addClouds() {
    const THREE = this.THREE, s = this.settings, random = this.random;
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xdde8f2, emissiveIntensity: 0.55, fog: false });
    const ball = new THREE.IcosahedronGeometry(1, 3);
    this.clouds = [];
    this.cloudMaterial = material;
    for (let c = 0; c < s.cloudCount; c++) {
      const cloud = new THREE.Group();
      const puffs = 6 + Math.floor(random() * 6);
      for (let p = 0; p < puffs; p++) {
        const puff = new THREE.Mesh(ball, material);
        const r = 9 + random() * 12;
        puff.scale.set(r, r * 0.75, r);
        puff.position.set((p - puffs / 2) * 11 + random() * 6, random() * 8 - r * 0.15, random() * 10);
        cloud.add(puff);
      }
      const angle = (random() - 0.5) * Math.PI * 1.3;
      const r = 380 + random() * 380;
      cloud.position.set(Math.sin(angle) * r, 110 + random() * 120, -Math.cos(angle) * r);
      cloud.scale.y = 0.8;
      cloud.userData.speed = 1.5 + random() * 2;
      this.scene.add(cloud);
      this.clouds.push(cloud);
    }
  }

  // ---- grass: tens of thousands of blades, each bent and swayed by the graphics card ----
  addGrass() {
    const THREE = this.THREE, s = this.settings, random = this.random;
    const rows = 5;                                       // points up each blade
    const strip = [], index = [];
    for (let row = 0; row < rows; row++) {
      const v = row / (rows - 1);
      strip.push(-1, v, 0, 1, v, 0);
      if (row < rows - 1) { const a = row * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setIndex(index);
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(strip, 3));
    const count = s.grassBlades;
    const blade = new Float32Array(count * 4), look = new Float32Array(count * 4);
    const halfView = Math.tan(((s.cameraFovDegrees / 2) * Math.PI) / 180) * 1.25;
    for (let i = 0; i < count; i++) {
      // scatter over the part of the floor the camera can see (wider further away); more blades up close
      const d = 0.4 + Math.pow(random(), 1.25) * (s.grassReach - 0.4);
      const half = Math.min(s.grassWidth, 0.6 + d * halfView);
      blade[i * 4] = (random() * 2 - 1) * half;
      blade[i * 4 + 1] = -d;
      // (blades shrink away to nothing towards the far edge, so there's no line where they stop)
      blade[i * 4 + 2] = s.grassHeight * (0.5 + random()) * (1 - 0.92 * smooth(s.grassReach * 0.55, s.grassReach, d));
      blade[i * 4 + 3] = random() * Math.PI * 2;          // which way the blade faces
      look[i * 4] = random(); look[i * 4 + 1] = random();
      look[i * 4 + 2] = (random() - 0.4) * 0.6;           // resting lean
      look[i * 4 + 3] = 0.012 + random() * 0.01;          // width at the root
    }
    geometry.setAttribute("aBlade", new THREE.InstancedBufferAttribute(blade, 4));
    geometry.setAttribute("aLook", new THREE.InstancedBufferAttribute(look, 4));
    geometry.instanceCount = count;

    const pushers = [];
    for (let i = 0; i < 8; i++) pushers.push(new THREE.Vector3(0, 0, 0));
    const material = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        uTime: { value: 0 }, uWind: { value: s.windStrength }, uWindSpeed: { value: s.windSpeed },
        uBase: { value: new THREE.Color(s.grassBaseColor) }, uTip: { value: new THREE.Color(s.grassTipColor) },
        uSun: { value: this.sunDirection }, uPushers: { value: pushers },
        uLight: { value: 1 }, uGlowShow: { value: 1 }       // (dimmed when a storm hides the sun: weather.js)
      }]),
      vertexShader: NOISE_GLSL + `
        attribute vec4 aBlade;   // x, z, height, facing
        attribute vec4 aLook;    // random 1, random 2, lean, width
        uniform float uTime, uWind, uWindSpeed;
        uniform vec3 uBase, uTip, uSun;
        uniform vec3 uPushers[8];  // x, z, radius of each fruit (radius 0: none)
        varying vec3 vColour;
        varying float vUp, vAcross, vGlow;
        #include <fog_pars_vertex>
        void main() {
          float v = position.y, u = position.x;
          vec3 root = vec3(aBlade.x, 0.0, aBlade.y);
          float h = aBlade.z;
          vec2 face = vec2(cos(aBlade.w), sin(aBlade.w));
          vec2 leanWay = vec2(-face.y, face.x);
          // wind: slow gusts rolling across the field (keyed to where the blade stands, so neighbours move
          // together), plus a small flutter of its own
          float t = uTime * uWindSpeed;
          float where = dot(root.xz, vec2(0.55, 0.31)) + noise2(root.xz * 0.15 + t * 0.12) * 4.0;
          float gust = 0.5 + 0.5 * sin(t * 1.1 - where);
          vec2 wind = vec2(0.85, 0.35) * uWind * (0.15 + 0.65 * gust * gust);
          wind += uWind * 0.12 * vec2(sin(t * 2.9 + aLook.x * 6.28 + where), cos(t * 2.3 + aLook.y * 6.28));
          // fruit walking through part the grass
          vec2 push = vec2(0.0);
          for (int i = 0; i < 8; i++) {
            vec3 p = uPushers[i];
            if (p.z > 0.0) {
              vec2 away = root.xz - p.xy;
              float near = 1.0 - smoothstep(p.z * 0.5, p.z, length(away));
              push += normalize(away + 1e-4) * near * 1.6;
            }
          }
          vec2 bend = leanWay * aLook.z + wind + push;
          float curve = pow(v, 1.5);
          float bendAmount = min(1.0, length(bend) * curve);
          vec3 pos = root;
          pos.xz += face * u * aLook.w * (1.0 - v);           // narrows to a point
          pos.xz += bend * curve * h * 0.9;
          pos.y = v * h * (1.0 - 0.4 * bendAmount);           // bent blades are lower
          // colour: dark roots, bright tips, each blade a bit different, patches of yellower grass
          float patches = noise2(root.xz * 0.35);
          vec3 tip = mix(uTip, uTip * vec3(1.15, 1.05, 0.6), smoothstep(0.6, 0.85, patches) * 0.6);
          vColour = mix(uBase, tip, v) * (0.8 + 0.4 * aLook.x);
          vColour = mix(vColour, vColour * vec3(1.2, 1.1, 0.55), step(0.93, aLook.y) * 0.7);   // the odd dry blade
          // sunlight shining through the blade when the sun is behind it (seen from the camera)
          vec3 look = normalize(root - cameraPosition);
          vGlow = pow(max(dot(look, uSun), 0.0), 3.0) * v;
          vUp = v; vAcross = u;
          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        varying vec3 vColour;
        varying float vUp, vAcross, vGlow;
        uniform float uLight, uGlowShow;
        #include <fog_pars_fragment>
        void main() {
          float rib = 1.0 - 0.18 * smoothstep(0.0, 0.9, abs(vAcross));     // a lighter line down the middle
          vec3 colour = vColour * (0.55 + 0.75 * vUp) * rib;
          colour += vColour * vGlow * 1.1 * uGlowShow;
          gl_FragColor = vec4(colour * uLight, 1.0);
          #include <fog_fragment>
        }`
    });
    const grass = new THREE.Mesh(geometry, material);
    grass.frustumCulled = false;                          // (its blades are placed by the shader)
    grass.layers.set(LAYER_MEADOW);
    this.scene.add(grass);
    return grass;
  }

  // ---- little wildflowers dotted through the grass: a thin stem with five petals round a yellow middle ----
  // They sway with exactly the same wind (and part for walking fruit) as the grass: the graphics card bends them
  // with the grass's own wind sums, sharing its time, wind and "pushers" numbers, so flowers and grass move together.
  addFlowers() {
    const THREE = this.THREE, s = this.settings, random = this.random;
    const count = s.flowerCount ?? 700;
    // One flower, 1 unit tall (each is then scaled to its own height). Parts are made separately and joined.
    // aPetal = 1 on the petals (they take each flower's own colour), 0 on the stem and middle (their own colours).
    const parts = [];
    const add = (geometry, colour, petal) => {
      const g = geometry.toNonIndexed();
      const n = g.attributes.position.count, c = new THREE.Color(colour);
      g.setAttribute("color", new THREE.Float32BufferAttribute(new Array(n).fill(0).flatMap(() => [c.r, c.g, c.b]), 3));
      g.setAttribute("aPetal", new THREE.Float32BufferAttribute(new Array(n).fill(petal), 1));
      g.deleteAttribute("uv");
      parts.push(g);
    };
    add(new THREE.CylinderGeometry(0.012, 0.018, 1, 4, 1, true).translate(0, 0.5, 0), "#4d7a2a", 0);   // stem
    const head = new THREE.Group();     // (the head: tilted a little towards the screen, so we see its face)
    const petals = s.flowerPetals ?? 5;
    for (let p = 0; p < petals; p++) {
      const petal = new THREE.CircleGeometry(0.075, 10);
      petal.scale(1, 0.55, 1).translate(0.085, 0, 0);             // an oval, out from the middle
      petal.rotateX(-Math.PI / 2).rotateY((p / petals) * Math.PI * 2);
      petal.rotateY(0.3).translate(0, 0.006 * (p % 2), 0);        // (alternate petals overlap without flickering)
      petal.rotateX(0.45).translate(0, 1, 0);
      add(petal, "#ffffff", 1);
    }
    add(new THREE.SphereGeometry(0.038, 8, 6).scale(1, 0.6, 1).rotateX(0.45).translate(0, 1.005, 0), "#ffcc33", 0);   // middle
    // join the parts into one shape
    const join = (name, size) => new THREE.Float32BufferAttribute(parts.flatMap((g) => Array.from(g.attributes[name].array)), size);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", join("position", 3));
    geometry.setAttribute("normal", join("normal", 3));
    geometry.setAttribute("color", join("color", 3));
    geometry.setAttribute("aPetal", join("aPetal", 1));

    const material = new THREE.MeshStandardMaterial({ roughness: 0.7, vertexColors: true, side: THREE.DoubleSide });
    const grass = this.grass.material.uniforms;
    material.onBeforeCompile = (shader) => {
      // the very same uniform objects as the grass, so they always agree
      Object.assign(shader.uniforms, { uTime: grass.uTime, uWind: grass.uWind, uWindSpeed: grass.uWindSpeed, uPushers: grass.uPushers });
      shader.vertexShader = NOISE_GLSL + `
        uniform float uTime, uWind, uWindSpeed;
        uniform vec3 uPushers[8];
        attribute float aPetal;
      ` + shader.vertexShader
        .replace("#include <color_vertex>", `#include <color_vertex>
          vColor.xyz = mix(color.xyz, vColor.xyz, aPetal);    // stem and middle keep their own colours`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          {
            // the grass's wind (landscape.js addGrass), keyed to where the flower stands
            vec3 root = vec3(instanceMatrix[3].x, 0.0, instanceMatrix[3].z);
            float mine = fract(sin(dot(root.xz, vec2(12.9898, 78.233))) * 43758.5453);
            float v = clamp(transformed.y, 0.0, 1.0);
            float t = uTime * uWindSpeed;
            float where = dot(root.xz, vec2(0.55, 0.31)) + noise2(root.xz * 0.15 + t * 0.12) * 4.0;
            float gust = 0.5 + 0.5 * sin(t * 1.1 - where);
            vec2 wind = vec2(0.85, 0.35) * uWind * (0.15 + 0.65 * gust * gust);
            wind += uWind * 0.12 * vec2(sin(t * 2.9 + mine * 6.28 + where), cos(t * 2.3 + mine * 19.0));
            vec2 push = vec2(0.0);
            for (int i = 0; i < 8; i++) {
              vec3 p = uPushers[i];
              if (p.z > 0.0) {
                vec2 away = root.xz - p.xy;
                push += normalize(away + 1e-4) * (1.0 - smoothstep(p.z * 0.5, p.z, length(away))) * 1.6;
              }
            }
            vec2 bend = wind + push + vec2(mine - 0.5, fract(mine * 7.0) - 0.5) * 0.25;   // (+ a little lean of its own)
            float curve = pow(v, 1.5);
            float bendAmount = min(1.0, length(bend) * curve);
            transformed.xz += bend * curve * 0.9;               // (in the flower's own units: scaled by its height)
            transformed.y *= 1.0 - 0.4 * bendAmount;            // bent flowers are lower
          }`);
    };
    const flowers = new THREE.InstancedMesh(geometry, material, count);
    const colours = ["#ffffff", "#ffe066", "#f6a8d0", "#b9a3f0", "#ffffff", "#ff9a7a"].map((c) => new THREE.Color(c));
    const matrix = new THREE.Matrix4();
    const halfView = Math.tan(((s.cameraFovDegrees / 2) * Math.PI) / 180) * 1.2;
    for (let i = 0; i < count; i++) {
      const d = 0.8 + random() * (s.grassReach - 1);
      const x = (random() * 2 - 1) * Math.min(s.grassWidth, 0.6 + d * halfView);
      // (no turning: the wind sums above are in the flower's own directions, which must be the room's)
      const height = s.grassHeight * (0.7 + random() * 0.6) * (s.flowerSize ?? 1);
      matrix.makeScale(height, height, height).setPosition(x, 0, -d);
      flowers.setMatrixAt(i, matrix);
      flowers.setColorAt(i, colours[Math.floor(random() * colours.length)]);
    }
    flowers.frustumCulled = false;                        // (the shader moves them)
    flowers.layers.set(LAYER_MEADOW);
    this.scene.add(flowers);
    this.flowers = flowers;
  }

  // ---- pollen: tiny glints drifting over the meadow, moved by the graphics card ----
  addPollen() {
    const THREE = this.THREE, random = this.random;
    const count = 160, spots = new Float32Array(count * 3), seeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      spots[i * 3] = (random() - 0.5) * 14;
      spots[i * 3 + 1] = 0.1 + random() * 2.2;
      spots[i * 3 + 2] = -1 - random() * 11;
      seeds[i] = random();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(spots, 3));
    geometry.setAttribute("aSeed", new THREE.Float32BufferAttribute(seeds, 1));
    this.pollen = new THREE.Points(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uWind: { value: this.settings.windStrength } },
      vertexShader: `
        attribute float aSeed;
        uniform float uTime, uWind;
        varying float vTwinkle;
        void main() {
          vec3 p = position;
          float t = uTime * (0.3 + aSeed * 0.4);
          p.x += uWind * uTime * 0.25 + sin(t + aSeed * 30.0) * 0.4;
          p.y += sin(t * 1.3 + aSeed * 17.0) * 0.25;
          p.z += cos(t * 0.9 + aSeed * 11.0) * 0.4;
          p.x = mod(p.x + 7.0, 14.0) - 7.0;                   // drift off one side, come back on the other
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(50.0 / -mv.z, 1.5, 4.5);      // never too tiny to see, never huge
          vTwinkle = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 2.0 + aSeed * 40.0), 4.0);
        }`,
      fragmentShader: `
        varying float vTwinkle;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float glow = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(vec3(1.0, 0.88, 0.55) * glow * vTwinkle * 0.35, 1.0);
        }`
    }));
    this.pollen.frustumCulled = false;
    this.pollen.layers.set(LAYER_MEADOW);
    this.scene.add(this.pollen);
  }

  // Each frame: time passes, wind blows, clouds drift, and fruit part the grass.
  // pushers: [{ x, z, radius }] — where each fruit stands.
  update(seconds, pushers = []) {
    this.time += seconds;
    if (this.weather) this.weather.update(seconds);
    const wind = this.settings.windStrength * (this.weather ? this.weather.windBoost : 1);   // (storms blow harder)
    const g = this.grass.material.uniforms;
    g.uTime.value = this.time;
    g.uWind.value = wind;
    g.uWindSpeed.value = this.settings.windSpeed;
    for (let i = 0; i < 8; i++) {
      const p = pushers[i];
      g.uPushers.value[i].set(p ? p.x : 0, p ? p.z : 0, p && this.settings.pushGrassAside ? p.radius : 0);
    }
    if (this.farm) this.farm.update(seconds);
    this.pollen.material.uniforms.uTime.value = this.time;
    this.pollen.material.uniforms.uWind.value = wind;
    for (const cloud of this.clouds) {
      cloud.position.x += cloud.userData.speed * seconds * wind;
      if (cloud.position.x > 700) cloud.position.x = -700;
    }
  }
}

// Smooth random-looking "noise" (the same in JavaScript and in the shaders): soft blobs between 0 and 1.
function valueNoise(x, y) {
  const hash = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

const NOISE_GLSL = `
  float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash2(i), b = hash2(i + vec2(1.0, 0.0)), c = hash2(i + vec2(0.0, 1.0)), d = hash2(i + vec2(1.0, 1.0));
    return a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y;
  }
`;
