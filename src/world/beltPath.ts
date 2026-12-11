import layout from "../data/layout.json";

export type BeltPt = {
  s: number;
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
};

type Seg = {
  type: string;
  from?: number[];
  to?: number[];
  center?: number[];
  radius?: number;
  fromDeg?: number;
  toDeg?: number;
  y0?: number;
  y1?: number;
};

function pushUnique(raw: { x: number; y: number; z: number }[], p: { x: number; y: number; z: number }) {
  const last = raw[raw.length - 1];
  if (last && Math.hypot(last.x - p.x, last.y - p.y, last.z - p.z) < 1e-4) return;
  raw.push(p);
}

function build(segments: Seg[], surfaceY: number): BeltPt[] {
  const raw: { x: number; y: number; z: number }[] = [];
  for (const seg of segments) {
    if (seg.type === "arc" && seg.center && seg.radius != null && seg.fromDeg != null && seg.toDeg != null) {
      const steps = 12;
      for (let i = 0; i <= steps; i++) {
        const a = ((seg.fromDeg + ((seg.toDeg - seg.fromDeg) * i) / steps) * Math.PI) / 180;
        pushUnique(raw, {
          x: seg.center[0] + seg.radius * Math.cos(a),
          y: surfaceY,
          z: seg.center[1] + seg.radius * Math.sin(a),
        });
      }
    } else if (seg.from && seg.to) {
      const steps = seg.type === "ramp" ? 6 : 8;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const y = seg.type === "ramp" && seg.y0 != null && seg.y1 != null ? seg.y0 + (seg.y1 - seg.y0) * u : surfaceY;
        pushUnique(raw, {
          x: seg.from[0] + (seg.to[0] - seg.from[0]) * u,
          y,
          z: seg.from[1] + (seg.to[1] - seg.from[1]) * u,
        });
      }
    }
  }
  const pts: BeltPt[] = [];
  let s = 0;
  for (let i = 0; i < raw.length; i++) {
    if (i > 0) s += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y, raw[i].z - raw[i - 1].z);
    const a = raw[Math.max(0, i - 1)];
    const b = raw[Math.min(raw.length - 1, i + 1)];
    let tx = b.x - a.x;
    let ty = b.y - a.y;
    let tz = b.z - a.z;
    const len = Math.hypot(tx, ty, tz) || 1;
    tx /= len;
    ty /= len;
    tz /= len;
    pts.push({ s, x: raw[i].x, y: raw[i].y, z: raw[i].z, tx, ty, tz });
  }
  return pts;
}

export const BELT1 = build(layout.belts.belt1.path as Seg[], layout.belts.surfaceY);
export const BELT2 = build(layout.belts.belt2.path as Seg[], layout.belts.surfaceY);
export const BELT_SPEED = layout.belts.speed;

export function beltLength(pts: BeltPt[]) {
  return pts[pts.length - 1].s;
}

export function sampleBelt(pts: BeltPt[], s: number): BeltPt {
  const len = beltLength(pts);
  const c = Math.max(0, Math.min(len, s));
  let lo = 0;
  let hi = pts.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].s < c) lo = mid;
    else hi = mid;
  }
  const a = pts[lo];
  const b = pts[hi];
  const d = b.s - a.s || 1;
  const u = (c - a.s) / d;
  return {
    s: c,
    x: a.x + (b.x - a.x) * u,
    y: a.y + (b.y - a.y) * u,
    z: a.z + (b.z - a.z) * u,
    tx: a.tx + (b.tx - a.tx) * u,
    ty: a.ty + (b.ty - a.ty) * u,
    tz: a.tz + (b.tz - a.tz) * u,
  };
}
