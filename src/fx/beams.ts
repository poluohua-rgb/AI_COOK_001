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
void main() {
  float h = clamp(vH, 0.0, 1.0);
  vec4 flame = texture2D(uFlame, vec2(vUv.x, h));
  float streak = texture2D(uStreak, vec2(vUv.x * 3.0, h - uTime * 1.6)).r;
  float side = uEdge > 0.5 ? smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x) : 1.0;
  float a = uAlpha * flame.a * side * (0.35 + 0.65 * streak);
  gl_FragColor = vec4(flame.rgb, a);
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
  const ringTex = textureOf(assets, "ring_glow.png");
  const mats: THREE.ShaderMaterial[] = [];
  const makeMat = () => {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uFlame: { value: flameTex },
        uStreak: { value: streak },
        uTime: { value: 0 },
        uAlpha: { value: 0 },
        uEdge: { value: 0 },
      },
      vertexShader: VS,
      fragmentShader: FS,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    mat.toneMapped = false;
    mats.push(mat);
    return mat;
  };

  const b1 = timeline.beams[0];
  const flameMat = makeMat();
  flameMat.uniforms.uEdge.value = 1;
  const flame = crossFlame(b1.center![0], b1.center![1], 1.35, b1.height ?? 2.2, flameMat);
  group.add(flame);
  const sparks = sparkPool(group, 18);
  const ring1 = ring(b1.center![0], b1.center![1], (b1.radius ?? 0.55) * 3.2, ringTex);
  group.add(ring1);

  const curtain2 = curtain(BELT1, timeline.beams[1].height ?? 1.4, makeMat());
  const curtain3 = curtain(BELT2, timeline.beams[2].height ?? 1.4, makeMat());
  group.add(curtain2.mesh, curtain3.mesh);

  const b4 = timeline.beams[3];
  const box = b4.box!;
  const shell = boxShell(box.x[0], box.x[1], box.z[0], box.z[1], b4.height ?? 1.6, makeMat());
  group.add(shell);

  const update = (t: number) => {
    for (const m of mats) m.uniforms.uTime.value = t;
    const a1 = envelope(t, b1.t0, b1.t1);
    flameMat.uniforms.uAlpha.value = a1 * 0.85;
    flame.visible = a1 > 0.01;
    ring1.visible = flame.visible;
    (ring1.material as THREE.MeshBasicMaterial).opacity = a1 * 0.55;

    const beam2 = timeline.beams[1];
    const beam3 = timeline.beams[2];
    const a2 = envelope(t, beam2.t0, beam2.t1);
    const a3 = envelope(t, beam3.t0, beam3.t1);
    const s2 = sweep(t, beam2.t0, beam2.sweepEnd ?? beam2.t1, beltLength(BELT1));
    const s3 = sweep(t, beam3.t0, beam3.sweepEnd ?? beam3.t1, beltLength(BELT2));
    curtain2.set(s2, a2);
    curtain3.set(s3, a3);
    const a4 = envelope(t, b4.t0, b4.t1);
    (shell.material as THREE.ShaderMaterial).uniforms.uAlpha.value = a4;
    shell.visible = a4 > 0.01;
    const p2 = BELT1[Math.floor(BELT1.length / 2)];
    const p3 = BELT2[Math.floor(BELT2.length / 2)];
    const boxMidX = (box.x[0] + box.x[1]) / 2;
    const boxMidZ = (box.z[0] + box.z[1]) / 2;
    riseSparks(sparks, t, [
      { on: a1, x: b1.center![0], z: b1.center![1], h: b1.height ?? 2.2 },
      { on: a2, x: p2.x, z: p2.z, h: beam2.height ?? 1.4 },
      { on: a3, x: p3.x, z: p3.z, h: beam3.height ?? 1.4 },
      { on: a4, x: boxMidX, z: boxMidZ, h: b4.height ?? 1.6 },
    ]);
  };
  return { group, update };
}

function envelope(t: number, t0: number, t1: number) {
  if (t < t0 || t > t1) return 0;
  const d = t1 - t0;
  const u = (t - t0) / d;
  if (u < 0.3) return u / 0.3;
  if (u > 0.7) return (1 - u) / 0.3;
  return 1;
}

function sweep(t: number, t0: number, tEnd: number, len: number) {
  if (t <= t0) return 0;
  if (t >= tEnd) return len;
  return len * ((t - t0) / (tEnd - t0));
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
  return {
    mesh,
    set: (sMax: number, alpha: number) => {
      mat.uniforms.uAlpha.value = alpha;
      mat.uniforms.uEdge.value = 0.08;
      const attr = geo.getAttribute("s");
      let last = 0;
      for (let i = 0; i < pts.length - 1; i++) if (attr.getX(i * 2) <= sMax) last = i + 1;
      geo.setDrawRange(0, last * 6);
      mesh.visible = alpha > 0.01 && last > 0;
    },
  };
}

function boxShell(x0: number, x1: number, z0: number, z1: number, h: number, mat: THREE.ShaderMaterial) {
  const g = new THREE.BufferGeometry();
  const y0 = 0;
  const y1 = h;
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
    pos.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  });
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, mat);
  mesh.renderOrder = 10;
  return mesh;
}

function crossFlame(x: number, z: number, w: number, h: number, mat: THREE.ShaderMaterial) {
  const g = new THREE.Group();
  for (const yaw of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
    const geo = new THREE.PlaneGeometry(w, h, 1, 6);
    geo.translate(0, h / 2, 0);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0, z);
    mesh.rotation.y = yaw;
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
    for (let k = 0; k < 4 && i < sprites.length; k++, i++) {
      const s = sprites[i];
      if (b.on < 0.05) {
        s.visible = false;
        continue;
      }
      const u = (t * 1.7 + k * 0.23) % 1;
      s.visible = true;
      s.position.set(b.x + Math.sin(k * 2.1) * 0.22, u * b.h, b.z + Math.cos(k * 1.7) * 0.22);
      s.scale.setScalar(0.1 + 0.08 * (1 - u));
      (s.material as THREE.SpriteMaterial).opacity = b.on * (1 - u) * 0.85;
    }
  }
  for (; i < sprites.length; i++) sprites[i].visible = false;
}

function ring(x: number, z: number, size: number, tex: THREE.Texture | null) {
  const mat = new THREE.MeshBasicMaterial({
    map: tex ?? undefined,
    color: "#FFFFE0",
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.03, z);
  mesh.renderOrder = 9;
  return mesh;
}
