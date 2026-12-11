import * as THREE from "three";
import { textureOf, type Assets } from "../assets/loader";

const FLAMES = [
  { x: 4.22, z: 4.12, s: 1.2 },
  { x: 4.36, z: 4.22, s: 1.4 },
  { x: 4.5, z: 4.08, s: 1.15 },
  { x: 4.3, z: 3.98, s: 1.05 },
  { x: 4.46, z: 4.28, s: 1.25 },
];

export function createFire(assets: Assets) {
  const group = new THREE.Group();
  const sheet = textureOf(assets, "flame_sheet.png");
  const flames: THREE.Sprite[] = [];
  FLAMES.forEach((f, i) => {
    const map = sheet ? sheet.clone() : null;
    if (map) {
      map.colorSpace = THREE.SRGBColorSpace;
      map.repeat.set(1 / 8, 1);
      map.needsUpdate = true;
    }
    const mat = new THREE.SpriteMaterial({
      map: map ?? undefined,
      color: i % 2 === 0 ? "#FFF066" : "#FF7A14",
      transparent: true,
      depthWrite: false,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
    });
    const s = new THREE.Sprite(mat);
    s.scale.set(0.72 * f.s, 1.25 * f.s, 1);
    s.position.set(f.x, 0.55, f.z);
    s.renderOrder = 6;
    s.userData.offset = i * 2;
    s.userData.map = map;
    flames.push(s);
    group.add(s);
  });
  const update = (t: number) => {
    const frameBase = Math.floor(t * 12);
    flames.forEach((s, i) => {
      const frame = (frameBase + (s.userData.offset as number)) % 8;
      const map = s.userData.map as THREE.Texture | null;
      if (map) map.offset.x = frame / 8;
      const flick = 0.85 + 0.15 * Math.sin(t * 17 + i);
      s.scale.y = 1.25 * FLAMES[i].s * flick;
    });
  };
  return { group, update };
}
