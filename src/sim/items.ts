import * as THREE from "three";
import type { Assets } from "../assets/loader";
import { buildNamed, centeredGeometry, textureOf } from "../assets/loader";
import { ledger, type Kind, type Rec } from "./ledger";
import { active, recPosition } from "./resolve";
import { clamp } from "../util/math";

const MAX = { bar: 120, mug: 120, bill: 500 };

export type Items = {
  group: THREE.Group;
  update: (t: number) => void;
};

export function createItems(assets: Assets): Items {
  const group = new THREE.Group();
  const L = ledger();
  const meshes: Record<Kind, THREE.InstancedMesh> = {
    bar: instanced(assets, "bar", "#CE6D52", MAX.bar),
    mug: instanced(assets, "mug", "#FDEBE8", MAX.mug),
    bill: instanced(assets, "bill", "#73FF08", MAX.bill),
  };
  group.add(meshes.bar, meshes.mug, meshes.bill);
  const trailMap = textureOf(assets, "trail.png");
  if (trailMap) trailMap.colorSpace = THREE.SRGBColorSpace;
  const ribbon = trailRibbon(group, trailMap ?? null);
  const puffs = puffPool(group, 8);
  const history = new Map<number, [number, number, number][]>();
  const dummy = new THREE.Object3D();
  const axis = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const update = (t: number) => {
    const counts: Record<Kind, number> = { bar: 0, mug: 0, bill: 0 };
    const seen = new Set<number>();
    const segs: Seg[] = [];
    for (const rec of L.items) {
      if (!active(rec, t)) continue;
      const kind = rec.kind;
      const mesh = meshes[kind];
      const i = counts[kind];
      if (i >= MAX[kind]) continue;
      const { p, tangent } = recPosition(rec, t);
      const u = rec.arc != null ? clamp((t - rec.t0) / (rec.t1 - rec.t0 || 0.001), 0, 1) : 0;
      const bill = kind === "bill" && rec.tag === "carry" ? 0.59 : 1;
      dummy.position.set(p[0], p[1], p[2]);
      dummy.scale.set(bill, 1, bill);
      const yaw = tangent && (rec.along || rec.kind !== "bill") ? Math.atan2(tangent.x, tangent.z) : 0;
      const wob = rec.wobble ? Math.sin(u * Math.PI) * 0.26 : 0;
      dummy.rotation.set(0, yaw, wob);
      if (rec.arc != null && rec.spin) {
        axis.set(rec.axis[0], rec.axis[1], rec.axis[2]);
        q.setFromAxisAngle(axis, u * rec.spin * Math.PI * 2);
        dummy.quaternion.multiply(q);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      counts[kind] = i + 1;
      if (rec.arc != null && rec.trail && (kind === "mug" || kind === "bill")) {
        seen.add(rec.id);
        const path = history.get(rec.id) ?? [];
        const last = path[path.length - 1];
        if (!last || Math.hypot(last[0] - p[0], last[1] - p[1], last[2] - p[2]) > 0.05) path.push([p[0], p[1], p[2]]);
        while (path.length > 6) path.shift();
        history.set(rec.id, path);
        for (let k = 1; k < path.length; k++) {
          const q0 = k / path.length;
          const q1 = (k + 1) / path.length;
          segs.push({ a: path[k - 1], b: path[k], q0, q1, green: kind === "bill" });
        }
      }
    }
    writeRibbon(ribbon, segs);
    burstPuffs(puffs, t);
    for (const id of history.keys()) if (!seen.has(id)) history.delete(id);
    for (const k of ["bar", "mug", "bill"] as Kind[]) {
      meshes[k].count = counts[k];
      meshes[k].instanceMatrix.needsUpdate = true;
    }
  };
  return { group, update };
}

type Seg = { a: [number, number, number]; b: [number, number, number]; q0: number; q1: number; green: boolean };

function trailRibbon(group: THREE.Group, map: THREE.Texture | null) {
  const max = 240;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(max * 2 * 3);
  const col = new Float32Array(max * 2 * 4);
  const uv = new Float32Array(max * 2 * 2);
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 4));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  const index = new Uint16Array(max * 6);
  for (let i = 0; i < max; i += 4) {
    const k = (i / 4) * 6;
    index[k] = i;
    index[k + 1] = i + 1;
    index[k + 2] = i + 2;
    index[k + 3] = i + 1;
    index[k + 4] = i + 3;
    index[k + 5] = i + 2;
  }
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.setDrawRange(0, 0);
  const mat = new THREE.MeshBasicMaterial({
    map: map ?? undefined,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  mat.toneMapped = false;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  group.add(mesh);
  return { geo, pos, col, uv, max };
}

function writeRibbon(ribbon: ReturnType<typeof trailRibbon>, segs: Seg[]) {
  const { pos, col, uv, geo, max } = ribbon;
  let v = 0;
  const half = 0.09;
  for (const s of segs) {
    if (v + 4 > max) break;
    const dx = s.b[0] - s.a[0];
    const dz = s.b[2] - s.a[2];
    const len = Math.hypot(dx, dz) || 1;
    const nx = (-dz / len) * half;
    const nz = (dx / len) * half;
    // Head of trail.png is u = 0. q grows toward the newest sample.
    const put = (p: [number, number, number], side: number, uu: number) => {
      const o = v * 3;
      const c = v * 4;
      pos[o] = p[0] + nx * side;
      pos[o + 1] = p[1] + 0.02;
      pos[o + 2] = p[2] + nz * side;
      col[c] = 1;
      col[c + 1] = s.green ? 0.9 : 1;
      col[c + 2] = s.green ? 0.7 : 1;
      col[c + 3] = 0.58 * (1 - uu * 0.72);
      uv[v * 2] = uu;
      uv[v * 2 + 1] = side < 0 ? 0 : 1;
      v++;
    };
    put(s.a, -1, 1 - s.q0);
    put(s.a, 1, 1 - s.q0);
    put(s.b, -1, 1 - s.q1);
    put(s.b, 1, 1 - s.q1);
  }
  geo.setDrawRange(0, (v / 4) * 6);
  geo.attributes.position.needsUpdate = true;
  geo.attributes.color.needsUpdate = true;
  geo.attributes.uv.needsUpdate = true;
}

function puffPool(group: THREE.Group, n: number) {
  const sprites: THREE.Sprite[] = [];
  for (let i = 0; i < n; i++) {
    const mat = new THREE.SpriteMaterial({
      color: "#E6FFE8",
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
  return sprites;
}

function burstPuffs(sprites: THREE.Sprite[], t: number) {
  const on = t >= 11.15 && t < 11.5;
  const u = on ? (t - 11.15) / 0.35 : 1;
  sprites.forEach((s, i) => {
    s.visible = on;
    if (!on) return;
    const col = i % 4;
    const row = Math.floor(i / 4);
    s.position.set(1.55 + col * 0.95, 0.55 + u * 0.9, -0.25 - row * 0.75);
    s.scale.setScalar((0.22 + 0.35 * (1 - u)) * 1.8);
    (s.material as THREE.SpriteMaterial).opacity = 0.85 * (1 - u);
  });
}

function instanced(assets: Assets, name: string, color: string, max: number) {
  const built = buildNamed(assets, name);
  const centered = built ? centeredGeometry(built) : null;
  const geo = centered?.geo ?? new THREE.BoxGeometry(0.4, 0.1, 0.3);
  const src = centered?.mat as THREE.MeshLambertMaterial | undefined;
  const mat = src
    ? src.clone()
    : new THREE.MeshLambertMaterial({ color });
  if (name === "bill" && mat instanceof THREE.MeshLambertMaterial) {
    mat.emissive = new THREE.Color("#73FF08");
    mat.emissiveIntensity = 0.25;
  }
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.count = 0;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

export type { Rec };
