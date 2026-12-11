import * as THREE from "three";
import timeline from "../data/timeline.json";
import { textureOf, type Assets } from "../assets/loader";
import { hash01 } from "../util/rng";

export function createPuffs(assets: Assets) {
  const group = new THREE.Group();
  const tex = textureOf(assets, "puff.png");
  const sprites: THREE.Sprite[] = [];
  for (let i = 0; i < 48; i++) {
    const mat = new THREE.SpriteMaterial({
      map: tex ?? undefined,
      color: "#ffffff",
      transparent: true,
      depthWrite: false,
      opacity: 0,
    });
    const s = new THREE.Sprite(mat);
    s.visible = false;
    s.renderOrder = 8;
    group.add(s);
    sprites.push(s);
  }
  const update = (t: number) => {
    let n = 0;
    for (const w of timeline.serveWaves) {
      if (t < w.serve || t > w.serve + 0.25) continue;
      const u = (t - w.serve) / 0.25;
      for (const col of w.cols) {
        const x = 1.75 + 0.85 * col;
        const z = -0.4;
        for (let k = 0; k < 6 && n < sprites.length; k++) {
          const s = sprites[n++];
          const ang = hash01(col + 3, k) * Math.PI * 2;
          const rad = 0.08 + u * 0.17;
          s.visible = true;
          s.position.set(x + Math.cos(ang) * rad, 0.7 + u * 0.4, z + Math.sin(ang) * rad);
          s.scale.setScalar(0.08 + u * 0.17);
          (s.material as THREE.SpriteMaterial).opacity = 0.8 * (1 - u);
        }
      }
    }
    for (let i = n; i < sprites.length; i++) sprites[i].visible = false;
  };
  return { group, update };
}
