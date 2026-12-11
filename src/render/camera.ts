import * as THREE from "three";
import { CAM_ASPECT, CAM_FAR, CAM_FOV, CAM_NEAR, CAM_OFFSET, CAM_Y, GAME_VIEW } from "../config";
import { sampleCameraTarget } from "../util/track";

export function createCamera() {
  const camera = new THREE.PerspectiveCamera(CAM_FOV, CAM_ASPECT, CAM_NEAR, CAM_FAR);
  camera.up.set(0, 1, 0);
  return camera;
}

export function poseCamera(camera: THREE.PerspectiveCamera, t: number) {
  const T = sampleCameraTarget(t);
  camera.position.set(T.x - CAM_OFFSET, CAM_Y, T.z + CAM_OFFSET);
  camera.up.set(0, 1, 0);
  camera.lookAt(T.x, 0, T.z);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return T;
}

/** Full-frame pixels. py = 46 + (1 − ndc.y) / 2 · 388. */
export function projectToFrame(t: number, x: number, y: number, z: number) {
  const camera = createCamera();
  poseCamera(camera, t);
  const v = new THREE.Vector3(x, y, z).project(camera);
  return {
    x: ((v.x + 1) / 2) * 480,
    y: GAME_VIEW.y0 + ((1 - v.y) / 2) * GAME_VIEW.h,
  };
}
