import { describe, expect, it } from "vitest";
import { parseSnapshot } from "../src/core/schema";
import { boardSteps } from "../src/editor/steps";
import { snapshotFixture } from "./fixtures";


describe("name step", () => {
  const blocked = boardSteps("opener").find((s) => s.id === "name")!.blocked!;
  const board = { id: "o", kind: "opener" as const, name: "Jazz Kayle", units: [], carries: [], tanks: [] };
  it("blocks Next until a tier is picked on an opener or comp, but never on a transition", () => {
    expect(blocked(board)).toMatch(/tier/i);
    expect(blocked({ ...board, tier: "B" })).toBeNull();
    expect(blocked({ ...board, kind: "transition" })).toBeNull();
  });
});

describe("positioning step", () => {
  const snap = parseSnapshot(snapshotFixture);
  it("is offered for comps only", () => {
    expect(boardSteps("comp").map((s) => s.id)).toContain("position");
    expect(boardSteps("opener").map((s) => s.id)).not.toContain("position");
    expect(boardSteps("transition").map((s) => s.id)).not.toContain("position");
  });
  it("auto-positions on entry and keeps hand edits when nothing changed", () => {
    const enter = boardSteps("comp").find((s) => s.id === "position")!.enter!;
    const b = { id: "c", kind: "comp" as const, name: "x", tier: "A" as const, units: ["a", "b"], carries: [], tanks: [{ unit: "a", items: [] }] };
    const placed = enter(b, snap);
    expect(placed.positioning).toHaveLength(2);
    const edited = { ...placed, positioning: [{ unit: "a", row: 2, col: 2 }, { unit: "b", row: 3, col: 3 }] };
    expect(enter(edited, snap)).toBe(edited);
  });
  it("places only the new unit when the unit count changes", () => {
    const enter = boardSteps("comp").find((s) => s.id === "position")!.enter!;
    const b = {
      id: "c", kind: "comp" as const, name: "x", tier: "A" as const, units: ["a", "b", "c"], carries: [], tanks: [],
      positioning: [{ unit: "a", row: 2, col: 2 }, { unit: "b", row: 3, col: 3 }],
    };
    const after = enter(b, snap).positioning!;
    expect(after.find((p) => p.unit === "a")).toEqual({ unit: "a", row: 2, col: 2 });
    expect(after.find((p) => p.unit === "b")).toEqual({ unit: "b", row: 3, col: 3 });
    expect(after).toHaveLength(3);
  });
});
