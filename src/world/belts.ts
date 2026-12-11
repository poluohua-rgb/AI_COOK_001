import * as THREE from "three";
import { BELT1, BELT2, beltLength, type BeltPt } from "./beltPath";
import { textureOf, type Assets } from "../assets/loader";
import { clamp } from "../util/math";

export type Belts = {
  group: THREE.Group;
  update: (t: number) => void;
};

export function createBelts(assets: Assets): Belts {
  const group = new THREE.Group();
  const slat = textureOf(assets, "conveyor_slats.png");
  const rail = textureOf(assets, "conveyor_rail.png");
  const b1 = makeBelt(BELT1, slat, rail);
  const b2 = makeBelt(BELT2, slat, rail);
  group.add(b1.group, b2.group);
  const len1 = beltLength(BELT1);
  const len2 = beltLength(BELT2);
  const update = (t: number) => {
    const u1 = t < 31.1 ? 0 : t >= 31.25 ? 1 : (t - 31.1) / 0.15;
    const u2 = t < 40.03 ? 0 : t >= 40.17 ? 1 : (t - 40.03) / 0.14;
    b1.group.visible = u1 > 0;
    b2.group.visible = u2 > 0;
    b1.setClip(u1 * len1);
    b2.setClip(u2 * len2);
    const off = -(5.3 * t) / 0.4;
    b1.scroll(off);
    b2.scroll(off);
  };
  return { group, update };
}

function makeBelt(pts: BeltPt[], slat: THREE.Texture | null, rail: THREE.Texture | null) {
  const group = new THREE.Group();
  const surf = ribbon(pts, 0.55, 0.2, slat, "#8D5F52");
  const left = ribbon(pts, 0.1, 0.28, rail, "#F6A95B", -0.325);
  const right = ribbon(pts, 0.1, 0.28, rail, "#F6A95B", 0.325);
  group.add(surf.mesh, left.mesh, right.mesh);
  return {
    group,
    setClip: (sMax: number) => {
      surf.clip(sMax);
      left.clip(sMax);
      right.clip(sMax);
    },
    scroll: (off: number) => {
      const map = (surf.mesh.material as THREE.MeshLambertMaterial).map;
      if (map) {
        map.offset.y = off;
        map.needsUpdate = true;
      }
    },
  };
}

function ribbon(pts: BeltPt[], width: number, y: number, tex: THREE.Texture | null, color: string, side = 0) {
  const geo = new THREE.BufferGeometry();
  const pos: number[] = [];
  const uv: number[] = [];
  const sAttr: number[] = [];
  const half = width / 2;
  let dist = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const tx = p.tx;
    const tz = p.tz;
    const len = Math.hypot(tx, tz) || 1;
    const nx = -tz / len;
    const nz = tx / len;
    const cx = p.x + nx * side;
    const cz = p.z + nz * side;
    const yy = side === 0 ? p.y : Math.max(p.y, y);
    pos.push(cx + nx * half, yy, cz + nz * half);
    pos.push(cx - nx * half, yy, cz - nz * half);
    if (i > 0) dist += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
    const v = dist / 0.4;
    uv.push(0, v, 1, v);
    sAttr.push(p.s, p.s);
  }
  const idx: number[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("s", new THREE.Float32BufferAttribute(sAttr, 1));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const map = tex ? tex.clone() : null;
  if (map) {
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
  }
  const mat = new THREE.MeshLambertMaterial({ map: map ?? undefined, color: map ? "#ffffff" : color, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const clip = (sMax: number) => {
    const s = geo.getAttribute("s");
    let last = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      if ((s.getX(i * 2) as number) <= sMax + 1e-4) last = i + 1;
    }
    geo.setDrawRange(0, Math.max(0, last) * 6);
  };
  return { mesh, clip };
}

export function beltReveal(which: 1 | 2, t: number) {
  if (which === 1) return clamp((t - 31.1) / 0.15, 0, 1);
  return clamp((t - 40.03) / 0.14, 0, 1);
}
