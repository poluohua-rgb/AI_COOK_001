import * as THREE from "three";
import layout from "../data/layout.json";
import { textureOf, type Assets } from "../assets/loader";

export function createGlows(assets: Assets) {
  const group = new THREE.Group();
  const tex = textureOf(assets, "glow_radial.png");
  const fire = glow(tex, 4.62, 3.73, 2.8, "#F6BF90");
  const lanterns = layout.objects
    .filter((o) => o.id.startsWith("lantern_"))
    .map((o) => glow(tex, o.pos![0], o.pos![2], 2.0, "#FFCB93"));
  group.add(fire, ...lanterns);
  const update = (t: number) => {
    const flick = 0.45 * (1 + 0.12 * Math.sin(2 * Math.PI * 11 * t) + 0.08 * Math.sin(2 * Math.PI * 17 * t + 1));
    (fire.material as THREE.MeshBasicMaterial).opacity = flick;
  };
  return { group, update };
}

function glow(tex: THREE.Texture | null, x: number, z: number, size: number, color: string) {
  const mat = new THREE.MeshBasicMaterial({
    map: tex ?? undefined,
    color,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0.3,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.02, z);
  mesh.renderOrder = 2;
  return mesh;
}
