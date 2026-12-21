import { describe, expect, it } from "vitest";
import type { Board } from "../src/core/schema";
import { autoPosition, moveUnit } from "../src/core/position";

const comp = (units: string[], tanks: string[]): Board => ({
  id: "c",
  kind: "comp",
  name: "x",
  tier: "A",
  units,
  carries: [],
  tanks: tanks.map((unit) => ({ unit, items: [] })),
});
const names = (n: number, p: string) => Array.from({ length: n }, (_, i) => `${p}${i}`);

describe("autoPosition", () => {
  it("keeps hexes already placed and places only the new units", () => {
    const placed = [{ unit: "a", row: 2, col: 5 }, { unit: "b", row: 3, col: 0 }, { unit: "gone", row: 1, col: 1 }];
    const pos = autoPosition({ ...comp(["a", "b", "n"], ["n"]), positioning: placed });
    expect(pos.find((p) => p.unit === "a")).toEqual(placed[0]);
    expect(pos.find((p) => p.unit === "b")).toEqual(placed[1]);
    expect(pos.some((p) => p.unit === "gone")).toBe(false); // a removed unit's hex is dropped
    const n = pos.find((p) => p.unit === "n")!;
    expect([n.row, n.col]).toEqual([0, 3]); // a new tank takes the first free front hex
    expect(new Set(pos.map((p) => `${p.row},${p.col}`)).size).toBe(3);
  });
  it("puts tanks in front and everyone else behind", () => {
    const pos = autoPosition(comp(["t", "a", "b"], ["t"]));
    expect(pos.find((p) => p.unit === "t")!.row).toBe(0);
    for (const u of ["a", "b"]) expect(pos.find((p) => p.unit === u)!.row).toBeGreaterThan(0);
  });
  it("places every unit once on its own hex, with several tanks", () => {
    const tanks = names(9, "t"); // more than one row of tanks
    const others = names(8, "o");
    const pos = autoPosition(comp([...tanks, ...others], tanks));
    expect(pos).toHaveLength(17);
    expect(new Set(pos.map((p) => `${p.row},${p.col}`)).size).toBe(17);
    expect(new Set(pos.map((p) => p.unit)).size).toBe(17);
    for (const p of pos) expect(p.row >= 0 && p.row <= 3 && p.col >= 0 && p.col <= 6).toBe(true);
    const frontmostOther = Math.min(...pos.filter((p) => p.unit.startsWith("o")).map((p) => p.row));
    const backmostTank = Math.max(...pos.filter((p) => p.unit.startsWith("t")).map((p) => p.row));
    expect(frontmostOther).toBeGreaterThan(backmostTank);
  });
  it("handles no tanks", () => {
    expect(autoPosition(comp(["a", "b"], []))).toHaveLength(2);
  });
});

describe("moveUnit", () => {
  const pos = [
    { unit: "a", row: 0, col: 0 },
    { unit: "b", row: 1, col: 1 },
  ];
  it("moves to an empty hex", () => {
    expect(moveUnit(pos, "a", 2, 3)).toEqual([{ unit: "a", row: 2, col: 3 }, pos[1]]);
  });
  it("swaps with the unit on the target hex", () => {
    expect(moveUnit(pos, "a", 1, 1)).toEqual([{ unit: "a", row: 1, col: 1 }, { unit: "b", row: 0, col: 0 }]);
  });
  it("ignores a hex off the board", () => {
    expect(moveUnit(pos, "a", 4, 0)).toBe(pos);
  });
});
