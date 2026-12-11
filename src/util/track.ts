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

/**
 * Lateral correction from the round-2 stops, plus a constant lift. Crown and
 * feet were both about 14 px too low (the hood is not short). +0.258 x and
 * −0.260 z raises the figure ~14 px with almost no horizontal shift.
 * Camera landmarks already sit on the reference, so the camera track is unchanged.
 */
const HERO_LIFT = { x: 0.258, z: -0.26 };
const HERO_NUDGE: [number, number, number][] = [
  [0, 0, 0],
  [2.2, -0.433, 0.488],
  [6.2, -0.188, 0.033],
  [18.8, -0.524, 0.397],
  [24.2, 0.319, -0.087],
  [32, -0.414, 0.47],
  [41, -0.285, 0.157],
  // At 42 s he was standing on belt 1. Screen-left and slightly up puts him on the planks.
  [42, -0.38, 0.09],
  [44, -0.06, 0.06],
  [48.4, 0.337, -0.105],
  [49.5, 0.337, -0.105],
];

function heroNudge(t: number) {
  const keys = HERO_NUDGE;
  if (t <= keys[0][0]) return { x: keys[0][1], z: keys[0][2] };
  const last = keys[keys.length - 1];
  if (t >= last[0]) return { x: last[1], z: last[2] };
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (t < a[0] || t > b[0]) continue;
    const u = (t - a[0]) / (b[0] - a[0] || 1);
    const s = u * u * (3 - 2 * u);
    return { x: a[1] + (b[1] - a[1]) * s, z: a[2] + (b[2] - a[2]) * s };
  }
  return { x: 0, z: 0 };
}

export function sampleHero(t: number): HeroSample {
  const max = hero.frames - 1;
  const f = Math.min(Math.max(t * 30, 0), max);
  const i = Math.min(max, Math.round(f));
  const n = heroNudge(t);
  return {
    x: sampleArray(hero.x, f) + n.x + HERO_LIFT.x,
    z: sampleArray(hero.z, f) + n.z + HERO_LIFT.z,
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

/** World point on the hero. Stack lean pitches around the socket the artist published. */
export function heroLocalToWorld(
  h: HeroSample,
  local: [number, number, number],
  applyLean = false,
  pivot?: [number, number, number],
): [number, number, number] {
  let x = local[0];
  let y = local[1];
  let z = local[2];
  if (applyLean && pivot) {
    const dy = y - pivot[1];
    const dz = z - pivot[2];
    const c = Math.cos(h.lean);
    const s = Math.sin(h.lean);
    y = pivot[1] + dy * c - dz * s;
    z = pivot[2] + dy * s + dz * c;
  }
  const ch = Math.cos(h.heading);
  const sh = Math.sin(h.heading);
  return [h.x + x * ch + z * sh, y, h.z - x * sh + z * ch];
}
