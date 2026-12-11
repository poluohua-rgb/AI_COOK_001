import { describe, expect, it } from "vitest";
import { buildLedger, countTag, padNumber } from "../src/sim/ledger";

describe("timeline ledger", () => {
  it("builds without negative piles", () => {
    const L = buildLedger();
    expect(L.items.length).toBeGreaterThan(50);
    expect(L.spendCount.pad1).toBe(32);
    expect(L.spendCount.pad2).toBe(36);
    expect(L.spendCount.pad3).toBe(28);
    expect(L.spendCount.pad4).toBe(80);
  });

  it("floor mugs follow the cook / pickup rhythm", () => {
    expect(countTag("pile", "mug", 9.3)).toBe(8);
    expect(countTag("pile", "mug", 10)).toBe(4);
    expect(countTag("pile", "mug", 13)).toBe(0);
    expect(countTag("pile", "mug", 23.2)).toBe(2);
    expect(countTag("pile", "mug", 25.7)).toBe(8);
    expect(countTag("pile", "mug", 26.1)).toBe(4);
    expect(countTag("pile", "mug", 31.2)).toBe(4);
    expect(countTag("pile", "mug", 31.5)).toBe(0);
  });

  it("cash pile layers match §9.6", () => {
    const layers: [number, number][] = [
      [11.7, 4],
      [14.5, 8],
      [15.4, 0],
      [25.7, 5],
      [28.3, 9],
      [34.1, 7],
      [36.4, 0],
      [39.9, 10],
      [45.04, 20],
      [45.5, 0],
      [49.4, 21],
    ];
    for (const [t, n] of layers) {
      expect(countTag("pile", "bill", t, 0), `t=${t}`).toBe(n);
    }
  });

  it("pad numbers hit the cost and then zero", () => {
    expect(padNumber("pad1", 20, 16)).toBe(20);
    expect(padNumber("pad1", 20, 17.4)).toBe(0);
    expect(padNumber("pad4", 100, 46)).toBe(100);
    expect(padNumber("pad4", 100, 47.4)).toBe(0);
  });

  it("is deterministic", () => {
    const a = buildLedger();
    const b = buildLedger();
    expect(a.items.length).toBe(b.items.length);
    expect(a.items.map((r) => r.t0 + r.t1 * 10 + r.tag.length)).toEqual(
      b.items.map((r) => r.t0 + r.t1 * 10 + r.tag.length),
    );
  });
});
