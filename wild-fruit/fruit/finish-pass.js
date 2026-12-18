// finish-pass.js — the last touch on every picture, like a photo filter. The 3D scene is drawn into a hidden
// picture first, then this pass draws it to the screen with:
//   - a film-like tone curve (ACES), so bright sunlight rolls off softly instead of clipping to white,
//   - a gentle S-curve and a touch less saturation, for a soft, sunny storybook look,
//   - a soft darkening towards the corners (vignette),
//   - a tiny random sprinkle ("dither") that stops smooth skies showing stripes on a big TV.
// Idea from "Abyssal Garden" by Maksymilian Dendura (MIT licence), rewritten for three.js.
//
// For the TV view (tv-view.js) it also puts two pictures together: the far scenery (sky, hills, mountains) in the
// top band of the screen, the near meadow below, blended softly, with the fruit and rocks always on top (a third,
// tiny "mask" picture says where they are).

class FinishPass {
  constructor(THREE, renderer, settings) {
    this.THREE = THREE;
    this.renderer = renderer;
    this.settings = settings;
    this.target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 });       // near (or only) picture
    this.farTarget = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 });    // far scenery
    this.maskTarget = new THREE.WebGLRenderTarget(2, 2, { samples: 4 });                               // where fruit and rocks are
    // plain white for the mask (it says vertexColors so it also works on the fruit bodies, whose colours morph;
    // the last line of its shader is then swapped for "just white")
    this.white = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, vertexColors: true });
    this.white.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", "gl_FragColor = vec4(1.0);");
    };
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uPicture: { value: this.target.texture },
        uFar: { value: this.farTarget.texture },
        uMask: { value: this.maskTarget.texture },
        uLayered: { value: 0 },
        uBand: { value: settings.skyBand ?? 0.25 },
        uBlend: { value: settings.skyBlend ?? 0.12 },
        uExposure: { value: settings.exposure ?? 1.0 },
        uVignette: { value: settings.vignette ?? 0.45 }
      },
      vertexShader: `
        varying vec2 vSpot;
        void main() { vSpot = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `
        uniform sampler2D uPicture, uFar, uMask;
        uniform float uExposure, uVignette, uLayered, uBand, uBlend;
        varying vec2 vSpot;
        vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
        vec3 toScreen(vec3 c) {   // linear light → the screen's brightness steps (sRGB)
          return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
        }
        float sprinkle(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
        void main() {
          vec3 c = texture2D(uPicture, vSpot).rgb;
          if (uLayered > 0.5) {
            // far scenery in the top band, the near meadow below, a soft blend between; fruit and rocks on top
            float edge = 1.0 - uBand;
            float nearShare = 1.0 - smoothstep(edge - uBlend * 0.5, edge + uBlend * 0.5, vSpot.y);
            nearShare = max(nearShare, texture2D(uMask, vSpot).r);
            c = mix(texture2D(uFar, vSpot).rgb, c, nearShare);
          }
          c *= uExposure;
          c = aces(c);
          float light = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c *= mix(light, smoothstep(0.0, 1.0, light), 0.35) / max(light, 1e-4);   // gentle S-curve
          c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 0.94);            // a touch less saturated
          c += vec3(0.008, 0.004, 0.0);                                            // a hint of warmth
          vec2 q = vSpot - 0.5;
          c *= 1.0 - dot(q, q) * uVignette;
          c = toScreen(c);
          c += (sprinkle(gl_FragCoord.xy) + sprinkle(gl_FragCoord.xy + 37.0) - 1.0) / 255.0;
          gl_FragColor = vec4(c, 1.0);
        }`,
      depthTest: false, depthWrite: false
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.quadScene = new THREE.Scene();
    this.quadScene.add(this.quad);
  }

  // How smooth the edges are: 4, 2 or 0 extra samples per pixel (fewer = quicker). Set by quality.js.
  setSmoothing(samples) {
    for (const target of [this.target, this.farTarget, this.maskTarget]) {
      if (target.samples === samples) continue;
      target.samples = samples;
      target.dispose();                                // (made again with the new setting the next time it's drawn)
    }
  }

  setSize(width, height) {
    const ratio = this.renderer.getPixelRatio();
    const w = Math.round(width * ratio), h = Math.round(height * ratio);
    this.target.setSize(w, h);
    this.farTarget.setSize(w, h);
    this.maskTarget.setSize(Math.round(w / 2), Math.round(h / 2));
  }

  // One camera (the Game Lab's free views).
  render(scene, camera) {
    this.material.uniforms.uLayered.value = 0;
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, camera);
    this.toScreen();
  }

  // The TV view: near meadow, far scenery and the fruit-and-rocks mask, put together (tv: a TvView).
  renderTv(scene, tv) {
    const r = this.renderer, u = this.material.uniforms;
    u.uLayered.value = 1;
    u.uBand.value = this.settings.skyBand ?? 0.25;
    u.uBlend.value = this.settings.skyBlend ?? 0.12;
    // The sun's shadows are worked out once per frame (they're the same for both cameras: until 2.36.2 they were
    // worked out for each camera, twice the work).
    const shadows = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    r.shadowMap.needsUpdate = true;
    r.setRenderTarget(this.target);
    r.render(scene, tv.near);
    // The far scenery only shows in the top band of the screen (and the soft blend below it), so only that strip is
    // drawn (until 2.36.2 the whole screen was, and three quarters of it thrown away).
    const far = this.farTarget, H = far.height, strip = Math.min(1, (this.settings.skyBand ?? 0.25) + (this.settings.skyBlend ?? 0.12));
    far.scissor.set(0, Math.floor(H * (1 - strip)), far.width, Math.ceil(H * strip) + 1);
    far.scissorTest = true;
    r.setRenderTarget(far);
    r.render(scene, tv.far);
    far.scissorTest = false;
    // the mask: fruit and rocks drawn plain white on black (no fog, no lighting, no shadows)
    const background = scene.background, fog = scene.fog;
    scene.background = null; scene.fog = null; scene.overrideMaterial = this.white;
    r.setRenderTarget(this.maskTarget);
    r.setClearColor(0x000000, 1);
    r.clear();
    r.render(scene, tv.mask);
    scene.background = background; scene.fog = fog; scene.overrideMaterial = null;
    r.shadowMap.autoUpdate = shadows;
    this.toScreen();
  }

  // Draws a small extra scene straight onto the finished picture (music notes), on top of everything.
  drawOnTop(scene, camera) {
    const r = this.renderer;
    r.autoClear = false;
    r.render(scene, camera);
    r.autoClear = true;
  }

  toScreen() {
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quadScene, this.camera);
  }
}
