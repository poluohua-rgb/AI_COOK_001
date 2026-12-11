import * as THREE from "three";
import timeline from "../data/timeline.json";
import { BELT1, BELT2, beltLength, type BeltPt } from "../world/beltPath";
import { textureOf, type Assets } from "../assets/loader";

const VS = /* glsl */ `
varying vec2 vUv;
varying float vH;
void main() {
  vUv = uv;
  vH = uv.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FS = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying float vH;
uniform sampler2D uFlame;
uniform sampler2D uStreak;
uniform float uTime;
uniform float uAlpha;
uniform float uEdge;
uniform float uWarm;
void main() {
  float h = clamp(vH, 0.0, 1.0);
  vec4 flame = texture2D(uFlame, vec2(vUv.x, h));
  float fa = pow(max(flame.a, 0.001), 0.42);
  float streak = texture2D(uStreak, vec2(vUv.x * 2.0, h - uTime * 1.6)).r;
  float side = uEdge > 0.5 ? smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x) : 1.0;
  float core = smoothstep(0.2, 0.9, fa);
  vec3 gold = mix(vec3(1.0, 0.78, 0.13), vec3(1.0, 0.82, 0.25), uWarm);
  vec3 col = mix(gold, vec3(1.0, 0.94, 0.45), core * 0.35);
  float a = uAlpha * side * fa * (0.78 + 0.22 * streak);
  a *= smoothstep(1.0, 0.72, h);
  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
}
`;

export function createBeams(assets: Assets) {
  const group = new THREE.Group();
  const streak = textureOf(assets, "beam_streaks.png");
  if (streak) {
    streak.wrapS = THREE.RepeatWrapping;
    streak.wrapT = THREE.RepeatWrapping;
  }
  const flameTex = textureOf(assets, "beam_flame.png");
  if (flameTex) {
    flameTex.wrapS = THREE.RepeatWrapping;
    flameTex.wrapT = THREE.ClampToEdgeWrapping;
    flameTex.colorSpace = THREE.SRGBColorSpace;
  }
  const mats: THREE.ShaderMaterial[] = [];
  const makeMat = (warm = 0) => {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uFlame: { value: flameTex },
        uStreak: { value: streak },
        uTime: { value: 0 },
        uAlpha: { value: 0 },
        uEdge: { value: 0 },
        uWarm: { value: warm },
      },
      vertexShader: VS,
      fragmentShader: FS,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    });
    mat.toneMapped = false;
    mats.push(mat);
    return mat;
  };

  const floorMap = textureOf(assets, "beam_floor.png");
  if (floorMap) {
    floorMap.wrapS = THREE.RepeatWrapping;
    floorMap.colorSpace = THREE.SRGBColorSpace;
  }
  const b1 = timeline.beams[0];
  const flameMat = makeMat(0);
  flameMat.uniforms.uEdge.value = 1;
  const flame = columnFlame(b1.center![0], b1.center![1], (b1.height ?? 2.2) * 0.72, flameMat);
  group.add(flame);
  const padGlow = floorBand(b1.center![0], b1.center![1], 1.7, 1.15, floorMap);
  group.add(padGlow);

  const h2 = (timeline.beams[1].height ?? 1.4) * 1.25;
  const h3 = (timeline.beams[2].height ?? 1.4) * 1.25 * 0.78;
  const layers2 = layeredCurtain(BELT1, h2, makeMat(0));
  const layers3 = layeredCurtain(BELT2, h3, makeMat(0));
  group.add(layers2.group, layers3.group);
  const floor2 = pathFloor(BELT1, 1.7, floorMap);
  const floor3 = pathFloor(BELT2, 1.7, floorMap);
  group.add(floor2.mesh, floor3.mesh);

  const b4 = timeline.beams[3];
  const box = b4.box!;
  const h4 = (b4.height ?? 1.6) * 1.12;
  const shellMat = makeMat(1);
  const shell = new THREE.Group();
  shell.add(boxShell(box.x[0], box.x[1], box.z[0], box.z[1], h4, shellMat));
  shell.add(boxShell(box.x[0] + 0.18, box.x[1] - 0.18, box.z[0] + 0.18, box.z[1] - 0.18, h4 * 0.92, shellMat));
  shell.add(boxShell(box.x[0] - 0.22, box.x[1] + 0.22, box.z[0] - 0.22, box.z[1] + 0.22, h4 * 0.8, shellMat));
  group.add(shell);
  const boxGlow = floorRect(box.x[0] - 0.15, box.x[1] + 0.15, box.z[0] - 0.15, box.z[1] + 0.15, "#FFD23F");
  group.add(boxGlow);

  const sparks = sparkPool(group, 28);

  const update = (t: number) => {
    for (const m of mats) m.uniforms.uTime.value = t;
    const a1 = envelope(t, b1.t0, b1.t1);
    flameMat.uniforms.uAlpha.value = a1 * 0.95;
    flame.visible = a1 > 0.02;
    padGlow.visible = flame.visible;
    (padGlow.material as THREE.MeshBasicMaterial).opacity = a1 * 0.55;

    const beam2 = timeline.beams[1];
    const beam3 = timeline.beams[2];
    const a2 = envelope(t, beam2.t0, beam2.t1);
    const a3 = envelope(t, beam3.t0, beam3.t1);
    const s2 = sweep(t, beam2.t0, beam2.sweepEnd ?? beam2.t1, beltLength(BELT1));
    const s3 = sweep(t, beam3.t0, beam3.sweepEnd ?? beam3.t1, beltLength(BELT2));
    layers2.set(s2, a2 * 0.95);
    layers3.set(s3, a3 * 0.95);
    floor2.set(s2, a2);
    floor3.set(s3, a3);

    const a4 = envelope(t, b4.t0, b4.t1);
    shellMat.uniforms.uAlpha.value = a4 * 0.95;
    shell.visible = a4 > 0.02;
    boxGlow.visible = shell.visible;
    (boxGlow.material as THREE.MeshBasicMaterial).opacity = a4 * 0.5;

    const p2 = BELT1[Math.floor(BELT1.length / 2)];
    const p3 = BELT2[Math.floor(BELT2.length / 2)];
    riseSparks(sparks, t, [
      { on: a1, x: b1.center![0], z: b1.center![1], h: b1.height ?? 2.2 },
      { on: a2, x: p2.x, z: p2.z, h: h2 },
      { on: a3, x: p3.x, z: p3.z, h: h3 },
      { on: a4, x: (box.x[0] + box.x[1]) / 2, z: (box.z[0] + box.z[1]) / 2, h: h4 },
    ]);
  };
  return { group, update };
}

function envelope(t: number, t0: number, t1: number) {
  if (t < t0 || t > t1) return 0;
  const u = (t - t0) / (t1 - t0);
  if (u < 0.18) return u / 0.18;
  if (u > 0.82) return (1 - u) / 0.18;
  return 1;
}

function sweep(t: number, t0: number, tEnd: number, len: number) {
  if (t <= t0) return 0;
  if (t >= tEnd) return len;
  return len * ((t - t0) / (tEnd - t0));
}

function offsetPath(pts: BeltPt[], dist: number): BeltPt[] {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    return { ...p, x: p.x + (-dz / len) * dist, z: p.z + (dx / len) * dist };
  });
}

function curtain(pts: BeltPt[], height: number, mat: THREE.ShaderMaterial) {
  const geo = new THREE.BufferGeometry();
  const pos: number[] = [];
  const uv: number[] = [];
  const ss: number[] = [];
  for (const p of pts) {
    pos.push(p.x, p.y, p.z, p.x, p.y + height, p.z);
    const v = p.s / 2;
    uv.push(v, 0, v, 1);
    ss.push(p.s, p.s);
  }
  const idx: number[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("s", new THREE.Float32BufferAttribute(ss, 1));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 10;
  mesh.frustumCulled = false;
  return { mesh, geo, pts };
}

function layeredCurtain(pts: BeltPt[], height: number, mat: THREE.ShaderMaterial) {
  const group = new THREE.Group();
  const layers = [-0.32, 0, 0.32].map((d) => curtain(offsetPath(pts, d), height, mat));
  for (const layer of layers) group.add(layer.mesh);
  return {
    group,
    set: (sMax: number, alpha: number) => {
      mat.uniforms.uAlpha.value = alpha;
      mat.uniforms.uEdge.value = 0;
      for (const layer of layers) {
        const attr = layer.geo.getAttribute("s");
        let last = 0;
        for (let i = 0; i < layer.pts.length - 1; i++) if (attr.getX(i * 2) <= sMax) last = i + 1;
        layer.geo.setDrawRange(0, last * 6);
        layer.mesh.visible = alpha > 0.02 && last > 0;
      }
    },
  };
}

function pathFloor(pts: BeltPt[], width: number, map: THREE.Texture | null) {
  const geo = new THREE.BufferGeometry();
  const pos: number[] = [];
  const uv: number[] = [];
  const ss: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = (-dz / len) * width * 0.5;
    const nz = (dx / len) * width * 0.5;
    const p = pts[i];
    pos.push(p.x - nx, 0.04, p.z - nz, p.x + nx, 0.04, p.z + nz);
    const u = p.s / 1.6;
    uv.push(u, 0, u, 1);
    ss.push(p.s, p.s);
  }
  const idx: number[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("s", new THREE.Float32BufferAttribute(ss, 1));
  geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({
    map: map ?? undefined,
    color: "#ffffff",
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    opacity: 0,
    side: THREE.DoubleSide,
  });
  mat.toneMapped = false;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 9;
  mesh.frustumCulled = false;
  return {
    mesh,
    set: (sMax: number, alpha: number) => {
      const attr = geo.getAttribute("s");
      let last = 0;
      for (let i = 0; i < pts.length - 1; i++) if (attr.getX(i * 2) <= sMax) last = i + 1;
      geo.setDrawRange(0, last * 6);
      mesh.visible = alpha > 0.02 && last > 0;
      mat.opacity = alpha * 0.5;
    },
  };
}

function floorBand(x: number, z: number, w: number, d: number, map: THREE.Texture | null) {
  const mat = new THREE.MeshBasicMaterial({
    map: map ?? undefined,
    color: "#ffffff",
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    opacity: 0,
    side: THREE.DoubleSide,
  });
  mat.toneMapped = false;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.05, z);
  mesh.renderOrder = 9;
  return mesh;
}

function floorRect(x0: number, x1: number, z0: number, z1: number, color: string) {
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0,
  });
  mat.toneMapped = false;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set((x0 + x1) / 2, 0.05, (z0 + z1) / 2);
  mesh.renderOrder = 9;
  return mesh;
}

function boxShell(x0: number, x1: number, z0: number, z1: number, h: number, mat: THREE.ShaderMaterial) {
  const g = new THREE.BufferGeometry();
  const corners = [
    [x0, z0, x1, z0],
    [x1, z0, x1, z1],
    [x1, z1, x0, z1],
    [x0, z1, x0, z0],
  ];
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  corners.forEach(([ax, az, bx, bz], i) => {
    const o = i * 4;
    pos.push(ax, 0, az, bx, 0, bz, bx, h, bz, ax, h, az);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  });
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, mat);
  mesh.renderOrder = 10;
  mesh.frustumCulled = false;
  return mesh;
}

function columnFlame(x: number, z: number, h: number, mat: THREE.ShaderMaterial) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const geo = new THREE.PlaneGeometry(1.05 + i * 0.22, h, 1, 4);
    geo.translate(0, h * 0.46, 0);
    const mesh = new THREE.Mesh(geo, mat);
    const ox = (i - 1) * 0.1;
    mesh.position.set(x + ox, 0.02, z - ox);
    mesh.lookAt(x + ox - 20, h * 0.4 + 28.28, z - ox + 20);
    mesh.renderOrder = 10;
    mesh.frustumCulled = false;
    g.add(mesh);
  }
  return g;
}

function sparkPool(group: THREE.Group, n: number) {
  const sprites: THREE.Sprite[] = [];
  for (let i = 0; i < n; i++) {
    const mat = new THREE.SpriteMaterial({
      color: "#FFF47A",
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0,
    });
    const s = new THREE.Sprite(mat);
    s.visible = false;
    s.renderOrder = 11;
    group.add(s);
    sprites.push(s);
  }
  return sprites;
}

function riseSparks(
  sprites: THREE.Sprite[],
  t: number,
  beams: { on: number; x: number; z: number; h: number }[],
) {
  let i = 0;
  for (const b of beams) {
    for (let k = 0; k < 6 && i < sprites.length; k++, i++) {
      const s = sprites[i];
      if (b.on < 0.05) {
        s.visible = false;
        continue;
      }
      const u = (t * 1.7 + k * 0.17) % 1;
      s.visible = true;
      s.position.set(b.x + Math.sin(k * 2.1) * 0.45, u * b.h, b.z + Math.cos(k * 1.7) * 0.45);
      s.scale.setScalar(0.16 + 0.14 * (1 - u));
      (s.material as THREE.SpriteMaterial).opacity = b.on * (1 - u) * 0.95;
    }
  }
  for (; i < sprites.length; i++) sprites[i].visible = false;
}
