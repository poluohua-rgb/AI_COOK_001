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
  const trails = trailPool(group, 96, textureOf(assets, "trail.png"));
  const history = new Map<number, [number, number, number][]>();
  const dummy = new THREE.Object3D();
  const axis = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const update = (t: number) => {
    const counts: Record<Kind, number> = { bar: 0, mug: 0, bill: 0 };
    let trailN = 0;
    const seen = new Set<number>();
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
        for (let k = 0; k < path.length && trailN < trails.length; k++) {
          const s = trails[trailN++];
          const qk = (k + 1) / path.length;
          s.visible = true;
          s.position.set(path[k][0], path[k][1], path[k][2]);
          s.scale.setScalar(0.08 + 0.1 * qk);
          (s.material as THREE.SpriteMaterial).opacity = 0.15 + 0.55 * qk;
          (s.material as THREE.SpriteMaterial).color.set(kind === "bill" && k === path.length - 1 ? "#B6FF8A" : "#FFFFFF");
        }
        if (u > 0.92 && trailN < trails.length) {
          const s = trails[trailN++];
          s.visible = true;
          s.position.set(p[0], p[1] + 0.08, p[2]);
          s.scale.setScalar(0.28);
          (s.material as THREE.SpriteMaterial).opacity = (1 - u) * 4;
          (s.material as THREE.SpriteMaterial).color.set(kind === "bill" ? "#73FF08" : "#FFFFFF");
        }
      }
    }
    for (const id of history.keys()) if (!seen.has(id)) history.delete(id);
    for (let i = trailN; i < trails.length; i++) trails[i].visible = false;
    for (const k of ["bar", "mug", "bill"] as Kind[]) {
      meshes[k].count = counts[k];
      meshes[k].instanceMatrix.needsUpdate = true;
    }
  };
  return { group, update };
}

function trailPool(group: THREE.Group, n: number, map: THREE.Texture | null) {
  const sprites: THREE.Sprite[] = [];
  for (let i = 0; i < n; i++) {
    const mat = new THREE.SpriteMaterial({
      map: map ?? undefined,
      color: "#ffffff",
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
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
