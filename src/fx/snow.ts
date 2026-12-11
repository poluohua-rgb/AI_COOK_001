import * as THREE from "three";
import { textureOf, type Assets } from "../assets/loader";
import { hash01 } from "../util/rng";

const N = 60;

export function createSnow(assets: Assets) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const flake = textureOf(assets, "snowflake.png");
  const mat = new THREE.PointsMaterial({
    map: flake ?? undefined,
    size: 1.7,
    vertexColors: true,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    sizeAttenuation: false,
    alphaTest: 0.05,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 50;
  const scene = new THREE.Scene();
  scene.add(points);
  const camera = new THREE.OrthographicCamera(0, 480, 388, 0, -5, 5);
  camera.position.z = 1;
  const seeds = Array.from({ length: N }, (_, k) => ({
    x0: hash01(k, 1) * 500,
    y0: hash01(k, 2) * 408,
    phi: hash01(k, 3) * Math.PI * 2,
    alt: hash01(k, 4) > 0.5,
    a: 0.6 + hash01(k, 5) * 0.3,
  }));
  const update = (t: number) => {
    let n = 0;
    for (const s of seeds) {
      const x = (((s.x0 + 60 * t) % 500) + 500) % 500 - 10 + 3 * Math.sin(0.9 * t + s.phi);
      const y = (((s.y0 + 152 * t) % 408) + 408) % 408 + 36;
      if (y < 46 || y > 433 || x < -4 || x > 484) continue;
      pos[n * 3] = x;
      pos[n * 3 + 1] = 434 - y;
      pos[n * 3 + 2] = 0;
      const c = s.alt ? 0.92 : 1;
      col[n * 3] = c;
      col[n * 3 + 1] = c;
      col[n * 3 + 2] = 1;
      n++;
    }
    geo.setDrawRange(0, n);
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
    mat.opacity = 0.8;
  };
  return { scene, camera, update };
}
