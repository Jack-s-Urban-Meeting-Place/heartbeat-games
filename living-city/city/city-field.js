// city-field.js: Living City's own land, as on storyboard 1: an open field, rows of low rolling hills, and pointed snowy
// mountains on both sides with a gap in the middle. The grass, sky, clouds and light are Wild Fruit's
// (../wild-fruit/fruit/landscape.js); only the parts below are different.

class CityLandscape extends Landscape {
  hillHeight() { return 0; }                             // (flat: the hills are their own shapes, below)

  addGround() {
    super.addGround();
    this.addHills();
  }

  // Each row of hills is a long bank curving round in front of us. Nearer rows are lower, so every row shows behind the last.
  addHills() {
    const THREE = this.THREE, around = 120, up = 6, points = [], colours = [], index = [];
    this.settings.hillRows.forEach((row, n) => {
      const start = points.length / 3, low = row.foot ? new THREE.Color(row.foot) : new THREE.Color(row.colour).multiplyScalar(0.8), high = new THREE.Color(row.colour);
      for (let i = 0; i <= around; i++) {
        const angle = (i / around - 0.5) * Math.PI * 1.1, wave = valueNoise(angle * row.waves + 7.3 * n + 2, n * 5.1);
        const crest = row.low + (row.high - row.low) * smooth(0.15, 0.85, wave);
        // (the foot wanders in and out, so the field doesn't end in a straight line)
        const foot = row.from + (valueNoise(angle * 9 + 3, n + 20) - 0.5) * row.from * 0.12;
        for (let j = 0; j <= up; j++) {
          const k = j / up, far = foot + (row.to - foot) * k;
          points.push(Math.sin(angle) * far, -0.03 + crest * Math.sin(k * Math.PI / 2) ** 1.5, -Math.cos(angle) * far);
          const c = low.clone().lerp(high, k);
          colours.push(c.r, c.g, c.b);
          if (i < around && j < up) { const a = start + i * (up + 1) + j, b = a + up + 1; index.push(a, b, a + 1, b, b + 1, a + 1); }
        }
      }
    });
    const hills = this.shape(points, colours, index, false);
    // tufts of grass painted on: as strong as the real grass where the field meets the nearest hill, then fading away
    hills.material.onBeforeCompile = (shader) => {
      shader.vertexShader = "varying vec3 vSpot;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position;");
      shader.fragmentShader = "varying vec3 vSpot;\n" + NOISE_GLSL + shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
        float far = length(vSpot.xz), near = 1.0 - smoothstep(13.0, 34.0, far);
        float tufts = noise2(vSpot.xz * vec2(9.0, 4.0)) * 0.6 + noise2(vSpot.xz * vec2(19.0, 7.0) + 5.0) * 0.4;
        float patches = noise2(vSpot.xz * (0.35 - 0.27 * smoothstep(20.0, 60.0, far)));
        diffuseColor.rgb *= 0.86 + 0.28 * patches;
        diffuseColor.rgb *= 1.0 + near * (tufts - 0.5) * 1.0;`);
    };
    this.scene.add(hills);
  }

  // Each mountain is a cone with a ragged surface; where they meet, the higher one shows.
  addMountains() {
    const THREE = this.THREE, s = this.settings, r = makeRandom(s.seed + 40), around = 200, out = 16;
    const rock = new THREE.Color("#66758c"), snow = new THREE.Color("#fbfcff"), foot = new THREE.Color("#6f8a6a");
    const peaks = s.peaks.map(([degrees, tall]) => ({ angle: (degrees * Math.PI) / 180, tall, far: s.mountainsAt + 60 + r() * 50 }));
    for (const side of [-1, 1]) for (let degrees = 44; degrees < 100; degrees += 8) peaks.push({ angle: (side * degrees * Math.PI) / 180, tall: 0.4 + r() * 0.5, far: s.mountainsAt + 90 });
    for (const p of peaks) { p.x = Math.sin(p.angle) * p.far; p.z = -Math.cos(p.angle) * p.far; }
    const points = [], colours = [], index = [];
    for (let i = 0; i <= around; i++) for (let j = 0; j <= out; j++) {
      const angle = (i / around - 0.5) * Math.PI * 1.1, far = s.mountainsAt - 40 + (j / out) * 190;
      const x = Math.sin(angle) * far, z = -Math.cos(angle) * far;
      const ragged = valueNoise(x * 0.045 + 5, z * 0.045), fine = valueNoise(x * 0.12, z * 0.12 + 9);
      let h = 4 + ragged * 6;                            // (low foothills in the gap)
      for (const p of peaks) h = Math.max(h, p.tall * s.mountainHeight - Math.hypot(x - p.x, z - p.z) * (0.72 + ragged * 0.5) + (fine - 0.5) * 7);
      if (j === 0) h = -2;
      points.push(x, h, z);
      const high = h / s.mountainHeight, c = high > s.snowLine + (fine - 0.5) * 0.25 ? snow : foot.clone().lerp(rock, smooth(0.05, 0.3, high));
      colours.push(c.r, c.g, c.b);
      if (i < around && j < out) { const a = i * (out + 1) + j, b = a + out + 1; index.push(a, b, a + 1, b, b + 1, a + 1); }
    }
    this.scene.add(this.shape(points, colours, index, true));
  }

  shape(points, colours, index, facets) {
    const THREE = this.THREE, geometry = new THREE.BufferGeometry();
    geometry.setIndex(index);
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
    geometry.computeVertexNormals();
    return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: facets }));
  }
}
