// fruit-skin.js — makes the fruit look real: each kind gets its own skin, painted by the graphics card from where
// each spot is on the fruit (no picture files): an apple's waxy shine, streaks and tiny pale dots, the dark star
// at its bottom; a pear's brown speckles; a banana's sugar spots; the dusty bloom on grapes; a carrot's rings and
// little root hairs. A fine bumpy surface catches the light. As the fruit turns to stone (setRock), the skin fades
// into grainy, speckled rock.

// How shiny and rough each fruit's skin is (rock is always rough and dull).
const FRUIT_FINISH = {
  apple:  { roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.22, sheen: 0 },
  pear:   { roughness: 0.55, clearcoat: 0.2, clearcoatRoughness: 0.4, sheen: 0.15 },
  banana: { roughness: 0.5, clearcoat: 0.12, clearcoatRoughness: 0.5, sheen: 0 },
  grapes: { roughness: 0.6, clearcoat: 0.25, clearcoatRoughness: 0.35, sheen: 0.6 },
  carrot: { roughness: 0.78, clearcoat: 0, clearcoatRoughness: 0.6, sheen: 0 }
};
const FRUIT_KIND_NUMBER = { apple: 0, pear: 1, banana: 2, grapes: 3, carrot: 4 };

function makeFruitMaterial(THREE, kind) {
  const finish = FRUIT_FINISH[kind];
  const material = new THREE.MeshPhysicalMaterial({
    vertexColors: true, metalness: 0,
    roughness: finish.roughness, clearcoat: finish.clearcoat, clearcoatRoughness: finish.clearcoatRoughness,
    sheen: finish.sheen, sheenColor: new THREE.Color(0xdcd6ee), sheenRoughness: 0.6
  });
  const uniforms = { uKind: { value: FRUIT_KIND_NUMBER[kind] }, uRock: { value: 0 } };
  material.userData.uniforms = uniforms;
  material.userData.finish = finish;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    // pass each spot's place on the fruit (the fruit's own shape, so the pattern stays put as it moves)
    shader.vertexShader = "varying vec3 vSkinSpot;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\nvSkinSpot = position;");
    // (the skin's maths goes after three.js's own declarations, which it uses)
    shader.fragmentShader = shader.fragmentShader
        .replace("#include <clipping_planes_pars_fragment>",
                 "#include <clipping_planes_pars_fragment>\nvarying vec3 vSkinSpot;\nuniform float uKind, uRock;\n" + SKIN_GLSL)
        .replace("#include <color_fragment>", `#include <color_fragment>
          diffuseColor.rgb = skinColour(diffuseColor.rgb, vSkinSpot);`)
        .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor + skinRoughness(vSkinSpot), 0.05, 1.0);`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
          normal = bumpNormal(normal, skinHeight(vSkinSpot));`);
  };
  return material;
}

// Turning to stone: 0 = fruit skin, 1 = rock.
function setFruitRock(material, amount) {
  const f = material.userData.finish;
  material.userData.uniforms.uRock.value = amount;
  material.roughness = f.roughness + (0.95 - f.roughness) * amount;
  material.clearcoat = f.clearcoat * (1 - amount);
  material.sheen = f.sheen * (1 - amount);
}

const SKIN_GLSL = `
  float skinHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float skinNoise(vec3 p) {                       // smooth 3D noise, 0..1
    vec3 i = floor(p), f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(skinHash(i), skinHash(i + vec3(1,0,0)), u.x), mix(skinHash(i + vec3(0,1,0)), skinHash(i + vec3(1,1,0)), u.x), u.y),
               mix(mix(skinHash(i + vec3(0,0,1)), skinHash(i + vec3(1,0,1)), u.x), mix(skinHash(i + vec3(0,1,1)), skinHash(i + vec3(1,1,1)), u.x), u.y), u.z);
  }
  float dots(vec3 p, float size, float howMany) { return smoothstep(1.0 - howMany, 1.0 - howMany * 0.4, skinNoise(p * size)); }

  vec3 skinColour(vec3 c, vec3 p) {
    vec3 fruit = c;
    float side = length(p.xz);                    // (distance from the fruit's middle line)
    if (uKind < 0.5) {                            // apple: streaks, pale lenticel dots, the calyx star, the stem dip
      float streak = skinNoise(vec3(p.x * 9.0, p.y * 1.2, p.z * 9.0));
      fruit *= mix(1.0, 0.72, smoothstep(0.45, 0.8, streak));
      fruit = mix(fruit, vec3(0.95, 0.85, 0.55), dots(p, 95.0, 0.03) * 0.7);
      float calyx = (1.0 - smoothstep(0.02, 0.09, side)) * (1.0 - smoothstep(0.03, 0.12, p.y));
      fruit = mix(fruit, vec3(0.25, 0.2, 0.08), calyx * 0.8);
      float cup = (1.0 - smoothstep(0.03, 0.16, side)) * smoothstep(0.82, 0.95, p.y);
      fruit = mix(fruit, fruit * vec3(0.7, 0.85, 0.45), cup * 0.7);
    } else if (uKind < 1.5) {                     // pear: brown speckles, russet near the stem
      fruit = mix(fruit, vec3(0.45, 0.32, 0.15), dots(p, 70.0, 0.06) * 0.75);
      fruit = mix(fruit, vec3(0.6, 0.45, 0.2), smoothstep(0.82, 1.0, p.y) * (0.5 + 0.5 * skinNoise(p * 14.0)));
    } else if (uKind < 2.5) {                     // banana: a few brown sugar spots, faint lines along it
      fruit = mix(fruit, vec3(0.32, 0.2, 0.08), dots(p, 22.0, 0.05) * 0.8);
      fruit *= 0.94 + 0.06 * skinNoise(vec3(p.x * 40.0, p.y * 3.0, p.z * 40.0));
    } else if (uKind < 3.5) {                     // grapes: the dusty white bloom
      fruit = mix(fruit, vec3(0.72, 0.68, 0.82), 0.12 + 0.18 * skinNoise(p * 30.0));
    } else {                                      // carrot: darker rings, little root-hair dots
      fruit *= 0.86 + 0.14 * smoothstep(-0.6, 0.9, sin(p.y * 52.0 + skinNoise(p * 8.0) * 3.0));
      fruit = mix(fruit, fruit * 0.55, dots(p, 60.0, 0.04));
    }
    // rock: grainy, with dark and light flecks
    vec3 rock = c * (0.85 + 0.25 * skinNoise(p * 40.0));
    rock = mix(rock, rock * 0.55, dots(p, 55.0, 0.08));
    rock = mix(rock, rock * 1.35, dots(p + 3.1, 70.0, 0.05));
    return mix(fruit, rock, uRock);
  }

  float skinRoughness(vec3 p) {
    if (uKind < 0.5) return dots(p, 95.0, 0.03) * 0.3;          // (the apple's pale dots aren't waxy)
    if (uKind > 2.5 && uKind < 3.5) return 0.15 * skinNoise(p * 30.0);
    return 0.0;
  }

  // A tiny height for each spot (bumps); turned into a bumpy surface by bumpNormal.
  float skinHeight(vec3 p) {
    float h = 0.0;
    if (uKind < 0.5) h = skinNoise(p * 45.0) * 0.00025;                 // (apples are smooth and waxy)
    else if (uKind < 1.5) h = skinNoise(p * 60.0) * 0.0006 + dots(p, 70.0, 0.06) * 0.0008;
    else if (uKind < 2.5) h = skinNoise(vec3(p.x * 50.0, p.y * 4.0, p.z * 50.0)) * 0.0005;
    else if (uKind < 3.5) h = skinNoise(p * 35.0) * 0.0004;
    else h = sin(p.y * 52.0 + skinNoise(p * 8.0) * 3.0) * 0.003 + dots(p, 60.0, 0.04) * 0.002;
    float rock = skinNoise(p * 25.0) * 0.006 + skinNoise(p * 70.0) * 0.002;
    return mix(h, rock, uRock);
  }

  // Tilts the surface by how the height changes across the screen (three.js's own bump-map maths).
  vec3 bumpNormal(vec3 n, float h) {
    vec2 dH = vec2(dFdx(h), dFdy(h)) * 6.0;
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
    vec3 r1 = cross(sy, n), r2 = cross(n, sx);
    float det = dot(sx, r1);
    vec3 grad = sign(det) * (dH.x * r1 + dH.y * r2);
    return normalize(abs(det) * n - grad);
  }
`;
