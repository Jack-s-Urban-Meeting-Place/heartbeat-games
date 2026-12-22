// window-material.js — the white "architectural model" look, with window grids
// painted by maths instead of modelled one by one (same trick as the Blender
// concept script).
//
// It's a normal three.js material (so it gets lighting, shadows and fog) with a
// few extra lines slipped into its shader:
//   - floors come from height, columns from x + z (works on walls facing any way),
//   - roofs (surfaces facing up) are always plain,
//   - only parts higher than `windowsAbove` get windows, so the low city stays plain
//     and windows "appear" as a building grows into a skyscraper,
//   - each building's tint colour (instance colour) tints the glass, not the frame,
//   - each building has a window style (aWindowStyle, from building-styles.js): 0 grid, 1 ribbon, 2 fins,
//     3 curtain glass.

function makeWindowMaterial(THREE, settings) {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFloorHeight = { value: settings.floorHeight };
    shader.uniforms.uColumnWidth = { value: settings.columnWidth };
    shader.uniforms.uWindowsAbove = { value: settings.windowsAbove };

    // Vertex shader: pass each pixel's real-world position and facing direction along.
    shader.vertexShader =
      "varying vec3 vCityPosition;\nvarying vec3 vCityNormal;\nattribute float aWindowStyle;\nvarying float vWindowStyle;\n" +
      shader.vertexShader.replace(
        "#include <worldpos_vertex>",
        `#include <worldpos_vertex>
        vec4 cityPosition = vec4(transformed, 1.0);
        vec3 cityNormal = objectNormal;
        #ifdef USE_INSTANCING
          cityPosition = instanceMatrix * cityPosition;
          cityNormal = mat3(instanceMatrix) * cityNormal;
        #endif
        vCityPosition = (modelMatrix * cityPosition).xyz;
        vCityNormal = normalize(mat3(modelMatrix) * cityNormal);
        vWindowStyle = aWindowStyle;`
      );

    // Fragment shader: decide "frame" or "glass" and colour it.
    shader.fragmentShader =
      "varying vec3 vCityPosition;\nvarying vec3 vCityNormal;\nvarying float vWindowStyle;\n" +
      "uniform float uFloorHeight;\nuniform float uColumnWidth;\nuniform float uWindowsAbove;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 tint = diffuseColor.rgb;   // white for ordinary buildings, a colour for people towers
        float floorPart = fract(vCityPosition.y / uFloorHeight);                       // 0→1 up each floor
        float columnPart = fract((vCityPosition.x + vCityPosition.z) / uColumnWidth);  // 0→1 across each column
        float style = floor(vWindowStyle + 0.5);
        // how much of each floor / column is solid wall, for each window style
        float floorWall = 0.3;  float columnWall = 0.5;              // 0: grid
        if (style == 1.0) { floorWall = 0.5; columnWall = 0.0; }     // 1: ribbon (no columns)
        if (style == 2.0) { floorWall = 0.06; columnWall = 0.72; }   // 2: fins (tall slots)
        if (style == 3.0) { floorWall = 0.07; columnWall = 0.08; }   // 3: curtain glass (thin lines)
        float floorLine = step(floorPart, floorWall);
        float column = step(columnPart, columnWall);
        float roof = step(0.5, abs(vCityNormal.y));
        float frame = max(max(floorLine, column), roof);
        float highEnough = step(uWindowsAbove, vCityPosition.y);
        float glass = (1.0 - frame) * highEnough;
        vec3 frameColour = mix(vec3(0.97), tint, 0.08);
        vec3 glassTone = style == 3.0 ? vec3(0.62, 0.70, 0.80) : (style == 1.0 ? vec3(0.66, 0.70, 0.74) : vec3(0.68, 0.72, 0.78));
        vec3 glassColour = mix(glassTone, tint * 0.85, 0.6);
        diffuseColor.rgb = mix(frameColour, glassColour, glass);`
      );
  };
  return material;
}
