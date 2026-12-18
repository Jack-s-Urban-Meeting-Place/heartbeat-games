// tv-view.js — the view on the big screen, made from two cameras, like a stage set with a painted backdrop.
//
// The real camera sits on top of the TV pointing well down (so it sees small children close to the screen). Seen
// through that camera, the floor fills the whole picture and the horizon is far above the top edge, so there'd be
// no hills, mountains or sky. So:
//   - the NEAR camera is exactly where the real one is (tilted up only nearLiftDegrees): the meadow, the fruit and
//     the rocks are drawn through it, so everyone stands where they really are, like a mirror;
//   - the FAR camera stands in the same place but looks out towards the horizon (keeping it horizonFromTop from
//     the top of the screen): the sky, hills, mountains and clouds are drawn through it;
//   - the finish pass (finish-pass.js) shows the far view in the top band of the screen (skyBand), the near view
//     below, blended softly, and always shows the fruit and rocks on top, even far-off ones up in the band.

class TvView {
  constructor(THREE, mapper, settings) {
    this.THREE = THREE;
    this.mapper = mapper;
    this.settings = settings;
    this.near = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 2000);
    this.far = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 2000);
    this.near.layers.enableAll();                     // near: everything (the far scenery in it is covered anyway)...
    this.near.layers.disable(LAYER_FAR_ONLY);         // ...except the rainbow
    this.far.layers.set(LAYER_SCENERY);               // far: only the sky, ground, hills, mountains and clouds
    this.far.layers.enable(LAYER_FAR_ONLY);           // (and the rainbow)
    this.mask = this.near.clone();                    // (for the finish pass: where the fruit and rocks are)
    this.mask.layers.set(LAYER_ACTORS);
  }

  // Place both cameras. screenAspect: width ÷ height of the screen; pictureAspect: height ÷ width of the camera's picture.
  place(screenAspect, pictureAspect = 9 / 16) {
    const THREE = this.THREE, s = this.settings;
    for (const camera of [this.near, this.far]) {
      camera.aspect = screenAspect;
      this.mapper.placeCamera(camera, pictureAspect);
    }
    // near: the real camera, lifted just a touch
    this.near.rotateX(((s.nearLiftDegrees || 0) * Math.PI) / 180);
    this.near.updateMatrixWorld();
    // far: tilt up until the horizon sits horizonFromTop from the top of the screen
    const camera = this.far;
    camera.updateMatrixWorld();
    const ahead = new THREE.Vector3();
    for (let step = 0; step < 6; step++) {            // (a few small steps settle it exactly)
      camera.getWorldDirection(ahead);
      ahead.setY(0).normalize().multiplyScalar(5000).add(camera.position);
      ahead.y = camera.position.y;                    // a point far away at eye height: where the horizon shows
      const onScreen = ahead.project(camera).y;       // -1 bottom … 1 top
      const wanted = 1 - 2 * s.horizonFromTop;
      if (Math.abs(onScreen - wanted) < 0.002) break;
      camera.rotateX(((onScreen - wanted) / 2) * ((camera.fov * Math.PI) / 180));
      camera.updateMatrixWorld();
    }
    // ...but never tilt it further DOWN than the near camera. When the real camera is fairly level (the depth camera
    // measured about 15° down on 2026-12-16), the near camera already shows its own horizon; a far camera looking
    // further down then made the far ground rise up behind the meadow like a steep hill. Then both cameras simply look
    // the same way, so the far scenery carries on the meadow's own floor.
    const nearAhead = this.near.getWorldDirection(new THREE.Vector3());
    camera.getWorldDirection(ahead);
    if (ahead.y < nearAhead.y) {
      camera.quaternion.copy(this.near.quaternion);
      camera.updateMatrixWorld();
    }
    this.mask.copy(this.near);
    this.mask.layers.set(LAYER_ACTORS);
  }
}
