// floor-mapper.js — lines the 3D camera up with the real one, so the 3D floor lies on the real floor.
//
// It's given a calibration: how high the camera is, how wide it sees (fovDegrees) and which way is down.
// The depth helper measures these; until it has (or with pretend people) the game gives a typical setup.
// 3D directions here: x = right, y = up, z = towards the camera (so "forward" is -z).

class FloorMapper {
  constructor(THREE, calibration) {
    this.THREE = THREE;
    this.calibration = calibration;
    this.cameraHeight = calibration.cameraHeight;
    this.setDown(calibration.down);
  }

  // The calibration says which way "down" points as seen by the camera
  // (camera directions: x right, y down, z out of the lens). Turn that into
  // the 3D camera's rotation: whatever rotation makes the camera's idea of
  // "up" match the world's up.
  setDown([dx, dy, dz]) {
    const THREE = this.THREE;
    const upSeenByCamera = new THREE.Vector3(-dx, dy, dz).normalize(); // converted to three.js camera directions
    this.rotation = new THREE.Quaternion().setFromUnitVectors(upSeenByCamera, new THREE.Vector3(0, 1, 0));
  }

  // Change how wide the camera sees, side to side (the depth camera reports its own).
  setFov(degrees) {
    this.calibration = { ...this.calibration, fovDegrees: degrees };
  }

  // Put the three.js camera where the real one is.
  placeCamera(camera, pictureAspect) {
    camera.position.set(0, this.cameraHeight, 0);
    camera.quaternion.copy(this.rotation);
    // three.js measures the view angle top-to-bottom; the calibration measures it side-to-side
    const halfWidth = Math.tan((this.calibration.fovDegrees * Math.PI) / 360);
    camera.fov = (2 * Math.atan(halfWidth * pictureAspect) * 180) / Math.PI;
    camera.updateProjectionMatrix();
  }
}
