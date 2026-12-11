import * as THREE from "three";
import type { Assets } from "../assets/loader";
import { buildNamed, centeredGeometry } from "../assets/loader";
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
  const dummy = new THREE.Object3D();
  const axis = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const update = (t: number) => {
    const counts: Record<Kind, number> = { bar: 0, mug: 0, bill: 0 };
    for (const rec of L.items) {
      if (!active(rec, t)) continue;
      const kind = rec.kind;
      const mesh = meshes[kind];
      const i = counts[kind];
      if (i >= MAX[kind]) continue;
      const { p, tangent } = recPosition(rec, t);
      const u = rec.arc != null ? clamp((t - rec.t0) / (rec.t1 - rec.t0 || 0.001), 0, 1) : 0;
      dummy.position.set(p[0], p[1], p[2]);
      dummy.scale.set(1, 1, 1);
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
    }
    for (const k of ["bar", "mug", "bill"] as Kind[]) {
      meshes[k].count = counts[k];
      meshes[k].instanceMatrix.needsUpdate = true;
    }
  };
  return { group, update };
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
