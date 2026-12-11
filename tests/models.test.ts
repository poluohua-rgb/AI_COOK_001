import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { assertModelSize } from "../src/assets/modelBuilder";

const names = ["hero", "chef", "customer", "car", "lantern", "mug", "gate", "cauldron"];

describe("starter models", () => {
  for (const name of names) {
    it(`${name} matches declared size`, () => {
      const def = JSON.parse(readFileSync(`public/assets/models/${name}.json`, "utf8"));
      const m = assertModelSize(def);
      expect(m.height).toBeGreaterThan(0);
      expect(m.width).toBeGreaterThan(0);
    });
  }
});
