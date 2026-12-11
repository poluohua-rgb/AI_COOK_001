import * as THREE from "three";
import { textureOf, type Assets } from "../assets/loader";

export function createFire(assets: Assets) {
  const group = new THREE.Group();
  const sheet = textureOf(assets, "flame_sheet.png");
  const flames: THREE.Sprite[] = [];
  const offsets = [0, 3, 5];
  for (let i = 0; i < 3; i++) {
    const map = sheet ? sheet.clone() : null;
    if (map) {
      map.colorSpace = THREE.SRGBColorSpace;
      map.repeat.set(1 / 8, 1);
      map.needsUpdate = true;
    }
    const mat = new THREE.SpriteMaterial({
      map: map ?? undefined,
      color: map ? "#ffffff" : "#FF8A2A",
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const s = new THREE.Sprite(mat);
    s.scale.set(0.7, 0.35, 1);
    s.position.set(4.62 + (i - 1) * 0.18, 0.22, 3.73 + 0.35);
    s.renderOrder = 6;
    flames.push(s);
    group.add(s);
    s.userData.offset = offsets[i];
    s.userData.map = map;
  }
  const emberMat = new THREE.MeshLambertMaterial({ color: "#C94010", emissive: "#C94010", emissiveIntensity: 0.8 });
  for (let i = 0; i < 3; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.7, 6), emberMat);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = (i * Math.PI) / 3;
    log.position.set(4.62, 0.08, 3.73);
    group.add(log);
  }
  const update = (t: number) => {
    const frameBase = Math.floor(t * 12);
    for (const s of flames) {
      const frame = (frameBase + (s.userData.offset as number)) % 8;
      const map = s.userData.map as THREE.Texture | null;
      if (map) map.offset.x = frame / 8;
    }
  };
  return { group, update };
}
