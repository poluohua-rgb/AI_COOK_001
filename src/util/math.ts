export type V3 = [number, number, number];

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function lerpAngle(a: number, b: number, t: number) {
  let d = b - a;
  const pi2 = Math.PI * 2;
  while (d > Math.PI) d -= pi2;
  while (d < -Math.PI) d += pi2;
  return a + d * t;
}

export function easeInOutSine(t: number) {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}
export function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}
export function easeOutCubic(t: number) {
  return 1 - (1 - t) ** 3;
}
export function easeOutBack(t: number) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
}

/** 0 → 1.12 → 1 over u in [0,1]. */
export function popOvershoot(u: number) {
  const x = clamp(u, 0, 1);
  if (x < 0.65) return lerp(0, 1.12, easeOutCubic(x / 0.65));
  return lerp(1.12, 1, (x - 0.65) / 0.35);
}

export function parabola(a: V3, b: V3, h: number, s: number): V3 {
  const k = 4 * s * (1 - s);
  return [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s + h * k, a[2] + (b[2] - a[2]) * s];
}

export function sampleArray(arr: ArrayLike<number>, f: number) {
  const max = arr.length - 1;
  const fc = clamp(f, 0, max);
  const i0 = Math.floor(fc);
  const i1 = Math.min(i0 + 1, max);
  return lerp(arr[i0], arr[i1], fc - i0);
}

export function sampleAngle(arr: ArrayLike<number>, f: number) {
  const max = arr.length - 1;
  const fc = clamp(f, 0, max);
  const i0 = Math.floor(fc);
  const i1 = Math.min(i0 + 1, max);
  return lerpAngle(arr[i0], arr[i1], fc - i0);
}

export const DEG = Math.PI / 180;
