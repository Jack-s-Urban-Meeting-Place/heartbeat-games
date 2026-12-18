// floor-mapper.js — connects the camera picture to the 3D floor.
//
// It reads the floor calibration saved by the Room setup page (depth-setup.html).
// If there isn't one yet, it uses a typical webcam setup (2.2 m high, tilted
// 15° down, 70° wide view).
//
// With that it can answer:
//   - "Someone's feet are at this spot in the picture: where is that on the floor?"
//   - "Their head is at this spot: how tall are they?"
// 3D directions here: x = right, y = up, z = towards the camera (so "forward" is -z).

const DEFAULT_CALIBRATION = {
  fovDegrees: 70,
  cameraHeight: 2.2,
  down: [0, Math.cos((15 * Math.PI) / 180), Math.sin((15 * Math.PI) / 180)],
  fromSetup: false
};

function loadCalibration() {
  try {
    const saved = JSON.parse(localStorage.getItem("detection-games-floor"));
    if (saved && Array.isArray(saved.down) && saved.down.length === 3) {
      return { ...saved, fromSetup: true };
    }
  } catch (error) { /* nothing saved, or saving is blocked */ }
  return DEFAULT_CALIBRATION;
}

class FloorMapper {
  constructor(THREE, calibration) {
    this.THREE = THREE;
    this.calibration = calibration;
    this.cameraHeight = calibration.cameraHeight;
    this.f = 0.5 / Math.tan((calibration.fovDegrees * Math.PI) / 360);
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
    this.f = 0.5 / Math.tan((degrees * Math.PI) / 360);
  }

  // Point the camera this many degrees down (no sideways roll). Used when the
  // city guesses the camera's tilt from people's sizes.
  setTilt(degrees) {
    this.tiltDegrees = degrees;
    const t = (degrees * Math.PI) / 180;
    this.setDown([0, Math.cos(t), Math.sin(t)]);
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

  // The direction from the lens through a picture spot, as the CAMERA sees it
  // (before taking its tilt into account). u: 0→1 across, v: 0→1 down.
  cameraRay(u, v, pictureAspect) {
    const x = (u - 0.5) / this.f;
    const y = ((v - 0.5) * pictureAspect) / this.f;
    return new this.THREE.Vector3(x, -y, -1).normalize();
  }

  // The same direction in the room (taking the camera's tilt into account).
  rayDirection(u, v, pictureAspect) {
    return this.cameraRay(u, v, pictureAspect).applyQuaternion(this.rotation);
  }

  // How far apart two picture spots look, as an angle (radians) from the lens.
  // Small things far away and big things close up can look the same angle apart.
  angleBetween(a, b, pictureAspect) {
    return this.cameraRay(a.u, a.v, pictureAspect).angleTo(this.cameraRay(b.u, b.v, pictureAspect));
  }

  // Where on the floor is this picture spot? Returns { x, z } or null (spot is above the horizon).
  floorPoint(u, v, pictureAspect) {
    const direction = this.rayDirection(u, v, pictureAspect);
    if (direction.y > -0.01) return null;
    const along = this.cameraHeight / -direction.y;
    return { x: direction.x * along, z: direction.z * along };
  }

  // The other way round: where in the picture is this floor spot? Returns { u, v } (0→1 across and down),
  // or null if it's behind the camera.
  pictureSpot(x, z, pictureAspect) {
    const ray = new this.THREE.Vector3(x, -this.cameraHeight, z).applyQuaternion(this.rotation.clone().invert());
    if (ray.z > -1e-6) return null;
    return { u: 0.5 + (this.f * ray.x) / -ray.z, v: 0.5 - (this.f * ray.y) / -ray.z / pictureAspect };
  }

  // How high above the floor point is the picture spot (u, vTop)? Used for a person's height.
  heightAt(point, u, vTop, pictureAspect) {
    const direction = this.rayDirection(u, vTop, pictureAspect);
    const flat = Math.hypot(direction.x, direction.z);
    if (flat < 1e-6) return 0;
    const along = Math.hypot(point.x, point.z) / flat;
    return this.cameraHeight + direction.y * along;
  }
}
