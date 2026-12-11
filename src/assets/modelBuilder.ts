import * as THREE from "three";
import {
  applyBoxUv,
  applyCylinderUv,
  applyRect,
  applyRoundBoxUv,
  boxGeom,
  capsuleGeom,
  coneGeom,
  cylinderGeom,
  latheGeom,
  planeGeom,
  Rect,
  roundBoxGeom,
  sphereGeom,
  torusGeom,
} from "./prims";

export type ModelDef = {
  name: string;
  height: number;
  width: number;
  textures?: Record<string, string>;
  materials?: Record<string, MatDef>;
  parts: PartDef[];
  sockets?: Record<string, { parent?: string; pos: number[] }>;
  bounds?: { min: number[]; max: number[] };
};

type MatDef = {
  map?: string;
  color?: string;
  emissive?: string;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  type?: "lambert" | "standard" | "basic";
  roughness?: number;
  metalness?: number;
};

type PartDef = {
  id: string;
  parent?: string;
  prim: string;
  args?: Record<string, unknown>;
  pos?: number[];
  pivot?: number[];
  rot?: number[];
  scale?: number[];
  mat?: string;
  uv?: { px?: number[]; cap?: number[]; faces?: Record<string, number[]> };
  castShadow?: boolean;
  visible?: boolean;
};

const FALLBACK: Record<string, string> = {
  parka: "#53D7E5",
  coat: "#267DB6",
  hood: "#53D7E5",
  sleeve: "#53D7E5",
  skin: "#BFAAA5",
  fur: "#F1DDE2",
  leather: "#4D1400",
  jacket: "#F7EDEA",
  toque: "#F7DCD9",
  pants: "#4A3A38",
  shoe: "#4D1400",
  chefSkin: "#D9B4A6",
  moustache: "#3A2620",
  beanie: "#C85264",
  customer: "#C85264",
  furband: "#C2B1BD",
  mitt: "#743949",
  pom: "#F1DDE2",
  body: "#E8E8E8",
  cabin: "#FFFFFF",
  snowcap: "#F4F7FB",
  wheel: "#2A2A30",
  light: "#FFE891",
  iron: "#68514B",
  rim: "#DAD1D1",
  cocoa: "#7C3835",
  wood: "#CB8A69",
  bar: "#CE6D52",
  mug: "#FDEBE8",
  bill: "#73FF08",
};

export type BuiltModel = {
  root: THREE.Group;
  joints: Map<string, THREE.Object3D>;
  sockets: Map<string, THREE.Object3D>;
  restRot: Map<string, THREE.Euler>;
  restPos: Map<string, THREE.Vector3>;
  meshes: THREE.Mesh[];
  measured: { height: number; width: number; min?: THREE.Vector3; max?: THREE.Vector3 };
};

function num(args: Record<string, unknown> | undefined, key: string, d = 0) {
  const v = args?.[key];
  return typeof v === "number" ? v : d;
}

function makeGeom(part: PartDef, texSize: { w: number; h: number } | null) {
  const a = part.args ?? {};
  const prim = part.prim;
  let geo: THREE.BufferGeometry;
  if (prim === "box") geo = boxGeom(num(a, "w", 1), num(a, "h", 1), num(a, "d", 1));
  else if (prim === "roundBox") geo = roundBoxGeom(num(a, "w", 1), num(a, "h", 1), num(a, "d", 1), num(a, "r", 0.02));
  else if (prim === "cylinder") {
    // Partial arcs are centred on +Z. Three.js theta 0 is +Z (x = r·sin θ, z = r·cos θ).
    const arcDeg = typeof a.arc === "number" ? a.arc : null;
    const thetaLen = arcDeg != null ? (arcDeg * Math.PI) / 180 : num(a, "thetaLen", Math.PI * 2);
    const thetaStart = arcDeg != null ? -thetaLen / 2 : Math.PI;
    geo = cylinderGeom(
      num(a, "rTop", num(a, "r", 0.2)),
      num(a, "rBottom", num(a, "r", 0.2)),
      num(a, "h", 1),
      num(a, "seg", 16),
      !!a.open,
      thetaStart,
      thetaLen,
    );
  }
  else if (prim === "cone") {
    const arcDeg = typeof a.arc === "number" ? a.arc : null;
    const thetaLen = arcDeg != null ? (arcDeg * Math.PI) / 180 : num(a, "thetaLen", Math.PI * 2);
    const thetaStart = arcDeg != null ? -thetaLen / 2 : Math.PI;
    geo = coneGeom(num(a, "r", 0.2), num(a, "h", 1), num(a, "seg", 16), thetaStart, thetaLen);
  }
  else if (prim === "sphere") geo = sphereGeom(num(a, "r", 0.2), num(a, "wSeg", 16), num(a, "hSeg", 12), num(a, "thetaLen", Math.PI));
  else if (prim === "capsule") geo = capsuleGeom(num(a, "r", 0.1), num(a, "len", 0.3), num(a, "seg", 8));
  else if (prim === "torus") geo = torusGeom(num(a, "R", 0.3), num(a, "r", 0.05), num(a, "arc", 360), num(a, "seg", 24));
  else if (prim === "plane") geo = planeGeom(num(a, "w", 1), num(a, "h", 1));
  else if (prim === "lathe") geo = latheGeom((a.points as number[][]) ?? [[0.2, 0], [0.2, 1]], num(a, "seg", 16));
  else geo = boxGeom(0.2, 0.2, 0.2);

  if (texSize && part.uv) {
    const px = part.uv.px as Rect | undefined;
    const cap = part.uv.cap as Rect | undefined;
    if (prim === "roundBox") {
      applyRoundBoxUv(
        geo,
        { px, faces: part.uv.faces as Record<string, Rect> | undefined },
        num(a, "w", 1),
        num(a, "h", 1),
        num(a, "d", 1),
        texSize.w,
        texSize.h,
      );
    } else if (prim === "box") {
      applyBoxUv(geo, { px, cap, faces: part.uv.faces as Record<string, Rect> | undefined }, texSize.w, texSize.h);
    } else if (prim === "cylinder" || prim === "cone") {
      applyCylinderUv(geo, px, cap ?? px, texSize.w, texSize.h);
    } else if (px) applyRect(geo, px, texSize.w, texSize.h);
  }
  return geo;
}

function makeMat(key: string | undefined, def: MatDef | undefined, maps?: Map<string, THREE.Texture>) {
  const mapName = def?.map;
  const map = mapName && maps ? maps.get(mapName) ?? null : null;
  const fallback = (key && FALLBACK[key]) || def?.color || "#888888";
  const color = new THREE.Color(map ? def?.color || "#ffffff" : fallback);
  const emissive = new THREE.Color(def?.emissive || "#000000");
  const ei = def?.emissiveIntensity ?? (def?.emissive ? 1 : 0);
  const emissiveMap = def?.emissive && map ? map : null;
  const transparent = !!def?.transparent;
  const opacity = def?.opacity ?? 1;
  if (def?.type === "basic") {
    return new THREE.MeshBasicMaterial({ color, map, transparent, opacity });
  }
  if (def?.type === "standard") {
    return new THREE.MeshStandardMaterial({
      color,
      map,
      emissive,
      emissiveMap,
      emissiveIntensity: ei,
      roughness: def.roughness ?? 0.5,
      metalness: def.metalness ?? 0.3,
      transparent,
      opacity,
    });
  }
  return new THREE.MeshLambertMaterial({ color, map, emissive, emissiveMap, emissiveIntensity: ei, transparent, opacity });
}

export function buildModel(def: ModelDef, maps?: Map<string, THREE.Texture>, texSize?: { w: number; h: number } | null): BuiltModel {
  const root = new THREE.Group();
  root.name = def.name;
  const joints = new Map<string, THREE.Object3D>();
  const restRot = new Map<string, THREE.Euler>();
  const restPos = new Map<string, THREE.Vector3>();
  const meshes: THREE.Mesh[] = [];

  for (const part of def.parts) {
    const node = new THREE.Object3D();
    node.name = part.id;
    joints.set(part.id, node);
  }
  for (const part of def.parts) {
    const node = joints.get(part.id)!;
    const parent = part.parent ? joints.get(part.parent) : root;
    (parent ?? root).add(node);
    const pos = part.pos ?? [0, 0, 0];
    node.position.set(pos[0], pos[1], pos[2]);
    if (part.rot) node.rotation.set((part.rot[0] * Math.PI) / 180, (part.rot[1] * Math.PI) / 180, (part.rot[2] * Math.PI) / 180);
    if (part.scale) node.scale.set(part.scale[0], part.scale[1], part.scale[2]);
    restRot.set(part.id, node.rotation.clone());
    restPos.set(part.id, node.position.clone());
    const geo = makeGeom(part, texSize ?? null);
    const mat = makeMat(part.mat, part.mat ? def.materials?.[part.mat] : undefined, maps);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = part.visible !== false;
    mesh.castShadow = part.visible !== false && part.castShadow !== false;
    mesh.receiveShadow = true;
    mesh.name = part.id + "_mesh";
    mesh.userData.matKey = part.mat ?? "";
    const pv = part.pivot ?? [0, 0, 0];
    mesh.position.set(pv[0], pv[1], pv[2]);
    node.add(mesh);
    meshes.push(mesh);
  }

  const sockets = new Map<string, THREE.Object3D>();
  if (def.sockets) {
    for (const [name, sock] of Object.entries(def.sockets)) {
      const s = new THREE.Object3D();
      s.name = "socket_" + name;
      s.position.set(sock.pos[0], sock.pos[1], sock.pos[2]);
      const parent = sock.parent ? joints.get(sock.parent) : root;
      (parent ?? root).add(s);
      sockets.set(name, s);
    }
  }

  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  for (const m of meshes) {
    if (!m.visible) continue;
    const pos = m.geometry.getAttribute("position");
    if (!pos) continue;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos as THREE.BufferAttribute, i).applyMatrix4(m.matrixWorld);
      box.expandByPoint(v);
    }
  }
  const size = box.getSize(new THREE.Vector3());
  const measured = { height: size.y, width: size.x, min: box.min.clone(), max: box.max.clone() };
  const bounds = def.bounds;
  if (bounds) {
    const tol = 0.03;
    const axes = [0, 1, 2] as const;
    const bad = axes.some((i) => Math.abs(box.min.getComponent(i) - bounds.min[i]) > tol || Math.abs(box.max.getComponent(i) - bounds.max[i]) > tol);
    if (bad) {
      const msg = `${def.name} visible bounds [${box.min.toArray().map((n) => n.toFixed(3))}]–[${box.max.toArray().map((n) => n.toFixed(3))}] vs [${bounds.min}]–[${bounds.max}]`;
      if (typeof process !== "undefined" && process.env?.VITEST) throw new Error(msg);
      console.warn(msg);
    }
  } else {
    const hErr = Math.abs(measured.height - def.height) / def.height;
    const wErr = Math.abs(measured.width - def.width) / def.width;
    if (hErr > 0.03 || wErr > 0.03) {
      const msg = `${def.name} bbox ${measured.height.toFixed(3)} x ${measured.width.toFixed(3)} vs ${def.height} x ${def.width}`;
      if (typeof process !== "undefined" && process.env?.VITEST) throw new Error(msg);
      console.warn(msg);
    }
  }
  return { root, joints, sockets, restRot, restPos, meshes, measured };
}

export function assertModelSize(def: ModelDef) {
  const built = buildModel(def);
  return built.measured;
}
