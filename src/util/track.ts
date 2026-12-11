import hero from "../data/hero-track.json";
import cam from "../data/camera-track.json";
import { sampleAngle, sampleArray } from "./math";

export type HeroSample = {
  x: number;
  z: number;
  heading: number;
  moving: boolean;
  v: number;
  lean: number;
  dist: number;
};

function kinematics(x: number[], z: number[]) {
  const n = x.length;
  const raw = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    const dt = (b - a) / 30;
    raw[i] = dt > 0 ? Math.hypot(x[b] - x[a], z[b] - z[a]) / dt : 0;
  }
  const v = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    let c = 0;
    for (let k = -2; k <= 2; k++) {
      s += raw[Math.min(n - 1, Math.max(0, i + k))];
      c++;
    }
    v[i] = s / c;
  }
  const acc = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    const dt = (b - a) / 30;
    acc[i] = dt > 0 ? (v[b] - v[a]) / dt : 0;
  }
  const dist = new Float64Array(n);
  for (let i = 1; i < n; i++) dist[i] = dist[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]);
  return { v, acc, dist };
}

/** Critically damped spring, ω = 14, toward −a·0.035. Output clamped to ±12°. */
function leanFromAcc(acc: Float64Array) {
  const n = acc.length;
  const out = new Float64Array(n);
  const dt = 1 / 30;
  const w = 14;
  const lim = (12 * Math.PI) / 180;
  let y = 0;
  let vel = 0;
  for (let i = 0; i < n; i++) {
    const u = -acc[i] * 0.035;
    const e0 = y - u;
    const c = vel + w * e0;
    const decay = Math.exp(-w * dt);
    y = u + (e0 + c * dt) * decay;
    vel = decay * (vel - w * c * dt);
    out[i] = Math.max(-lim, Math.min(lim, y));
  }
  return out;
}

const kin = kinematics(hero.x, hero.z);
const lean = leanFromAcc(kin.acc);

export function sampleHero(t: number): HeroSample {
  const max = hero.frames - 1;
  const f = Math.min(Math.max(t * 30, 0), max);
  const i = Math.min(max, Math.round(f));
  return {
    x: sampleArray(hero.x, f),
    z: sampleArray(hero.z, f),
    heading: sampleAngle(hero.heading, f),
    moving: hero.moving[i] === 1,
    v: sampleArray(kin.v, f),
    lean: sampleArray(lean, f),
    dist: sampleArray(kin.dist, f),
  };
}

export function sampleCameraTarget(t: number) {
  const max = cam.frames - 1;
  const f = Math.min(Math.max(t * 30, 0), max);
  return { x: sampleArray(cam.x, f), z: sampleArray(cam.z, f) };
}

/** World point on the hero, with the carry-stack lean applied around the chest socket. */
export function heroLocalToWorld(
  h: HeroSample,
  local: [number, number, number],
  applyLean = false,
): [number, number, number] {
  let x = local[0];
  let y = local[1];
  let z = local[2];
  if (applyLean) {
    const sy = 0.95;
    const sz = 0.42;
    const dy = y - sy;
    const dz = z - sz;
    const c = Math.cos(h.lean);
    const s = Math.sin(h.lean);
    y = sy + dy * c - dz * s;
    z = sz + dy * s + dz * c;
  }
  const ch = Math.cos(h.heading);
  const sh = Math.sin(h.heading);
  return [h.x + x * ch + z * sh, y, h.z - x * sh + z * ch];
}
