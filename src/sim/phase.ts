import timeline from "../data/timeline.json";

export type CarryKind = "bars" | "mugs" | "cash";

export function carryKind(t: number): CarryKind | null {
  for (const c of timeline.hero.carry) {
    if (t >= c.t0 && t < c.t1) return c.type as CarryKind;
  }
  return null;
}

export function heroAction(t: number): "stir" | "toss" | "spend" | null {
  for (const a of timeline.hero.actions) {
    if (t >= a.t0 && t < a.t1) return a.type as "stir" | "toss" | "spend";
  }
  return null;
}

export function beatAt(t: number): string {
  for (const beat of timeline.beats) {
    const b = beat as [string, number, number, string];
    if (t >= b[1] && t < b[2]) return b[0];
  }
  return "B17";
}

export function chefStirring(t: number) {
  if (t < timeline.chef.spawnAt) return false;
  for (const w of timeline.chef.stir) if (t >= w[0] && t < w[1]) return true;
  return false;
}

export function anyoneStirring(t: number) {
  return heroAction(t) === "stir" || chefStirring(t);
}

/** Cocoa angle in radians. 0.5 rev/s, plus 1.5 rev/s (2.0 total) while someone stirs. */
export function cocoaAngle(t: number) {
  return (0.5 * t + extraRate(t)) * Math.PI * 2;
}

function extraRate(t: number) {
  // Integral of +1.5 rev/s over the union of stir windows.
  const spans: [number, number][] = [[5.9, 9.27]];
  for (const w of timeline.chef.stir) spans.push([w[0], w[1]]);
  spans.sort((a, b) => a[0] - b[0]);
  let acc = 0;
  let cursor = 0;
  for (const [a, b] of spans) {
    const lo = Math.max(a, cursor);
    const hi = Math.min(b, t);
    if (hi > lo) acc += hi - lo;
    cursor = Math.max(cursor, b);
    if (cursor >= t) break;
  }
  return 1.5 * acc;
}

export function cauldronBubble(t: number): "bar" | "alert" | "check" | "hidden" {
  for (const row of timeline.cauldronBubble.states) {
    const s = row as [number, number, string];
    if (t >= s[0] && t < s[1]) return s[2] as "alert" | "check" | "hidden";
  }
  return "bar";
}

export function triggerGreen(t: number) {
  for (const w of timeline.pads.trigger.green) if (t >= w[0] && t < w[1]) return true;
  return false;
}
