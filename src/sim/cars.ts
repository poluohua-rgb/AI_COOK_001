import * as THREE from "three";
import timeline from "../data/timeline.json";
import type { BuiltModel } from "../assets/modelBuilder";
import { textureOf, type Assets } from "../assets/loader";
import { sampleCameraTarget } from "../util/track";
import { easeOutCubic } from "../util/math";

type CarSpec = {
  id: string;
  color: string;
  lane: "near" | "far";
  z: (t: number) => number;
  bubbleAt?: number;
};

const COLORS = timeline.cars.colors as Record<string, string>;

function parseLinear(expr: string) {
  const m = expr.match(/([-\d.]+)\s*([+-])\s*([\d.]+)\*\(t-([-\d.]+)\)/);
  if (!m) return () => 0;
  const a = parseFloat(m[1]);
  const sign = m[2] === "-" ? -1 : 1;
  const b = parseFloat(m[3]) * sign;
  const t0 = parseFloat(m[4]);
  return (t: number) => a + b * (t - t0);
}

function keyed(keys: number[][]) {
  return (t: number) => {
    if (t <= keys[0][0]) return keys[0][1];
    const last = keys[keys.length - 1];
    if (t >= last[0]) return last[1];
    for (let i = 0; i < keys.length - 1; i++) {
      const [t0, z0] = keys[i];
      const [t1, z1] = keys[i + 1];
      if (t >= t0 && t <= t1) {
        const u = (t - t0) / (t1 - t0);
        const e = i === keys.length - 2 ? easeOutCubic(u) : u;
        return z0 + (z1 - z0) * e;
      }
    }
    return last[1];
  };
}

function specs(): CarSpec[] {
  const out: CarSpec[] = [];
  for (const c of timeline.cars.near) {
    const z = "z" in c && typeof c.z === "string" ? parseLinear(c.z) : keyed(c.keys as number[][]);
    out.push({ id: c.id, color: COLORS[c.color] ?? "#ffffff", lane: "near", z, bubbleAt: "bubbleAt" in c ? (c.bubbleAt as number) : undefined });
  }
  for (const c of timeline.cars.far) {
    out.push({ id: c.id, color: COLORS[c.color] ?? "#ffffff", lane: "far", z: parseLinear(c.z) });
  }
  return out;
}

export type Cars = {
  group: THREE.Group;
  lights: THREE.Group;
  bubbles: { x: number; y: number; z: number; s?: number }[];
  update: (t: number) => void;
};

export function createCars(proto: BuiltModel, assets: Assets): Cars {
  const group = new THREE.Group();
  const lights = new THREE.Group();
  const coneTex = textureOf(assets, "headlight_cone.png");
  const list = specs();
  const nodes = list.map((spec) => {
    const root = proto.root.clone(true);
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const src = mesh.material as THREE.MeshLambertMaterial;
      const mat = src.clone();
      if (mesh.userData.matKey === "body") mat.color = new THREE.Color(spec.color);
      if (mesh.userData.matKey === "headlight") mat.color = new THREE.Color("#F5F6FA");
      mesh.material = mat;
    });
    group.add(root);
    const lampL = cone(coneTex);
    const lampR = cone(coneTex);
    lights.add(lampL, lampR);
    return { spec, root, lampL, lampR };
  });
  const bubbles: Cars["bubbles"] = [];
  const update = (t: number) => {
    bubbles.length = 0;
    const cam = sampleCameraTarget(t);
    for (const n of nodes) {
      const z = n.spec.z(t);
      const near = n.spec.lane === "near";
      const x = near ? 9.55 : 11.15;
      const visible = Math.abs(z - cam.z) <= 14 && z > -20 && z < 20;
      n.root.visible = visible;
      n.lampL.visible = visible;
      n.lampR.visible = visible;
      if (!visible) continue;
      const heading = near ? 0 : Math.PI;
      n.root.position.set(x, 0, z);
      n.root.rotation.y = heading;
      const spin = (z * (near ? 1 : -1)) / 0.25;
      n.root.traverse((obj) => {
        if (obj.name.endsWith("_mesh") && obj.name.startsWith("wheel")) {
          obj.rotation.y = spin;
        }
      });
      const fx = Math.sin(heading);
      const fz = Math.cos(heading);
      const nose = 0.96;
      n.lampL.position.set(x + fx * nose - Math.cos(heading) * 0.35, 0.35, z + fz * nose + Math.sin(heading) * 0.35);
      n.lampR.position.set(x + fx * nose + Math.cos(heading) * 0.35, 0.35, z + fz * nose - Math.sin(heading) * 0.35);
      n.lampL.rotation.y = heading;
      n.lampR.rotation.y = heading;
      if (n.spec.bubbleAt != null && t >= n.spec.bubbleAt && t < 49.5) {
        bubbles.push({ x, y: 2.4, z, s: 1.6 });
      }
    }
  };
  return { group, lights, bubbles, update };
}

function cone(tex: THREE.Texture | null) {
  const geo = new THREE.PlaneGeometry(1.8, 2.2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex ?? undefined,
    color: "#F5F6FA",
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 3;
  m.rotation.x = -Math.PI / 2;
  return m;
}
