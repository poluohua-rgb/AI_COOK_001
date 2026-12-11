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

const SOCKET = {
  carry: [0, 0.38, 0.62] as [number, number, number],
  back: [0, 0.42, -0.45] as [number, number, number],
  handL: [-0.45, 0.32, 0.4] as [number, number, number],
  handR: [0.45, 0.32, 0.4] as [number, number, number],
};

export function resolveAnchor(a: Anchor, t: number, hero: HeroSample, kind?: string): V3 {
  if (a.k === "w") return a.p;
  if (a.k === "carry") {
    if (kind === "bill") {
      const s = SOCKET.back;
      const y = s[1] + (a.i + 0.5) * a.pitch;
      const leaned = { ...hero, lean: hero.lean - 0.12 };
      return heroLocalToWorld(leaned, [s[0], y, s[2]], true, s);
    }
    if (kind === "mug") {
      const s = a.i % 2 === 0 ? SOCKET.handL : SOCKET.handR;
      const lvl = (a.i / 2) | 0;
      return heroLocalToWorld(hero, [s[0], s[1] + lvl * a.pitch, s[2]], false);
    }
    const s = SOCKET.carry;
    const y = s[1] + (a.i + 0.5) * a.pitch;
    return heroLocalToWorld(hero, [s[0], y, s[2]], true, s);
  }
  if (a.k === "hand") {
    const s = a.side < 0 ? SOCKET.handL : SOCKET.handR;
    return heroLocalToWorld(hero, [s[0], s[1] + a.lvl * 0.2, s[2]], false);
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
    const from = resolveAnchor(rec.from, rec.t0, hero0, rec.kind);
    const to = resolveAnchor(rec.to, t, heroNow, rec.kind);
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
  return { p: resolveAnchor(a, t, heroNow, rec.kind), tangent: null };
}

export function active(rec: Rec, t: number) {
  return t >= rec.t0 && t < rec.t1;
}
