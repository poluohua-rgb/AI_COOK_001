import * as THREE from "three";
import { cauldronBubble } from "../sim/phase";
import { textureOf, type Assets } from "../assets/loader";
export function createBubbles(assets: Assets) {
  const group = new THREE.Group();
  const cauldronTex = textureOf(assets, "bubble_cauldron.png");
  const customerTex = textureOf(assets, "bubble_customer.png");
  const cauMap = cauldronTex ? cauldronTex.clone() : null;
  if (cauMap) {
    cauMap.colorSpace = THREE.SRGBColorSpace;
    cauMap.repeat.set(0.25, 1);
    cauMap.needsUpdate = true;
  }
  const cauldron = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: cauMap ?? undefined, transparent: true, depthTest: false, depthWrite: false, color: "#ffffff" }),
  );
  cauldron.position.set(4.62, 1.65, 3.73);
  cauldron.scale.set(0.74, 0.82, 1);
  cauldron.renderOrder = 20;
  group.add(cauldron);

  const pool: THREE.Sprite[] = [];
  const make = () => {
    const map = customerTex ? customerTex.clone() : null;
    if (map) map.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: map ?? undefined, transparent: true, depthTest: false, depthWrite: false }),
    );
    s.renderOrder = 20;
    s.visible = false;
    group.add(s);
    pool.push(s);
    return s;
  };
  for (let i = 0; i < 16; i++) make();

  const update = (t: number, marks: { x: number; y: number; z: number; s?: number }[]) => {
    const state = cauldronBubble(t);
    const cell = state === "alert" ? 1 : state === "check" ? 2 : state === "hidden" ? -1 : 0;
    cauldron.visible = cell >= 0 && t < 49.5;
    if (cauMap && cell >= 0) cauMap.offset.x = cell * 0.25;
    if (state === "alert") {
      const p = 1 + 0.15 * Math.sin(((t - 0.5) / 0.47) * Math.PI);
      cauldron.scale.set(0.74 * p, 0.82 * p, 1);
    } else if (cauldron.visible) {
      cauldron.scale.set(0.74, 0.82, 1);
    }
    marks.forEach((m, i) => {
      const s = pool[i] ?? make();
      s.visible = true;
      s.position.set(m.x, m.y, m.z);
      const sc = m.s ?? 1;
      s.scale.set(0.62 * sc, 0.7 * sc, 1);
    });
    for (let i = marks.length; i < pool.length; i++) pool[i].visible = false;
  };
  return { group, update };
}
