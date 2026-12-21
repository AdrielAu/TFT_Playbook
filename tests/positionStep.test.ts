import { describe, expect, it } from "vitest";
import { parseSnapshot } from "../src/core/schema";
import { boardSteps } from "../src/editor/steps";
import { snapshotFixture } from "./fixtures";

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
});
