import * as THREE from "three";
import { textureOf, type Assets } from "../assets/loader";

/** 0.42× the previous sprite size, at the pot's near lip. Tops stay at y ≤ 0.34 so they stay under the bowl. */
const FLAMES = [
  { x: 4.3, z: 4.05, s: 1.05 },
  { x: 4.4, z: 4.16, s: 1.2 },
  { x: 4.48, z: 4.02, s: 1.0 },
  { x: 4.34, z: 3.96, s: 0.9 },
  { x: 4.44, z: 4.22, s: 1.1 },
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
      color: "#FF8A18",
      transparent: true,
      depthWrite: false,
      depthTest: true,
      opacity: 0.85,
    });
    const s = new THREE.Sprite(mat);
    const w = 0.72 * f.s * 0.42;
    const h = 1.25 * f.s * 0.42;
    s.scale.set(w, h, 1);
    s.position.set(f.x, Math.min(0.2, 0.34 - h / 2), f.z);
    s.renderOrder = 3;
    s.userData.offset = i * 2;
    s.userData.map = map;
    s.userData.baseH = h;
    flames.push(s);
    group.add(s);
  });
  const update = (t: number) => {
    const frameBase = Math.floor(t * 12);
    flames.forEach((s, i) => {
      const frame = (frameBase + (s.userData.offset as number)) % 8;
      const map = s.userData.map as THREE.Texture | null;
      if (map) map.offset.x = frame / 8;
      const base = s.userData.baseH as number;
      const flick = 0.9 + 0.1 * Math.sin(t * 17 + i);
      s.scale.y = base * flick;
      s.position.y = Math.min(0.2, 0.34 - (base * flick) / 2);
    });
  };
  return { group, update };
}
