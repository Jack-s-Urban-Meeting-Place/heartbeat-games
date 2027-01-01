// weather.js — now and then a little storm passes over the meadow. Most of the time it's sunny. Then, every few
// minutes (stormEverySeconds in fruit-settings.js), the weather goes through these steps:
//   1. "clouding":  dark clouds roll in across the sky, the light dims, and the wind picks up;
//   2. "raining":   it rains for a few seconds (streaks of rain, little splashes on the ground, maybe a soft flash);
//   3. "clearing":  the rain stops, the dark clouds drift away, the sun comes back and the wind drops;
//   4. "rainbow":   a rainbow shines over the hills for a while, then fades.
// Then it's sunny again until the next time. (stormEverySeconds counts from one storm starting to the next.)
//
// Everything is steered by a few numbers between 0 and 1 that glide towards where each step wants them:
//   gloom (how dark and cloudy), rain (how hard it rains), rainbow (how bright the rainbow is),
// plus windBoost (the landscape multiplies its wind by this). The landscape (landscape.js) makes the weather and
// calls update() every frame; the Game Lab has a button that starts a storm straight away.

// How dark the world gets at the height of the storm (the sunny colours come from fruit-settings.js).
const STORM_COLOURS = {
  skyTop: "#6c7886",
  skyHorizon: "#a4adb5",
  haze: "#9aa4ad",
  clouds: "#59626c"
};

class Weather {
  constructor(THREE, scene, settings, landscape) {
    this.THREE = THREE;
    this.scene = scene;
    this.settings = settings;
    this.landscape = landscape;
    this.random = makeRandom((settings.seed || 1) * 13 + 5);
    this.time = 0;

    // the steps and how far through the current one we are
    this.step = "sunny";
    this.stepTime = 0;
    this.nextStormIn = this.pickWait(settings.firstStormAfterSeconds ?? null);
    this.gloom = 0;
    this.rain = 0;
    this.rainbow = 0;
    this.windBoost = 1;
    this.flash = 0;               // a soft flash of lightning, fading quickly
    this.nextFlashIn = 99;

    // the sunny colours and lights, remembered so the storm can blend away from them and back again
    const L = landscape;
    this.sunny = {
      skyTop: L.skyMaterial.uniforms.uTop.value.clone(),
      skyHorizon: L.skyMaterial.uniforms.uHorizon.value.clone(),
      haze: scene.fog.color.clone(),
      background: scene.background.clone(),
      sun: L.sun.intensity,
      skyLight: L.skyLight.intensity,
      cloudColour: L.cloudMaterial.color.clone(),
      cloudGlow: L.cloudMaterial.emissiveIntensity
    };
    this.stormy = {
      skyTop: new THREE.Color(STORM_COLOURS.skyTop),
      skyHorizon: new THREE.Color(STORM_COLOURS.skyHorizon),
      haze: new THREE.Color(STORM_COLOURS.haze)
    };

    this.addStormClouds();
    this.addRain();
    this.addSplashes();
    this.addRainbow();
  }

  // How long until the next storm: a random time between the two numbers of stormEverySeconds, counted from the
  // start of the last storm (so the sunny wait is that minus how long a storm takes; always at least 10 s of sun).
  pickWait(fixed) {
    if (fixed != null) return fixed;
    const [shortest, longest] = this.settings.stormEverySeconds || [120, 120];
    const stormTakes = ["clouding", "raining", "clearing", "rainbow"].reduce((sum, step) => sum + this.stepLength(step), 0);
    return Math.max(10, shortest + this.random() * (longest - shortest) - stormTakes);
  }

  // Start a storm now (the Game Lab's button; also handy from the browser's console).
  startStorm() {
    if (this.step !== "sunny" && this.step !== "rainbow") return;
    this.goTo("clouding");
  }

  goTo(step) {
    this.step = step;
    this.stepTime = 0;
    if (step === "raining") this.nextFlashIn = 2 + this.random() * 4;
  }

  // How long each step lasts (seconds).
  stepLength(step) {
    const s = this.settings;
    return { clouding: s.stormCloudsSeconds ?? 20, raining: s.rainSeconds ?? 12, clearing: s.stormClearSeconds ?? 14,
      rainbow: s.rainbowSeconds ?? 25 }[step] || Infinity;
  }

  // ---- dark storm clouds: a bank of big grey puffs that rolls in from the left and away to the right ----
  addStormClouds() {
    const THREE = this.THREE, random = this.random;
    this.stormCloudMaterial = new THREE.MeshStandardMaterial({
      color: STORM_COLOURS.clouds, roughness: 1, emissive: 0x7d8792, emissiveIntensity: 0.25, fog: false,
      transparent: true, opacity: 0
    });
    // the grey curtains of rain hanging under the clouds, seen far away
    this.veilMaterial = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { uTime: { value: 0 }, uRain: { value: 0 }, uColour: { value: new THREE.Color("#8590a0") } },
      vertexShader: `
        varying vec2 vSpot;
        void main() { vSpot = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float uTime, uRain;
        uniform vec3 uColour;
        varying vec2 vSpot;
        void main() {
          float streaks = 0.6 + 0.4 * sin(vSpot.x * 90.0 + vSpot.y * 12.0 + sin(vSpot.x * 13.0) * 3.0);
          float sides = smoothstep(0.0, 0.25, vSpot.x) * smoothstep(1.0, 0.75, vSpot.x);
          float fall = smoothstep(0.0, 0.5, vSpot.y);                   // fades out before it reaches the ground
          gl_FragColor = vec4(uColour, uRain * 0.35 * streaks * sides * fall);
        }`
    });
    const ball = new THREE.IcosahedronGeometry(1, 3);
    this.stormClouds = new THREE.Group();
    const count = this.settings.stormCloudCount ?? 16;
    for (let c = 0; c < count; c++) {
      const cloud = new THREE.Group();
      const puffs = 7 + Math.floor(random() * 6), places = [];
      for (let p = 0; p < puffs; p++) {
        const r = 14 + random() * 16;
        const place = new THREE.Vector3((p - puffs / 2) * 15 + random() * 8, random() * 10 - r * 0.2, random() * 14);
        places.push({ place, size: new THREE.Vector3(r * 1.3, r * 0.7, r) });
      }
      // (a whole cloud is drawn in one go; the furthest puffs first, because they're see-through while they roll in)
      places.sort((a, b) => a.place.z - b.place.z);
      const bank = new THREE.InstancedMesh(ball, this.stormCloudMaterial, puffs), middle = 7;
      places.forEach(({ place, size }, p) => bank.setMatrixAt(p, new THREE.Matrix4().compose(place.setZ(place.z - middle), new THREE.Quaternion(), size)));
      bank.position.z = middle;                                       // (so it's drawn after its curtain of rain, as before)
      cloud.add(bank);
      // spread across the strip of sky the TV shows (only about 3-8 degrees above the horizon, over the hills):
      // from 300 to 640 m away (in front of the mountains), from left to right
      const distance = 300 + random() * 340;
      const across = ((c + random()) / count - 0.5) * 1.7;            // (spread evenly, a little jumbled)
      cloud.position.set(across * distance, distance * (0.075 + random() * 0.05), -distance);
      cloud.userData.drift = 0.6 + random() * 0.8;
      if (random() < 0.6) {                                           // most clouds trail a curtain of rain
        const veil = new THREE.Mesh(new THREE.PlaneGeometry(70 + random() * 40, cloud.position.y), this.veilMaterial);
        veil.position.set(random() * 20 - 10, -cloud.position.y / 2, 0);
        veil.rotation.z = -0.08;                                      // leaning a little with the wind
        cloud.add(veil);
      }
      this.stormClouds.add(cloud);
    }
    this.stormClouds.visible = false;
    this.scene.add(this.stormClouds);
  }

  // ---- rain: thin streaks falling (slanted by the wind) all around the camera, near and far ----
  addRain() {
    const THREE = this.THREE, random = this.random;
    const count = this.settings.rainDrops ?? 5000;
    const geometry = new THREE.InstancedBufferGeometry();
    // one drop = a thin quad, 0..1 along its length (y) and -1..1 across (x)
    geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
    geometry.setIndex([0, 1, 2, 1, 3, 2]);
    const spots = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const d = 1.2 + Math.pow(random(), 0.8) * 24;                   // distance from the camera
      spots[i * 4] = (random() * 2 - 1) * (1 + d * 0.9);              // wider further away (the view widens)
      spots[i * 4 + 1] = random();                                    // where in its fall it starts
      spots[i * 4 + 2] = -d;
      spots[i * 4 + 3] = random();                                    // its own random number
    }
    geometry.setAttribute("aSpot", new THREE.InstancedBufferAttribute(spots, 4));
    geometry.instanceCount = count;
    this.rainMesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { uTime: { value: 0 }, uRain: { value: 0 }, uWind: { value: 1 } },
      vertexShader: `
        attribute vec4 aSpot;
        uniform float uTime, uRain, uWind;
        varying float vAlong;
        varying float vShow;
        void main() {
          const float top = 9.0, speed = 9.0, len = 0.45, width = 0.006;
          float y = top * (1.0 - fract(aSpot.y + uTime * speed / top * (0.85 + aSpot.w * 0.3)));
          vec3 fall = normalize(vec3(uWind * 0.18, -1.0, 0.0));        // the wind blows the rain sideways
          float slant = fall.x / -fall.y;                              // sideways metres per metre fallen
          vec3 p = vec3(aSpot.x + (top * (1.0 - y / top) - top * 0.5) * slant, y, aSpot.z);
          p -= fall * len * position.y;                                // the streak trails back up along its fall
          p.x += position.x * width * (1.0 + -aSpot.z * 0.04);         // (far drops a bit thicker, so they show)
          vAlong = position.y;
          vShow = step(aSpot.w, uRain);                                // light rain = fewer drops
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        varying float vAlong;
        varying float vShow;
        void main() {
          if (vShow < 0.5) discard;
          gl_FragColor = vec4(0.82, 0.88, 0.96, 0.3 * (1.0 - 0.8 * vAlong));   // brightest at the falling end
        }`
    }));
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    this.rainMesh.layers.set(LAYER_SCENERY);   // (shown by both TV cameras: rain falls in the meadow and in the sky band)
    this.scene.add(this.rainMesh);
  }

  // ---- splashes: tiny rings popping up on the grass where drops land ----
  addSplashes() {
    const THREE = this.THREE, random = this.random;
    const count = 700, seeds = new Float32Array(count), spots = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) seeds[i] = random();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(spots, 3));
    geometry.setAttribute("aSeed", new THREE.Float32BufferAttribute(seeds, 1));
    this.splashes = new THREE.Points(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uRain: { value: 0 } },
      vertexShader: `
        attribute float aSeed;
        uniform float uTime, uRain;
        varying float vAge;
        float hash(float n) { return fract(sin(n) * 43758.5453); }
        void main() {
          float t = uTime * (1.6 + aSeed) + aSeed * 10.0;
          float round = floor(t);                                       // each splash pops up somewhere new
          vAge = fract(t);
          float d = 0.6 + pow(hash(round + aSeed * 71.0), 0.7) * 11.0;
          vec3 p = vec3((hash(round * 1.7 + aSeed * 13.0) * 2.0 - 1.0) * (0.8 + d * 0.8), 0.03, -d);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = step(aSeed, uRain) * clamp(70.0 / -mv.z, 2.0, 30.0);
        }`,
      fragmentShader: `
        varying float vAge;
        void main() {
          vec2 q = (gl_PointCoord - 0.5) * vec2(1.0, 2.2);              // flattened: a ring lying on the ground
          float r = length(q);
          float ring = smoothstep(0.08, 0.0, abs(r - vAge * 0.45));
          gl_FragColor = vec4(vec3(0.85, 0.92, 1.0), ring * (1.0 - vAge) * 0.6);
        }`
    }));
    this.splashes.frustumCulled = false;
    this.splashes.visible = false;
    this.splashes.layers.set(LAYER_MEADOW);
    this.scene.add(this.splashes);
  }

  // ---- the rainbow: a big soft arc over the hills (and a faint second one outside it, like real rainbows) ----
  addRainbow() {
    const THREE = this.THREE, s = this.settings;
    // The TV's strip of sky is low (about 8 degrees above the horizon) and the farm's hill fills much of it, so the
    // rainbow stands in front of the farm's hill (about 150 m away), its ends tucked behind the nearer hills.
    // Its sizes are given as if it were 480 m away and then shrunk to fit at 150 m (it looks just the same size).
    const radius = s.rainbowSize ?? 330, top = s.rainbowHeight ?? 68, shrink = 150 / 480;
    this.rainbowMaterials = [];
    const make = (inner, outer, strength, reverse) => {
      const material = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, fog: false,
        uniforms: { uShow: { value: 0 }, uInner: { value: inner }, uOuter: { value: outer },
          uStrength: { value: strength }, uReverse: { value: reverse }, uLift: { value: 0 } },
        vertexShader: `
          varying vec2 vLocal;
          varying float vHeight;
          void main() {
            vLocal = position.xy;
            vHeight = (modelMatrix * vec4(position, 1.0)).y;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `
          uniform float uShow, uInner, uOuter, uStrength, uReverse;
          varying vec2 vLocal;
          varying float vHeight;
          vec3 rainbowColour(float t) {          // 0 = violet (inside) … 1 = red (outside)
            vec3 c = vec3(0.0);
            c += vec3(0.55, 0.2, 0.9) * smoothstep(0.25, 0.0, abs(t - 0.05));
            c += vec3(0.2, 0.35, 1.0) * smoothstep(0.22, 0.0, abs(t - 0.22));
            c += vec3(0.15, 0.85, 0.35) * smoothstep(0.22, 0.0, abs(t - 0.45));
            c += vec3(1.0, 0.9, 0.2) * smoothstep(0.2, 0.0, abs(t - 0.65));
            c += vec3(1.0, 0.5, 0.1) * smoothstep(0.18, 0.0, abs(t - 0.8));
            c += vec3(1.0, 0.15, 0.12) * smoothstep(0.2, 0.0, abs(t - 0.95));
            return c;
          }
          void main() {
            float t = (length(vLocal) - uInner) / (uOuter - uInner);
            if (uReverse > 0.5) t = 1.0 - t;
            float soft = pow(sin(clamp(t, 0.0, 1.0) * 3.14159), 0.7);          // soft at both edges
            float low = smoothstep(0.0, 8.0, vHeight);                          // the ends fade away near the ground
            gl_FragColor = vec4(rainbowColour(t), soft * low * uShow * uStrength);
          }`
      });
      this.rainbowMaterials.push(material);
      const ring = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 128, 1, 0, Math.PI), material);
      return ring;
    };
    this.rainbowArc = new THREE.Group();
    this.rainbowArc.add(make(radius * 0.92, radius, 0.7, 0));                // the bright bow
    this.rainbowArc.add(make(radius * 1.16, radius * 1.26, 0.16, 1));        // the faint one, colours the other way
    this.rainbowArc.position.set((s.rainbowAt ?? -30) * shrink, (top - radius) * shrink, -480 * shrink);
    this.rainbowArc.scale.setScalar(shrink);
    this.rainbowArc.visible = false;
    this.rainbowArc.traverse((part) => part.layers.set(LAYER_FAR_ONLY));   // (only the TV's far camera draws it)
    this.scene.add(this.rainbowArc);
  }

  // ---- every frame ----
  update(seconds) {
    const THREE = this.THREE, s = this.settings;
    this.time += seconds;
    this.stepTime += seconds;
    const length = this.stepLength(this.step);
    const through = Math.min(1, this.stepTime / length);           // 0 … 1 through the current step

    // what each step wants
    let gloom = 0, rain = 0, rainbow = 0, cloudsAt = -1;           // cloudsAt: -1 = off to the left, 0 = overhead, 1 = gone right
    if (this.step === "sunny") {
      if (s.weather !== false) this.nextStormIn -= seconds;
      if (this.nextStormIn <= 0) this.goTo("clouding");
    } else if (this.step === "clouding") {
      gloom = through; cloudsAt = easeInOut(through) - 1;
    } else if (this.step === "raining") {
      gloom = 1; cloudsAt = 0.08 * through;
      rain = Math.min(1, this.stepTime / 2.5, (length - this.stepTime) / 2.5);   // starts and stops gently
    } else if (this.step === "clearing") {
      gloom = 1 - through; cloudsAt = 0.08 + easeInOut(through) * 0.92;
      rainbow = smooth(0.45, 1, through);                           // shows as the sun comes back
    } else if (this.step === "rainbow") {
      cloudsAt = 1;
      rainbow = 1 - smooth(0.7, 1, through);
    }
    if (this.step !== "sunny" && this.stepTime >= length) {
      const next = { clouding: "raining", raining: "clearing", clearing: s.rainbow === false ? "sunny" : "rainbow", rainbow: "sunny" };
      this.goTo(next[this.step]);
      if (this.step === "sunny") this.nextStormIn = this.pickWait(null);
    }
    if (s.rainbow === false) rainbow = 0;

    // glide towards what's wanted (so nothing ever jumps)
    const glide = (now, want, rate) => now + (want - now) * Math.min(1, seconds * rate);
    this.gloom = glide(this.gloom, gloom, 2);
    this.rain = glide(this.rain, rain, 3);
    this.rainbow = glide(this.rainbow, rainbow, 1.5);
    this.windBoost = 1 + ((s.stormWind ?? 2.5) - 1) * this.gloom * (0.75 + 0.25 * Math.sin(this.time * 1.3));

    // a soft flash of lightning now and then while it rains (no thunder: it's a friendly storm)
    if (this.step === "raining" && s.lightning !== false) {
      this.nextFlashIn -= seconds;
      if (this.nextFlashIn <= 0) { this.flash = 1; this.nextFlashIn = 4 + this.random() * 6; }
    }
    this.flash = Math.max(0, this.flash - seconds * 4);
    const flash = this.flash * (0.6 + 0.4 * Math.sin(this.time * 60));   // (a little flicker)

    // dim the sky, the haze, the sun and the friendly white clouds
    const L = this.landscape, g = this.gloom * 0.9, sunny = this.sunny, stormy = this.stormy;
    L.skyMaterial.uniforms.uTop.value.copy(sunny.skyTop).lerp(stormy.skyTop, g);
    L.skyMaterial.uniforms.uHorizon.value.copy(sunny.skyHorizon).lerp(stormy.skyHorizon, g);
    if (L.skyMaterial.uniforms.uSunShow) L.skyMaterial.uniforms.uSunShow.value = 1 - this.gloom;
    this.scene.fog.color.copy(sunny.haze).lerp(stormy.haze, g);
    this.scene.background.copy(sunny.background).lerp(stormy.skyHorizon, g);
    L.sun.intensity = sunny.sun * (1 - 0.75 * g);
    L.skyLight.intensity = sunny.skyLight * (1 - 0.35 * g) + flash * 2.5;
    const grass = L.grass.material.uniforms;
    grass.uLight.value = 1 - 0.4 * g;
    grass.uGlowShow.value = 1 - this.gloom;
    L.cloudMaterial.color.copy(sunny.cloudColour).lerp(stormy.skyHorizon, g * 0.6);
    L.cloudMaterial.emissiveIntensity = sunny.cloudGlow * (1 - 0.6 * g) + flash * 0.8;

    // the storm clouds roll in, then away
    this.stormClouds.visible = this.gloom > 0.01;
    this.stormClouds.position.x = cloudsAt * 1100;
    this.stormCloudMaterial.opacity = Math.min(1, this.gloom * 1.6);
    this.stormCloudMaterial.emissiveIntensity = 0.25 + flash * 1.5;
    for (const cloud of this.stormClouds.children) cloud.position.x += cloud.userData.drift * seconds * this.windBoost;
    this.veilMaterial.uniforms.uRain.value = this.rain;

    // rain and splashes
    const wind = (s.windStrength ?? 1) * this.windBoost;
    for (const mesh of [this.rainMesh, this.splashes]) {
      mesh.visible = this.rain > 0.01;
      mesh.material.uniforms.uTime.value = this.time;
      mesh.material.uniforms.uRain.value = this.rain;
    }
    this.rainMesh.material.uniforms.uWind.value = wind;

    // the rainbow
    this.rainbowArc.visible = this.rainbow > 0.01;
    for (const material of this.rainbowMaterials) material.uniforms.uShow.value = this.rainbow;
  }

  // For the Game Lab's readout.
  describe() {
    if (this.step === "sunny") return `sunny (storm in ${Math.round(this.nextStormIn)} s)`;
    return { clouding: "clouds rolling in", raining: "raining", clearing: "clearing up", rainbow: "rainbow" }[this.step];
  }
}

// 0 … 1 → 0 … 1, starting and ending slowly.
function easeInOut(t) { return t * t * (3 - 2 * t); }
