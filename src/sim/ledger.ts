import layout from "../data/layout.json";
import timeline from "../data/timeline.json";
import { hash01 } from "../util/rng";
import { BELT1, BELT2, BELT_SPEED, beltLength, sampleBelt } from "../world/beltPath";
import type { V3 } from "../util/math";

export type Kind = "bar" | "mug" | "bill";

export type Anchor =
  | { k: "w"; p: V3 }
  | { k: "carry"; i: number; pitch: number }
  | { k: "hand"; side: number; lvl: number }
  | { k: "ride"; belt: 1 | 2; s0: number; t0: number; lift: number }
  | { k: "loop"; s0: number }
  | { k: "slide"; x: number; y: number; z: number; slot: number; t0: number; dur: number }
  | { k: "pile"; col: number; layer: number };

export type Rec = {
  kind: Kind;
  id: number;
  tag: string;
  t0: number;
  t1: number;
  arc: number | null;
  from: Anchor | null;
  to: Anchor | null;
  anchor: Anchor | null;
  spin: number;
  axis: V3;
  wobble: boolean;
  flat: boolean;
  along: boolean;
  trail: boolean;
  pileCol: number;
  pileLayer: number;
};

const END = 49.5;
const POT: V3 = [4.62, 0.22, 3.73];
const BIN_XZ: [number, number][] = [
  [4.55, 4.5],
  [4.95, 4.5],
  [4.55, 4.9],
  [4.95, 4.9],
];

function obj(id: string) {
  return layout.objects.find((o) => o.id === id) as unknown as {
    pos?: number[];
    stackOf?: number;
    barStep?: number;
    cells?: number[][];
  };
}

function axisOf(id: number): V3 {
  const x = hash01(id, 1) * 2 - 1;
  const y = hash01(id, 2) * 2 - 1;
  const z = hash01(id, 3) * 2 - 1;
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

function binPos(slot: number, layer: number): V3 {
  const [x, z] = BIN_XZ[slot];
  return [x, 0.1 + layer * 0.1, z];
}

function crowd(col: number): V3 {
  return [1.75 + 0.85 * col, 1.15, -0.4];
}

export type Ledger = {
  items: Rec[];
  spendCount: Record<string, number>;
};

export function buildLedger(): Ledger {
  const items: Rec[] = [];
  let seq = 1;
  const spendCount: Record<string, number> = {};

  const add = (r: Omit<Rec, "id" | "axis" | "pileCol" | "pileLayer"> & { pileCol?: number; pileLayer?: number }) => {
    const id = seq++;
    items.push({
      pileCol: -1,
      pileLayer: 0,
      axis: axisOf(id),
      ...r,
      id,
    });
    return items[items.length - 1];
  };

  const flight = (
    kind: Kind,
    tag: string,
    t0: number,
    t1: number,
    from: Anchor,
    to: Anchor,
    arc: number,
    spin: number,
    opts: Partial<Rec> = {},
  ) =>
    add({
      kind,
      tag,
      t0,
      t1,
      arc,
      from,
      to,
      anchor: null,
      spin,
      wobble: !!opts.wobble,
      flat: opts.flat !== false && kind !== "mug",
      along: !!opts.along,
      trail: !!opts.trail,
      pileCol: opts.pileCol,
      pileLayer: opts.pileLayer,
    });

  const still = (kind: Kind, tag: string, t0: number, t1: number, anchor: Anchor, opts: Partial<Rec> = {}) =>
    add({
      kind,
      tag,
      t0,
      t1,
      arc: null,
      from: null,
      to: null,
      anchor,
      spin: 0,
      wobble: false,
      flat: opts.flat !== false && kind !== "mug",
      along: !!opts.along,
      trail: false,
      pileCol: opts.pileCol,
      pileLayer: opts.pileLayer,
    });

  // Constant chocolate stacks.
  for (const id of ["choc_stack_front", "choc_stack_back"]) {
    const o = obj(id);
    const n = o.stackOf ?? 0;
    const step = o.barStep ?? 0.1;
    const base = o.pos ?? [0, 0, 0];
    for (let k = 0; k < n; k++) {
      still("bar", "stack", 0, END, { k: "w", p: [base[0], base[1] + 0.05 + k * step, base[2]] });
    }
  }
  const back = obj("choc_stack_back");
  const bpos = back.pos ?? [1.6, 0.15, 5.98];
  const stackTop: V3 = [bpos[0], (bpos[1] ?? 0.15) + ((back.stackOf ?? 20) - 0.5) * (back.barStep ?? 0.1), bpos[2]];

  // Bars: pickups, carry, dumps into the bin, hops to the pot.
  type BinRec = { slot: number; layer: number; rec: Rec };
  const bin: BinRec[] = [];
  const ev: { t: number; ord: number; fn: () => void }[] = [];
  const freeCell = () => {
    const used = new Set(bin.map((b) => b.layer * 4 + b.slot));
    let i = 0;
    while (used.has(i)) i++;
    return { slot: i % 4, layer: (i / 4) | 0 };
  };
  const takeTop = () => {
    if (!bin.length) throw new Error("bin underflow");
    let bi = 0;
    for (let i = 1; i < bin.length; i++) {
      const a = bin[i];
      const b = bin[bi];
      if (a.layer > b.layer || (a.layer === b.layer && a.slot > b.slot)) bi = i;
    }
    return bin.splice(bi, 1)[0];
  };

  timeline.bars.pickups.forEach((pick, pi) => {
    const dump = timeline.bars.dumps[pi];
    for (let k = 0; k < pick.n; k++) {
      const tL = pick.t0 + k * 0.1;
      const tLand = tL + timeline.bars.flight;
      const tDump = dump.t0 + (pick.n - 1 - k) * 0.1;
      const tBin = tDump + timeline.bars.flight;
      flight("bar", "flight", tL, tLand, { k: "w", p: stackTop }, { k: "carry", i: k, pitch: 0.1 }, timeline.bars.arcHeight, 0.5);
      still("bar", "carry", tLand, tDump, { k: "carry", i: k, pitch: 0.1 });
      ev.push({
        t: tBin,
        ord: 0,
        fn: () => {
          const cell = freeCell();
          flight(
            "bar",
            "flight",
            tDump,
            tBin,
            { k: "carry", i: k, pitch: 0.1 },
            { k: "w", p: binPos(cell.slot, cell.layer) },
            timeline.bars.arcHeight,
            0.5,
          );
          const rec = still("bar", "bin", tBin, END, { k: "w", p: binPos(cell.slot, cell.layer) });
          bin.push({ ...cell, rec });
        },
      });
    }
  });

  for (const t of timeline.bars.binToPot) {
    ev.push({
      t,
      ord: 1,
      fn: () => {
        const top = takeTop();
        top.rec.t1 = t;
        const p = (top.rec.anchor as { p: V3 }).p;
        flight("bar", "flight", t, t + timeline.bars.binToPotFlight, { k: "w", p }, { k: "w", p: POT }, 0.6, 0.5);
      },
    });
  }
  ev.sort((a, b) => a.t - b.t || a.ord - b.ord);
  for (const e of ev) e.fn();

  for (const b of bin) if (b.rec.t1 > 40.17) b.rec.t1 = 40.17;
  for (let i = 0; i < 4; i++) {
    const cell = { slot: i, layer: 0 };
    still("bar", "bin", 40.17, END, { k: "w", p: binPos(cell.slot, cell.layer) });
  }
  for (let k = 0; ; k++) {
    const t = timeline.bars.binToPotAuto.from + k * timeline.bars.binToPotAuto.every;
    if (t >= END) break;
    flight("bar", "flight", t, t + timeline.bars.binToPotFlight, { k: "w", p: binPos(k % 4, 0) }, { k: "w", p: POT }, 0.6, 0.5);
  }

  const len2 = beltLength(BELT2);
  const nBelt = Math.max(1, Math.round(len2 / timeline.bars.belt2Stream.spacing));
  for (let i = 0; i < nBelt; i++) {
    still("bar", "belt", 40.17, END, { k: "loop", s0: (i * len2) / nBelt }, { along: true });
  }

  // Mugs.
  type Pop = { tL: number; dest: "floor" | "hero"; reserved: boolean; window: number };
  const pops: Pop[] = [];
  for (const t of timeline.mugs.manualPops) pops.push({ tL: t, dest: "floor", reserved: false, window: -1 });
  for (const t of timeline.mugs.chefFloorPops) pops.push({ tL: t, dest: "floor", reserved: false, window: -1 });

  type PileTake = { t: number; hand: number; release: number; window: number };
  const pileTakes: PileTake[] = [];
  const heroPops: { pop: Pop; hand: number; release: number; window: number }[] = [];

  timeline.mugs.pickups.forEach((pk, wi) => {
    const toss = timeline.mugs.tosses[wi];
    const landed = pops.filter((p) => p.dest === "floor" && !p.reserved && p.tL + timeline.mugs.popFlight <= pk.t0);
    let need = pk.n;
    const nPile = Math.min(need, landed.length);
    const pending: { tArrive: number; kind: "pile" | "pop"; pop?: Pop }[] = [];
    for (let i = 0; i < nPile; i++) {
      landed[i].reserved = true;
      pending.push({ tArrive: pk.t0 + i * 0.05 + 0.2, kind: "pile" });
    }
    need -= nPile;
    const future = pops
      .filter((p) => p.dest === "floor" && !p.reserved && p.tL + timeline.mugs.popFlight > pk.t0)
      .sort((a, b) => a.tL - b.tL);
    for (let i = 0; i < need; i++) {
      const p = future[i];
      if (!p) throw new Error(`mug shortfall at ${pk.t0}`);
      p.dest = "hero";
      p.reserved = true;
      p.window = wi;
      pending.push({ tArrive: p.tL + timeline.mugs.popFlight, kind: "pop", pop: p });
    }
    pending.sort((a, b) => a.tArrive - b.tArrive);
    pending.forEach((a, hand) => {
      const release = toss.t0 + Math.floor(hand / 2) * 0.12;
      if (a.kind === "pile") pileTakes.push({ t: pk.t0 + hand * 0.05, hand, release, window: wi });
      else if (a.pop) heroPops.push({ pop: a.pop, hand, release, window: wi });
    });
    // pile take times must stay in pickup order, not hand order.
    // Recompute pile take times as the first nPile pickup slots.
    const mine = pileTakes.filter((p) => p.window === wi);
    mine.forEach((p, i) => {
      p.t = pk.t0 + i * 0.05;
    });
  });

  // The hand index was assigned before we rewrote pile-take times. Re-pair hands
  // by arrival so the release order matches who arrives first.
  timeline.mugs.pickups.forEach((_pk, wi) => {
    const toss = timeline.mugs.tosses[wi];
    const group: { tArrive: number; apply: (hand: number, release: number) => void }[] = [];
    for (const p of pileTakes.filter((x) => x.window === wi)) {
      group.push({
        tArrive: p.t + 0.2,
        apply: (hand, release) => {
          p.hand = hand;
          p.release = release;
        },
      });
    }
    for (const h of heroPops.filter((x) => x.window === wi)) {
      group.push({
        tArrive: h.pop.tL + timeline.mugs.popFlight,
        apply: (hand, release) => {
          h.hand = hand;
          h.release = release;
        },
      });
    }
    group.sort((a, b) => a.tArrive - b.tArrive);
    group.forEach((g, hand) => g.apply(hand, toss.t0 + hand * 0.1));
  });

  type PM = { rec: Rec; slot: number; level: number };
  const pile: PM[] = [];
  let landN = 0;
  const slots = layout.mugPiles.slots;
  const addPile = (tLand: number) => {
    const slot = landN % 4;
    landN++;
    const level = pile.filter((p) => p.slot === slot).length;
    const [x, z] = slots[slot];
    const rec = still("mug", "pile", tLand, END, { k: "w", p: [x, level * 0.42 + 0.21, z] });
    const m: PM = { rec, slot, level };
    pile.push(m);
    return m;
  };
  const takeHigh = () => {
    if (!pile.length) throw new Error("pile underflow");
    let bi = 0;
    for (let i = 1; i < pile.length; i++) {
      if (pile[i].level > pile[bi].level || (pile[i].level === pile[bi].level && pile[i].slot < pile[bi].slot)) bi = i;
    }
    return pile.splice(bi, 1)[0];
  };

  const mugEv: { t: number; ord: number; fn: () => void }[] = [];
  for (const p of pops) {
    if (p.dest !== "floor") continue;
    const tLand = p.tL + timeline.mugs.popFlight;
    mugEv.push({
      t: tLand,
      ord: 0,
      fn: () => {
        const m = addPile(tLand);
        const to = (m.rec.anchor as { p: V3 }).p;
        flight("mug", "flight", p.tL, tLand, { k: "w", p: POT }, { k: "w", p: to }, timeline.mugs.popArcHeight, 0, {
          wobble: true,
          trail: true,
          flat: false,
        });
      },
    });
  }
  for (const take of pileTakes) {
    mugEv.push({
      t: take.t,
      ord: 1,
      fn: () => {
        const m = takeHigh();
        m.rec.t1 = take.t;
        const from = (m.rec.anchor as { p: V3 }).p;
        const hand: Anchor = { k: "hand", side: take.hand < 2 ? -1 : 1, lvl: take.hand % 2 };
        flight("mug", "flight", take.t, take.t + 0.2, { k: "w", p: from }, hand, 0.45, 0, { wobble: true, trail: true, flat: false });
        still("mug", "hand", take.t + 0.2, take.release, hand, { flat: false });
      },
    });
  }
  mugEv.sort((a, b) => a.t - b.t || a.ord - b.ord);
  for (const e of mugEv) e.fn();

  for (const h of heroPops) {
    const hand: Anchor = { k: "hand", side: h.hand < 2 ? -1 : 1, lvl: h.hand % 2 };
    const tLand = h.pop.tL + timeline.mugs.popFlight;
    flight("mug", "flight", h.pop.tL, tLand, { k: "w", p: POT }, hand, timeline.mugs.popArcHeight, 0, {
      wobble: true,
      trail: true,
      flat: false,
    });
    still("mug", "hand", tLand, h.release, hand, { flat: false });
  }

  const occ: { slot: number; t0: number; t1: number }[] = [];
  const busy = (slot: number, t: number) => occ.some((o) => o.slot === slot && t >= o.t0 && t < o.t1);
  const nextServe = (slot: number, t: number) => {
    for (const w of timeline.serveWaves) {
      if (w.serve >= t - 1e-4 && w.cols.includes(slot)) return w.serve;
    }
    return END;
  };
  const slotPos = (s: number): V3 => [layout.counterMugSlots.x[s], 0.96, layout.counterMugSlots.z];

  const tossOf = (window: number, hand: number, release: number) => {
    const toss = timeline.mugs.tosses[window];
    const wave = timeline.serveWaves[window];
    const slot = toss.slots[hand];
    const serve = wave.serve;
    const handA: Anchor = { k: "hand", side: hand < 2 ? -1 : 1, lvl: hand % 2 };
    const tLand = release + timeline.mugs.tossFlight;
    if (tLand < serve) {
      flight("mug", "flight", release, tLand, handA, { k: "w", p: slotPos(slot) }, timeline.mugs.tossArcHeight, 0, {
        wobble: true,
        trail: true,
        flat: false,
      });
      still("mug", "counter", tLand, serve, { k: "w", p: slotPos(slot) }, { flat: false });
      occ.push({ slot, t0: tLand, t1: serve });
      flight("mug", "flight", serve, serve + 0.15, { k: "w", p: slotPos(slot) }, { k: "w", p: crowd(slot) }, 0.4, 0, {
        wobble: true,
        flat: false,
      });
    } else {
      flight("mug", "flight", release, release + timeline.mugs.tossFlight, handA, { k: "w", p: crowd(slot) }, timeline.mugs.tossArcHeight, 0, {
        wobble: true,
        trail: true,
        flat: false,
      });
    }
  };
  // Releases: one per hand that was filled. pileTakes + heroPops cover every grabbed mug.
  for (const p of pileTakes) tossOf(p.window, p.hand, p.release);
  for (const h of heroPops) tossOf(h.window, h.hand, h.release);

  const riders: number[] = [];
  const hop = timeline.mugs.floorToBelt;
  for (let k = 0; k < hop.n; k++) {
    const t = hop.t0 + k * ((hop.t1 - hop.t0) / hop.n);
    mugEv.length = 0;
    // direct, pile still has the leftovers
    const m = takeHigh();
    m.rec.t1 = t;
    const from = (m.rec.anchor as { p: V3 }).p;
    const start = sampleBelt(BELT1, 0);
    const to: V3 = [start.x, start.y + 0.21, start.z];
    flight("mug", "flight", t, t + 0.2, { k: "w", p: from }, { k: "w", p: to }, 0.5, 0, { wobble: true, trail: true, flat: false });
    riders.push(t + 0.2);
  }
  for (const t of timeline.mugs.beltPops) riders.push(t + timeline.mugs.popFlight);
  for (let k = 0; ; k++) {
    const t = timeline.mugs.beltPopsAuto.from + k * timeline.mugs.beltPopsAuto.every;
    if (t >= END) break;
    const start = sampleBelt(BELT1, 0);
    flight("mug", "flight", t, t + timeline.mugs.popFlight, { k: "w", p: POT }, { k: "w", p: [start.x, start.y + 0.21, start.z] }, timeline.mugs.popArcHeight, 0, {
      wobble: true,
      trail: true,
      flat: false,
    });
    riders.push(t + timeline.mugs.popFlight);
  }

  const len1 = beltLength(BELT1);
  const beltEnd = sampleBelt(BELT1, len1);
  for (const tStart of riders) {
    const tReach = tStart + len1 / BELT_SPEED;
    const rideEnd = Math.min(tReach, END);
    still("mug", "belt", tStart, rideEnd, { k: "ride", belt: 1, s0: 0, t0: tStart, lift: 0.21 }, { flat: false });
    if (tReach >= END) continue;
    const destSlots = [0, 1, 2, 3, 4];
    // temporary: slide toward a slot chosen at tReach (when it arrives at the counter end)
    let slot = destSlots.find((s) => !busy(s, tReach)) ?? -1;
    if (slot < 0) continue;
    const dst = slotPos(slot);
    const dist = Math.hypot(dst[0] - beltEnd.x, dst[2] - beltEnd.z);
    const dur = Math.max(0.08, dist / 3);
    const tSlot = tReach + dur;
    // only claim if still free at landing; recheck
    if (busy(slot, tSlot) || busy(slot, tReach)) {
      slot = destSlots.find((s) => !busy(s, tReach) && !busy(s, tReach + dur)) ?? -1;
    }
    if (slot < 0) continue;
    const serve = nextServe(slot, tSlot);
    occ.push({ slot, t0: tSlot, t1: serve });
    still(
      "mug",
      "slide",
      tReach,
      tSlot,
      { k: "slide", x: beltEnd.x, y: beltEnd.y + 0.21, z: beltEnd.z, slot, t0: tReach, dur },
      { flat: false },
    );
    if (tSlot < serve) still("mug", "counter", tSlot, serve, { k: "w", p: slotPos(slot) }, { flat: false });
    if (serve < END) {
      flight("mug", "flight", serve, serve + 0.15, { k: "w", p: slotPos(slot) }, { k: "w", p: crowd(slot) }, 0.35, 0, {
        wobble: true,
        flat: false,
      });
    }
  }

  // Cash waves, vacuums, spends.
  const cashObj = obj("cash_pad");
  const cells = cashObj.cells ?? [
    [6.6, 0.6],
    [7.12, 0.6],
    [6.6, 1.36],
    [7.12, 1.36],
  ];
  const pileW = (col: number, layer: number): V3 => {
    const c = cells[col];
    return [c[0], 0.06 + (layer + 0.5) * timeline.cash.layerStep, c[1]];
  };
  const padCenter = (id: string): V3 => {
    const p = layout.upgradePads.find((x) => x.id === id)!;
    return [p.pos[0], 0.2, p.pos[1]];
  };
  const gens: { waves: number[]; vac: number | null; spend: number | null }[] = [
    { waves: [0, 1], vac: 0, spend: 0 },
    { waves: [2, 3], vac: 1, spend: 1 },
    { waves: [4], vac: 2, spend: 2 },
    { waves: [5, 6, 7, 8, 9], vac: 3, spend: 3 },
    { waves: [10, 11, 12, 13], vac: null, spend: null },
  ];

  for (const gen of gens) {
    const bills: { col: number; layer: number; tLand: number; src: number }[] = [];
    let base = 0;
    for (const wi of gen.waves) {
      const w = timeline.serveWaves[wi];
      const n = 4 * w.layers;
      const flightT = timeline.cash.flight;
      const tLast = w.land - flightT;
      const tFirst = w.cashLaunch[0];
      for (let i = 0; i < n; i++) {
        const u = n === 1 ? 0 : i / (n - 1);
        // Wave 1 leaves several customers at once so a dozen bills share the air.
        const tL = wi === 0 ? tFirst + (i % 5) * 0.03 : tFirst + (tLast - tFirst) * u;
        bills.push({
          col: i % 4,
          layer: base + Math.floor(i / 4),
          tLand: tL + flightT,
          src: w.cols[i % w.cols.length],
        });
        flight("bill", "flight", tL, tL + flightT, { k: "w", p: crowd(w.cols[i % w.cols.length]) }, { k: "w", p: pileW(i % 4, base + Math.floor(i / 4)) }, timeline.cash.arcHeight, 2, {
          trail: true,
        });
      }
      base += w.layers;
    }
    if (gen.vac == null) {
      for (const b of bills) {
        still("bill", "pile", b.tLand, END, { k: "pile", col: b.col, layer: b.layer }, { pileCol: b.col, pileLayer: b.layer });
      }
      continue;
    }
    const vac = timeline.cash.vacuums[gen.vac];
    const spend = timeline.cash.spends[gen.spend!];
    const ordered = bills.slice().sort((a, b) => a.layer - b.layer || a.col - b.col);
    const n = ordered.length;
    spendCount[spend.pad] = n;
    for (let i = 0; i < n; i++) {
      const b = ordered[i];
      const tLeave = vac.t0 + (i * (vac.t1 - vac.t0)) / n;
      const tArrive = tLeave + 0.25;
      const order = n - 1 - i;
      const tSpend = spend.t0 + (order * (spend.t1 - spend.t0)) / n;
      still("bill", "pile", b.tLand, tLeave, { k: "pile", col: b.col, layer: b.layer }, { pileCol: b.col, pileLayer: b.layer });
      flight("bill", "flight", tLeave, tArrive, { k: "w", p: pileW(b.col, 0) }, { k: "carry", i, pitch: timeline.cash.carryStep }, 0.5, 2);
      still("bill", "carry", tArrive, tSpend, { k: "carry", i, pitch: timeline.cash.carryStep });
      flight("bill", "flight", tSpend, tSpend + 0.3, { k: "carry", i, pitch: timeline.cash.carryStep }, { k: "w", p: padCenter(spend.pad) }, 0.8, 2, {
        trail: true,
      });
    }
  }

  return { items, spendCount };
}

let cached: Ledger | null = null;
export function ledger(): Ledger {
  if (!cached) cached = buildLedger();
  return cached;
}

export function countTag(tag: string, kind: Kind, t: number, col = -1) {
  const L = ledger();
  let n = 0;
  for (const r of L.items) {
    if (r.tag !== tag || r.kind !== kind) continue;
    if (t < r.t0 || t >= r.t1) continue;
    if (col >= 0 && r.pileCol !== col) continue;
    n++;
  }
  return n;
}

export function padNumber(padId: string, cost: number, t: number) {
  const spend = timeline.cash.spends.find((s) => s.pad === padId);
  const total = ledger().spendCount[padId] ?? 0;
  if (!spend || t < spend.t0 || total <= 0) return cost;
  if (t >= spend.t1) return 0;
  const u = (t - spend.t0) / (spend.t1 - spend.t0);
  const launched = Math.min(total, Math.floor(u * total + 1e-6));
  const remaining = total - launched;
  if (remaining <= 0) return 0;
  return Math.ceil((cost * remaining) / total);
}

export { sampleBelt };
