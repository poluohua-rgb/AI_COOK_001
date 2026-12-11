import * as THREE from "three";
import timeline from "../data/timeline.json";
import type { Assets } from "../assets/loader";
import { buildNamed } from "../assets/loader";
import { easeInOutCubic } from "../util/math";
import { hash01 } from "../util/rng";

type Agent = {
  i: number;
  k: number;
  served: boolean;
  arrival: number;
  sx: number;
  sz: number;
  walkSpeed: number;
};

const INITIAL: { x: number; z: number; i: number; j: number }[] = [
  { x: 1.08, z: -0.7, i: 0, j: 0 },
  { x: 2.51, z: -1.13, i: 1, j: 0 },
  { x: 3.45, z: -0.75, i: 2, j: 0 },
  { x: 4.43, z: -1.3, i: 3, j: 0 },
  { x: 1.96, z: -3.02, i: 0, j: 2 },
  { x: 2.78, z: -3.37, i: 1, j: 3 },
  { x: 3.7, z: -2.45, i: 2, j: 2 },
];

function slotXZ(i: number, j: number) {
  return {
    x: 1.75 + 0.85 * i + 0.36 * (((j % 2) + 2) % 2),
    z: -0.12 - 0.85 * j,
  };
}

function servesFor(col: number) {
  return timeline.serveWaves.filter((w) => w.cols.includes(col)).map((w) => w.serve);
}

export type Customers = {
  group: THREE.Group;
  bubbles: { x: number; y: number; z: number; s: number }[];
  update: (t: number) => void;
};

export function createCustomers(assets: Assets): Customers {
  const built = buildNamed(assets, "customer");
  const parts: { mesh: THREE.InstancedMesh }[] = [];
  const group = new THREE.Group();
  const agents = buildAgents();
  if (built) {
    built.root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(built.root.matrixWorld).invert();
    for (const mesh of built.meshes) {
      if (!mesh.visible) continue;
      const geo = mesh.geometry.clone();
      geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld));
      const mat = (mesh.material as THREE.Material).clone();
      const inst = new THREE.InstancedMesh(geo, mat, agents.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
      inst.frustumCulled = false;
      inst.count = agents.length;
      group.add(inst);
      parts.push({ mesh: inst });
    }
  }
  const mugs = instancedMugs(assets, agents.length, group);
  const dummy = new THREE.Object3D();
  const hand = new THREE.Object3D();
  const bubbles: Customers["bubbles"] = [];
  const update = (t: number) => {
    bubbles.length = 0;
    agents.forEach((a, idx) => {
      const pose = placeAgent(a, t);
      if (!pose) {
        dummy.position.set(0, -20, 0);
        dummy.scale.setScalar(0.0001);
        dummy.rotation.set(0, 0, 0);
      } else {
        dummy.position.set(pose.x, pose.y, pose.z);
        dummy.rotation.set(0, pose.yaw, pose.roll);
        dummy.scale.setScalar(pose.scale * 0.85);
        if (pose.bubble) bubbles.push({ x: pose.x, y: pose.y + 1.5, z: pose.z, s: pose.bubble });
      }
      dummy.updateMatrix();
      for (const p of parts) p.mesh.setMatrixAt(idx, dummy.matrix);
      if (pose?.holdMug) {
        hand.position.set(pose.x + Math.sin(pose.yaw) * 0.46, pose.y + 0.72, pose.z + Math.cos(pose.yaw) * 0.46);
        hand.rotation.set(0, pose.yaw, 0.3);
        hand.scale.setScalar(0.85 * pose.scale);
      } else {
        hand.position.set(0, -20, 0);
        hand.scale.setScalar(0.0001);
      }
      hand.updateMatrix();
      for (const m of mugs) m.setMatrixAt(idx, hand.matrix);
    });
    for (const p of parts) p.mesh.instanceMatrix.needsUpdate = true;
    for (const m of mugs) m.instanceMatrix.needsUpdate = true;
  };
  return { group, bubbles, update };
}

function buildAgents(): Agent[] {
  const out: Agent[] = [];
  const taken = new Set<string>();
  for (const w of INITIAL) taken.add(`${w.i},${w.j}`);
  for (let i = -6; i <= 7; i++) {
    for (let j = 0; j <= 9; j++) {
      if (slotXZ(i, j).x > 8) continue;
      const served = i >= 0 && i <= 4;
      const init = INITIAL.find((w) => w.i === i && w.j === j);
      const home = slotXZ(i, j);
      if (init) {
        const dist = Math.hypot(home.x - init.x, home.z - init.z);
        out.push({
          i,
          k: j,
          served,
          arrival: dist / 1.6,
          sx: init.x,
          sz: init.z,
          walkSpeed: 1.6,
        });
      } else {
        const arrival = 0.6 + 2.4 * hash01(i + 20, j + 3);
        const dist = home.z - -10;
        out.push({
          i,
          k: j,
          served,
          arrival,
          sx: home.x,
          sz: -10,
          walkSpeed: 2.4,
        });
        void dist;
      }
    }
    if (i >= 0 && i <= 4) {
      for (let k = 10; k < 24; k++) {
        const home = slotXZ(i, k);
        out.push({ i, k, served: true, arrival: 0, sx: home.x, sz: home.z, walkSpeed: 2.4 });
      }
    }
  }
  return out;
}

function placeAgent(a: Agent, t: number): { x: number; y: number; z: number; roll: number; yaw: number; scale: number; bubble: number; holdMug: boolean } | null {
  const home = slotXZ(a.i, a.k);
  if (t >= 44 && t >= a.arrival && home.z < -1.5 && home.x > 5.2) return null;
  let x = home.x;
  let z = home.z;
  let walking = false;
  if (t < a.arrival) {
    const dist = Math.hypot(home.x - a.sx, home.z - a.sz);
    const u = dist <= 1e-4 ? 1 : clamp01(t / a.arrival);
    x = a.sx + (home.x - a.sx) * u;
    z = a.sz + (home.z - a.sz) * u;
    walking = u < 1;
  }
  let scale = 1;
  let yBob = 0;
  let yaw = 0;
  let holdMug = false;
  const phase = hash01(a.i + 4, a.k + 9);
  if (a.served && t >= a.arrival) {
    const shift = columnShift(a.i, t);
    const row = a.k - shift.done - shift.partial;
    if (shift.vanish && a.k === shift.front) {
      const p = slotXZ(a.i, 0);
      const u = shift.vanish;
      x = p.x - u * 2.4;
      z = p.z + u * 0.35;
      yaw = Math.PI * Math.min(1, u * 2.4);
      yBob = Math.abs(Math.sin(u * Math.PI * 3)) * 0.1;
      holdMug = true;
      scale = u > 0.92 ? 1 - (u - 0.92) / 0.08 : 1;
      if (scale < 0.02) return null;
    } else {
      if (row < -0.05 || row > 12) return null;
      const j0 = Math.floor(row);
      const f = row - j0;
      const p0 = slotXZ(a.i, j0);
      const p1 = slotXZ(a.i, j0 + 1);
      x = p0.x + (p1.x - p0.x) * f;
      z = p0.z + (p1.z - p0.z) * f;
    }
  }
  if (walking) {
    yBob += Math.abs(Math.sin((t * 6 + phase) * Math.PI * 2)) * 0.08;
  } else {
    yBob += Math.sin((t * 1 + phase) * Math.PI * 2) * 0.03;
  }
  const roll = walking ? Math.sin((t * 6 + phase) * Math.PI * 2) * 0.14 : 0;
  let bubble = 0;
  if (a.served && scale > 0.9 && t >= a.arrival) {
    const shift = columnShift(a.i, t);
    const next = nextServe(a.i, t);
    const atFront = a.k === shift.front && !shift.vanish;
    const ready = a.i === 2 && a.k === 0 ? t >= 0 : t >= a.arrival + 0.3;
    if (t < 14 && (a.i === 1 || a.i === 2) && atFront && ready && next != null && t < next) {
      const age = a.i === 2 && a.k === 0 && t < 0.2 ? t / 0.2 : Math.min(1, (t - Math.max(a.arrival, shift.settled)) / 0.2);
      bubble = age < 0.65 ? (age / 0.65) * 1.1 : 1.1 - (age - 0.65) * (0.1 / 0.35);
      bubble = Math.max(0, Math.min(1.1, bubble));
    }
  }
  return { x, y: yBob, z, roll, yaw, scale, bubble, holdMug };
}

function columnShift(col: number, t: number) {
  const serves = servesFor(col);
  let done = 0;
  let partial = 0;
  let vanish: number | null = null;
  let front = 0;
  let settled = 0;
  for (const s of serves) {
    if (t >= s + 0.45) {
      done++;
      settled = s + 0.45;
      continue;
    }
    front = done;
    if (t >= s && t < s + 0.55) vanish = (t - s) / 0.55;
    if (t >= s + 0.1) partial = easeInOutCubic((t - (s + 0.1)) / 0.35);
    break;
  }
  if (vanish == null) front = done;
  return { done, partial, vanish, front, settled };
}

function nextServe(col: number, t: number) {
  for (const s of servesFor(col)) if (s > t - 1e-4) return s;
  return null;
}

function instancedMugs(assets: Assets, count: number, group: THREE.Group) {
  const built = buildNamed(assets, "mug");
  const out: THREE.InstancedMesh[] = [];
  if (!built) return out;
  built.root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(built.root.matrixWorld).invert();
  for (const mesh of built.meshes) {
    if (!mesh.visible) continue;
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld));
    const mat = (mesh.material as THREE.Material).clone();
    const inst = new THREE.InstancedMesh(geo, mat, count);
    inst.count = count;
    inst.frustumCulled = false;
    inst.castShadow = true;
    group.add(inst);
    out.push(inst);
  }
  return out;
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}
