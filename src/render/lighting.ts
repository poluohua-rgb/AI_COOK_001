import * as THREE from "three";
import { LIGHT } from "../config";
import { sampleCameraTarget } from "../util/track";

export function createLights(scene: THREE.Scene) {
  const hemi = new THREE.HemisphereLight(LIGHT.hemiSky, LIGHT.hemiGround, LIGHT.hemiIntensity);
  scene.add(hemi);

  const dir = new THREE.DirectionalLight(LIGHT.dirColor, LIGHT.dirIntensity);
  dir.castShadow = true;
  dir.shadow.mapSize.set(LIGHT.shadowMap, LIGHT.shadowMap);
  dir.shadow.bias = -0.0004;
  dir.shadow.normalBias = 0.035;
  dir.shadow.radius = 3;
  dir.shadow.intensity = 0.4;
  const ext = LIGHT.shadowExtent;
  dir.shadow.camera.left = -ext;
  dir.shadow.camera.right = ext;
  dir.shadow.camera.top = ext;
  dir.shadow.camera.bottom = -ext;
  dir.shadow.camera.near = 1;
  dir.shadow.camera.far = 60;
  scene.add(dir);
  scene.add(dir.target);
  return { hemi, dir };
}

export function updateLights(dir: THREE.DirectionalLight, t: number) {
  const T = sampleCameraTarget(t);
  const texel = (LIGHT.shadowExtent * 2) / LIGHT.shadowMap;
  const sx = Math.round(T.x / texel) * texel;
  const sz = Math.round(T.z / texel) * texel;
  dir.position.set(sx + 6, 24, sz - 2.6);
  dir.target.position.set(sx, 0, sz);
  dir.target.updateMatrixWorld();
  dir.shadow.camera.updateProjectionMatrix();
}
