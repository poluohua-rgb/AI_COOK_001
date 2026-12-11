import * as THREE from "three";
import layout from "../data/layout.json";

export function createDebug(scene: THREE.Scene) {
  const grid = new THREE.GridHelper(20, 20, 0x3355aa, 0x223355);
  grid.position.set(4, 0.03, 3);
  scene.add(grid);
  const mat = new THREE.MeshBasicMaterial({ color: 0x44ff88, wireframe: true });
  for (const o of layout.objects) {
    if (!o.box) continue;
    const b = o.box;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.x[1] - b.x[0], o.height ?? 0.2, b.z[1] - b.z[0]), mat);
    mesh.position.set((b.x[0] + b.x[1]) / 2, (o.height ?? 0.2) / 2, (b.z[0] + b.z[1]) / 2);
    scene.add(mesh);
  }
  return {
    setHud(text: string) {
      const hud = document.getElementById("hud");
      if (!hud) return;
      hud.style.display = "block";
      hud.textContent = text;
    },
  };
}
