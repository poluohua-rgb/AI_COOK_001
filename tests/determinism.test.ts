import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";

function files(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...files(p));
    else if (p.endsWith(".ts")) out.push(p);
  }
  return out;
}

describe("determinism", () => {
  it("does not call Math.random in src", () => {
    const hits: string[] = [];
    for (const file of files("src")) {
      const text = readFileSync(file, "utf8");
      if (text.includes("Math.random")) hits.push(file);
    }
    expect(hits).toEqual([]);
  });
});
