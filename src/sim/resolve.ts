import type { HeroSample } from "../util/track";
import { heroLocalToWorld, sampleHero } from "../util/track";
import { BELT1, BELT2, BELT_SPEED, beltLength, sampleBelt, type BeltPt } from "../world/beltPath";
import { clamp, easeInOutSine, parabola, type V3 } from "../util/math";
import type { Anchor, Rec } from "./ledger";
import layout from "../data/layout.json";

const cells = (layout.objects.find((o) => o.id === "cash_pad") as { cells: number[][] }).cells;
const slotX = layout.counterMugSlots.x;
const slotZ = layout.counterMugSlots.z;

export function slotWorld(slot: number): V3 {
  return [slotX[slot], 0.96, slotZ];
}

export function pileWorld(col: number, layer: number): V3 {
  const c = cells[col];
  return [c[0], 0.06 + (layer + 0.5) * 0.135, c[1]];
}

function beltPts(belt: 1 | 2): BeltPt[] {
  return belt === 1 ? BELT1 : BELT2;
}

export function resolveAnchor(a: Anchor, t: number, hero: HeroSample): V3 {
  if (a.k === "w") return a.p;
  if (a.k === "carry") {
    const y = 0.95 + (a.i + 0.5) * a.pitch;
    return heroLocalToWorld(hero, [0, y, 0.42], true);
  }
  if (a.k === "hand") {
    return heroLocalToWorld(hero, [0.42 * a.side, 0.85 + a.lvl * 0.22, 0.3], false);
  }
  if (a.k === "ride") {
    const s = a.s0 + BELT_SPEED * (t - a.t0);
    const p = sampleBelt(beltPts(a.belt), s);
    return [p.x, p.y + a.lift, p.z];
  }
  if (a.k === "loop") {
    const len = beltLength(BELT2);
    let s = (a.s0 + BELT_SPEED * (t - 40.17)) % len;
    if (s < 0) s += len;
    const p = sampleBelt(BELT2, s);
    return [p.x, p.y + 0.05, p.z];
  }
  if (a.k === "slide") {
    const dur = Math.max(0.04, a.dur);
    const u = clamp((t - a.t0) / dur, 0, 1);
    const dst = slotWorld(a.slot);
    return [a.x + (dst[0] - a.x) * u, a.y + (dst[1] - a.y) * u, a.z + (dst[2] - a.z) * u];
  }
  const pw = pileWorld(a.col, a.layer);
  return pw;
}

export function recPosition(rec: Rec, t: number): { p: V3; tangent: { x: number; z: number } | null } {
  const heroNow = sampleHero(Math.min(t, 49.466));
  if (rec.arc != null && rec.from && rec.to) {
    const dur = rec.t1 - rec.t0 || 0.001;
    const u = clamp((t - rec.t0) / dur, 0, 1);
    const s = easeInOutSine(u);
    const hero0 = sampleHero(Math.min(rec.t0, 49.466));
    const from = resolveAnchor(rec.from, rec.t0, hero0);
    const to = resolveAnchor(rec.to, t, heroNow);
    return { p: parabola(from, to, rec.arc, s), tangent: null };
  }
  const a = rec.anchor;
  if (!a) return { p: [0, -10, 0], tangent: null };
  if (a.k === "ride" || a.k === "loop") {
    const pts = a.k === "loop" ? BELT2 : beltPts(a.belt);
    const s =
      a.k === "loop"
        ? (((a.s0 + BELT_SPEED * (t - 40.17)) % beltLength(BELT2)) + beltLength(BELT2)) % beltLength(BELT2)
        : a.s0 + BELT_SPEED * (t - a.t0);
    const sp = sampleBelt(pts, s);
    const lift = a.k === "ride" ? a.lift : 0.05;
    return { p: [sp.x, sp.y + lift, sp.z], tangent: { x: sp.tx, z: sp.tz } };
  }
  return { p: resolveAnchor(a, t, heroNow), tangent: null };
}

export function active(rec: Rec, t: number) {
  return t >= rec.t0 && t < rec.t1;
}
