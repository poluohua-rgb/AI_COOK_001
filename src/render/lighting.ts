import * as THREE from "three";
import layout from "../data/layout.json";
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
  dir.shadow.radius = 6;
  dir.shadow.intensity = 0.28;
  const ext = LIGHT.shadowExtent;
  dir.shadow.camera.left = -ext;
  dir.shadow.camera.right = ext;
  dir.shadow.camera.top = ext;
  dir.shadow.camera.bottom = -ext;
  dir.shadow.camera.near = 1;
  dir.shadow.camera.far = 60;
  scene.add(dir);
  scene.add(dir.target);

  const pot = new THREE.PointLight(0xff9638, 4, 2.2, 2);
  pot.position.set(4.62, 0.45, 3.73);
  scene.add(pot);
  for (const o of layout.objects) {
    if (!o.id.startsWith("lantern_") || !o.pos) continue;
    const lamp = new THREE.PointLight(0xffb050, 2.5, 2.2, 2);
    lamp.position.set(o.pos[0], 1.15, o.pos[2]);
    scene.add(lamp);
  }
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
