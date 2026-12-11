import { describe, expect, it } from "vitest";
import { projectToFrame } from "../src/render/camera";

const T0: [number, number, number, number, number][] = [
  [0, 0, 0, 40, 287],
  [8.3, 0, 0, 339, 84],
  [0, 0, 7, 307, 494],
  [1.0, 0.75, -0.1, 73, 229],
  [5.9, 0.75, 0.9, 291, 132],
  [4.62, 0, 3.73, 350, 263],
  [3.78, 0, 2.47, 273, 252],
  [4.88, 0, 2.4, 310, 222],
  [4.75, 0, 4.7, 393, 285],
  [6.85, 0, 0.97, 325, 139],
  [2.41, 0, 2.53, 224, 290],
];

const T48: [number, number, number, number, number][] = [
  [0, 0, 0, -166, 383],
  [8.3, 0, 0, 166, 162],
  [0, 0, 7, 94, 611],
  [1.0, 0.75, -0.1, -131, 323],
  [5.9, 0.75, 0.9, 107, 217],
  [4.62, 0, 3.73, 161, 357],
  [3.78, 0, 2.47, 81, 345],
  [4.88, 0, 2.4, 122, 312],
  [4.75, 0, 4.7, 203, 381],
  [6.85, 0, 0.97, 147, 222],
  [2.41, 0, 2.53, 27, 386],
  [7.8, 0.75, 2.9, 252, 219],
  [8.65, 0.75, 5.7, 391, 271],
  [8.3, 0, 7, 429, 345],
  [9.55, 0, 3.2, 325, 210],
];

function check(t: number, rows: [number, number, number, number, number][]) {
  for (const [x, y, z, px, py] of rows) {
    const p = projectToFrame(t, x, y, z);
    expect(Math.abs(p.x - px), `(${x},${y},${z}) x @ ${t}`).toBeLessThanOrEqual(3);
    expect(Math.abs(p.y - py), `(${x},${y},${z}) y @ ${t}`).toBeLessThanOrEqual(3);
  }
}

describe("projection", () => {
  it("matches the landmark table at t=0", () => check(0, T0));
  it("matches the landmark table at t=48.4", () => check(48.4, T48));
});
