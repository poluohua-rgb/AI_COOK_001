import * as THREE from "three";
import layout from "../data/layout.json";
import { mulberry32 } from "../util/rng";
import type { Assets } from "../assets/loader";
import { buildNamed, textureOf } from "../assets/loader";

type FenceSeg = {
  id: string;
  axis: string;
  at: number;
  from: number;
  to: number;
  removedAt?: number;
  removedSpanZ?: number[];
};

function repeatTex(src: THREE.Texture | null, rx: number, ry: number, color: string) {
  const mat = new THREE.MeshLambertMaterial({ color });
  if (src) {
    const map = src.clone();
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(rx, ry);
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
    mat.map = map;
    mat.color.set("#ffffff");
  }
  return mat;
}

function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
  mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export type Environment = {
  group: THREE.Group;
  neLogs: THREE.Group;
  driveThru: THREE.Group;
};

export function createEnvironment(assets: Assets): Environment {
  const group = new THREE.Group();
  const g = layout.ground;

  const snow = textureOf(assets, g.snow.texture);
  const snowMat = repeatTex(snow, 80 / g.snow.texWorldSize, 80 / g.snow.texWorldSize, "#D9DAE8");
  snowMat.emissive = new THREE.Color("#1A2030");
  snowMat.emissiveIntensity = 0.06;
  const snowMesh = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), snowMat);
  snowMesh.rotation.x = -Math.PI / 2;
  snowMesh.position.y = g.snow.y;
  snowMesh.receiveShadow = true;
  group.add(snowMesh);

  const road = textureOf(assets, g.road.texture);
  const rw = g.road.x[1] - g.road.x[0];
  const roadMat = repeatTex(road, rw / g.road.texWorldSize, 80 / g.road.texWorldSize, "#A6B0C3");
  const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(rw, 80), roadMat);
  roadMesh.rotation.x = -Math.PI / 2;
  roadMesh.position.set((g.road.x[0] + g.road.x[1]) / 2, g.road.y, 0);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  group.add(
    box(g.roadCurb.x[0], g.roadCurb.x[1], 0, g.roadCurb.height, g.roadCurb.z[0], g.roadCurb.z[1], new THREE.MeshLambertMaterial({ color: "#E4EAF3" })),
  );

  const bankW = g.snowbankFar.x[1] - g.snowbankFar.x[0];
  const bank = new THREE.Mesh(
    new THREE.CapsuleGeometry(bankW / 2, 70, 4, 8),
    new THREE.MeshLambertMaterial({ color: "#DCE6F1", emissive: "#1A2030", emissiveIntensity: 0.05 }),
  );
  bank.rotation.z = Math.PI / 2;
  bank.position.set((g.snowbankFar.x[0] + g.snowbankFar.x[1]) / 2, g.snowbankFar.height * 0.16, 0);
  bank.scale.set(0.4, 1, 0.65);
  bank.receiveShadow = true;
  bank.castShadow = true;
  group.add(bank);

  const floor = g.woodFloor;
  const fw = floor.x[1] - floor.x[0];
  const fd = floor.z[1] - floor.z[0];
  const floorMat = repeatTex(textureOf(assets, floor.texture), fw / floor.texWorldSize, fd / floor.texWorldSize, "#E79E70");
  group.add(box(floor.x[0], floor.x[1], floor.top - floor.thickness, floor.top, floor.z[0], floor.z[1], floorMat));

  const counter = layout.objects.find((o) => o.id === "counter_main")!;
  const cb = counter.box!;
  const wood = textureOf(assets, "wood_counter.png");
  const topMat = repeatTex(wood, 1, 1, "#DA9074");
  const baseMat = repeatTex(wood, 1, 0.4, "#D79167");
  group.add(box(cb.x[0] - 0.02, cb.x[1] + 0.02, 0.63, counter.height ?? 0.75, cb.z[0], cb.z[1] + 0.08, topMat));
  group.add(box(cb.x[0] + 0.12, cb.x[1] - 0.12, 0, 0.63, cb.z[0] + 0.12, cb.z[1] - 0.04, baseMat));

  const { keep, hide } = fenceLogs();
  const neLogs = addLogs(group, assets, keep, hide);

  const gate = buildNamed(assets, "gate");
  if (gate) {
    gate.root.position.set(0, 0, (2.6 + 4.9) / 2);
    // Panels span local X. Yaw −90° runs them along the SW wall (world Z) with the arch facing −X.
    gate.root.rotation.y = -Math.PI / 2;
    group.add(gate.root);
  }
  addPosts(group, assets);

  for (const s of layout.stones) {
    group.add(stoneMesh(s.pos[0], s.pos[1], s.r, s.seed, textureOf(assets, "stone.png")));
  }

  for (const o of layout.objects) {
    if (!o.model || o.model === "counter" || o.model === "gate") continue;
    if (o.id === "drive_thru") continue;
    if (o.id.startsWith("choc_stack")) continue;
    const built = buildNamed(assets, o.model === "pine" ? "pine" : o.model);
    if (!built) continue;
    const root = built.root;
    if (o.pos) root.position.set(o.pos[0], o.pos[1], o.pos[2]);
    else if (o.box) {
      root.position.set((o.box.x[0] + o.box.x[1]) / 2, 0, (o.box.z[0] + o.box.z[1]) / 2);
    }
    if (typeof o.scale === "number") root.scale.setScalar(o.scale);
    if (o.id === "menu_board") {
      // Painted face is local −X. Yaw −90° turns that face toward −Z (the crowd). Tilt the top back.
      root.rotation.order = "YXZ";
      const yaw = (o as { rotY?: number }).rotY;
      root.rotation.y = typeof yaw === "number" ? yaw : -Math.PI / 2;
      root.rotation.x = (-22 * Math.PI) / 180;
      root.position.y = 0.15;
    }
    if (o.id === "lantern_2" && o.pedestal) {
      const p = o.pedestal as { x: number[]; z: number[]; height: number };
      group.add(box(p.x[0], p.x[1], 0, p.height, p.z[0], p.z[1], new THREE.MeshLambertMaterial({ color: "#C68F80" })));
    }
    group.add(root);
  }

  const drive = layout.objects.find((o) => o.id === "drive_thru")!;
  const driveThru = new THREE.Group();
  const db = drive.box!;
  const dcx = (db.x[0] + db.x[1]) / 2;
  const dcz = (db.z[0] + db.z[1]) / 2;
  driveThru.position.set(dcx, 0, dcz);
  const dWood = repeatTex(wood, 0.6, 1, "#DC9F81");
  const top = box(db.x[0], db.x[1], 0.63, drive.height ?? 0.75, db.z[0], db.z[1], dWood);
  const base = box(db.x[0] + 0.08, db.x[1] - 0.08, 0, 0.63, db.z[0] + 0.12, db.z[1] - 0.12, baseMat);
  top.position.x -= dcx;
  top.position.z -= dcz;
  base.position.x -= dcx;
  base.position.z -= dcz;
  driveThru.add(top, base);
  driveThru.visible = false;
  group.add(driveThru);

  return { group, neLogs, driveThru };
}

function fenceLogs() {
  const spec = layout.fences.log;
  const rng = mulberry32(spec.seed);
  const keep: { x: number; y: number; z: number; r: number; h: number }[] = [];
  const hide: typeof keep = [];
  const seen: { x: number; z: number }[] = [];
  for (const seg of layout.fences.segments as FenceSeg[]) {
    const span = seg.to - seg.from;
    const n = Math.max(1, Math.round(Math.abs(span) / spec.spacing));
    const step = span / n;
    for (let i = 0; i <= n; i++) {
      const p = seg.from + step * i;
      const alongX = seg.axis === "X" || seg.axis === "Z_line";
      const x = alongX ? p : seg.at;
      const z = alongX ? seg.at : p;
      if (seen.some((s) => Math.hypot(s.x - x, s.z - z) < 0.05)) continue;
      seen.push({ x, z });
      const r = spec.radius + (rng() * 2 - 1) * spec.radiusJitter;
      const h = spec.height + (rng() * 2 - 1) * (spec.heightJitter / 2);
      const log = { x, y: h / 2, z, r, h };
      const spanZ = seg.removedSpanZ;
      if (spanZ && z >= spanZ[0] && z <= spanZ[1]) hide.push(log);
      else keep.push(log);
    }
  }
  return { keep, hide };
}

function addLogs(
  group: THREE.Group,
  assets: Assets,
  keep: { x: number; y: number; z: number; r: number; h: number }[],
  hide: { x: number; y: number; z: number; r: number; h: number }[],
) {
  const bark = textureOf(assets, "log_bark.png");
  const top = textureOf(assets, "log_top.png");
  const sideGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true, Math.PI, Math.PI * 2);
  const capGeo = new THREE.CircleGeometry(1, 10);
  capGeo.rotateX(-Math.PI / 2);
  const sideMat = new THREE.MeshLambertMaterial({ map: bark ?? undefined, color: bark ? "#ffffff" : "#E79D73" });
  const capMat = new THREE.MeshLambertMaterial({ map: top ?? undefined, color: top ? "#ffffff" : "#D09080" });
  const fill = (list: typeof keep, into: THREE.Group) => {
    if (!list.length) return null;
    const sides = new THREE.InstancedMesh(sideGeo, sideMat, list.length);
    const caps = new THREE.InstancedMesh(capGeo, capMat, list.length);
    sides.castShadow = true;
    sides.receiveShadow = true;
    caps.castShadow = true;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    list.forEach((log, i) => {
      p.set(log.x, log.y, log.z);
      s.set(log.r, log.h, log.r);
      m.compose(p, q, s);
      sides.setMatrixAt(i, m);
      p.set(log.x, log.h, log.z);
      // The cap disc lies in XZ after rotateX, so scale X and Z, not Y.
      s.set(log.r, 1, log.r);
      m.compose(p, q, s);
      caps.setMatrixAt(i, m);
    });
    into.add(sides, caps);
    return sides;
  };
  fill(keep, group);
  const hideGroup = new THREE.Group();
  fill(hide, hideGroup);
  group.add(hideGroup);
  return hideGroup;
}

function addPosts(group: THREE.Group, assets: Assets) {
  const bark = textureOf(assets, "log_bark.png");
  const top = textureOf(assets, "log_top.png");
  for (const z of [2.6, 4.9]) {
    const side = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 1.05, 10, 1, true, Math.PI, Math.PI * 2),
      new THREE.MeshLambertMaterial({ map: bark ?? undefined, color: bark ? "#ffffff" : "#E79D73" }),
    );
    side.position.set(0, 0.525, z);
    side.castShadow = true;
    const cap = new THREE.Mesh(
      new THREE.CircleGeometry(0.2, 10),
      new THREE.MeshLambertMaterial({ map: top ?? undefined, color: top ? "#ffffff" : "#D09080" }),
    );
    cap.rotation.x = -Math.PI / 2;
    cap.position.set(0, 1.05, z);
    group.add(side, cap);
  }
}

function stoneMesh(x: number, z: number, r: number, seed: number, tex: THREE.Texture | null) {
  const rng = mulberry32(seed + 20);
  const n = 7 + Math.floor(rng() * 3);
  const shape = new THREE.Shape();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (0.78 + rng() * 0.28);
    const px = Math.cos(a) * rr;
    const pz = Math.sin(a) * rr;
    if (i === 0) shape.moveTo(px, pz);
    else shape.lineTo(px, pz);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshLambertMaterial({ map: tex ?? undefined, color: tex ? "#ffffff" : "#B0AABE" });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, 0.02, z);
  mesh.receiveShadow = true;
  return mesh;
}
