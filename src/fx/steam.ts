import * as THREE from "three";
import { cauldronBubble } from "../sim/phase";
import { textureOf, type Assets } from "../assets/loader";

export function createSteam(assets: Assets) {
  const group = new THREE.Group();
  const tex = textureOf(assets, "steam.png");
  const wisps: THREE.Sprite[] = [];
  for (let i = 0; i < 6; i++) {
    const map = tex ? tex.clone() : null;
    if (map) map.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: map ?? undefined,
      color: "#ffffff",
      transparent: true,
      depthWrite: false,
      opacity: 0.3,
    });
    const s = new THREE.Sprite(mat);
    s.scale.set(0.28, 0.55, 1);
    group.add(s);
    wisps.push(s);
  }
  const update = (t: number) => {
    const cooking = cauldronBubble(t) === "hidden";
    const n = cooking ? 6 : 3;
    const alpha = cooking ? 0.5 : 0.35;
    wisps.forEach((s, i) => {
      s.visible = i < n;
      const phase = (t / 1.6 + i / 3) % 1;
      const y = 0.9 + phase * 1.1;
      const spread = (i - 2) * 0.12;
      s.position.set(4.62 + spread, y, 3.73);
      (s.material as THREE.SpriteMaterial).opacity = alpha * (1 - phase);
    });
  };
  return { group, update };
}
