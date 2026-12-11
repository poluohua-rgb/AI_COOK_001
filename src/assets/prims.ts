import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export type Rect = [number, number, number, number];

/** Pixel rect (top-left origin) → UV rect. v1 is the top of the rect. */
export function rectToUv(rect: Rect, texW: number, texH: number) {
  const [x, y, w, h] = rect;
  return {
    u0: x / texW,
    u1: (x + w) / texW,
    v0: 1 - (y + h) / texH,
    v1: 1 - y / texH,
  };
}

function remapRange(
  geo: THREE.BufferGeometry,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  indexStart?: number,
  indexCount?: number,
) {
  const uv = geo.getAttribute("uv") as THREE.BufferAttribute;
  const index = geo.getIndex();
  const touch = (vi: number) => {
    const u = uv.getX(vi);
    const v = uv.getY(vi);
    uv.setXY(vi, u0 + u * (u1 - u0), v0 + v * (v1 - v0));
  };
  if (!index || indexStart === undefined || indexCount === undefined) {
    for (let i = 0; i < uv.count; i++) touch(i);
  } else {
    const seen = new Set<number>();
    for (let i = indexStart; i < indexStart + indexCount; i++) {
      const vi = index.getX(i);
      if (seen.has(vi)) continue;
      seen.add(vi);
      touch(vi);
    }
  }
  uv.needsUpdate = true;
}

export function applyRect(
  geo: THREE.BufferGeometry,
  rect: Rect | undefined,
  texW: number,
  texH: number,
  indexStart?: number,
  indexCount?: number,
) {
  if (!rect || !texW || !texH) return;
  const { u0, u1, v0, v1 } = rectToUv(rect, texW, texH);
  remapRange(geo, u0, u1, v0, v1, indexStart, indexCount);
}

/** Cylinder with the seam at the back (−Z) and the front (+Z) at u = 0.5. */
export function cylinderGeom(
  rTop: number,
  rBottom: number,
  h: number,
  seg = 16,
  open = false,
  thetaStart = Math.PI,
  thetaLen = Math.PI * 2,
) {
  return new THREE.CylinderGeometry(rTop, rBottom, h, seg, 1, open, thetaStart, thetaLen);
}

/** Sphere / hemisphere. phiStart = −π/2 puts the face at u = 0.5. thetaLen π/2 is the top hemisphere. */
export function sphereGeom(r: number, wSeg = 16, hSeg = 12, thetaLen = Math.PI, phiStart = -Math.PI / 2) {
  return new THREE.SphereGeometry(r, wSeg, Math.max(3, hSeg), phiStart, Math.PI * 2, 0, thetaLen);
}

export function capsuleGeom(r: number, len: number, seg = 8) {
  return new THREE.CapsuleGeometry(r, len, Math.max(2, seg >> 1), seg);
}

export function torusGeom(R: number, r: number, arc = 360, seg = 24) {
  const a = (arc * Math.PI) / 180;
  return new THREE.TorusGeometry(R, r, 8, seg, a);
}

export function coneGeom(r: number, h: number, seg = 16) {
  return new THREE.ConeGeometry(r, h, seg);
}

export function boxGeom(w: number, h: number, d: number) {
  return new THREE.BoxGeometry(w, h, d);
}

export function roundBoxGeom(w: number, h: number, d: number, r: number) {
  return new RoundedBoxGeometry(w, h, d, 2, r);
}

export function planeGeom(w: number, h: number) {
  return new THREE.PlaneGeometry(w, h);
}

export function latheGeom(points: number[][], seg = 16) {
  const v2 = points.map((p) => new THREE.Vector2(p[0], p[1]));
  return new THREE.LatheGeometry(v2, seg);
}

const FACE_INDEX = ["px", "nx", "py", "ny", "pz", "nz"] as const;

export function applyBoxUv(
  geo: THREE.BufferGeometry,
  uv: { px?: Rect; faces?: Record<string, Rect>; cap?: Rect } | undefined,
  texW: number,
  texH: number,
) {
  if (!uv) return;
  const rectFor = (face: string): Rect | undefined => {
    if (uv.faces && uv.faces[face]) return uv.faces[face];
    return uv.px;
  };
  geo.groups.forEach((g, i) => {
    const rect = rectFor(FACE_INDEX[i]);
    if (rect) applyRect(geo, rect, texW, texH, g.start, g.count);
  });
}

export function applyCylinderUv(
  geo: THREE.BufferGeometry,
  side: Rect | undefined,
  cap: Rect | undefined,
  texW: number,
  texH: number,
) {
  const groups = geo.groups;
  if (side && groups[0]) applyRect(geo, side, texW, texH, groups[0].start, groups[0].count);
  if (cap) {
    if (groups[1]) applyRect(geo, cap, texW, texH, groups[1].start, groups[1].count);
    if (groups[2]) applyRect(geo, cap, texW, texH, groups[2].start, groups[2].count);
  }
}
