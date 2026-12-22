import { describe, expect, it } from "vitest";
import { buildColumns } from "../src/core/columns";
import { parsePlaybook, parseSnapshot } from "../src/core/schema";
import { curve } from "../src/site/links";
import { readout } from "../src/site/readout";
import { playbookFixture, snapshotFixture } from "./fixtures";

const board = (id: string, kind: string) => ({ id, kind, name: id, ...(kind === "transition" ? {} : { tier: "A" }), units: [], carries: [], tanks: [] });
const pb = parsePlaybook({
  ...structuredClone(playbookFixture),
  boards: [board("o1", "opener"), board("o2", "opener"), board("t1", "transition"), board("c1", "comp"), board("x", "comp")],
  startingConditions: [],
  links: [{ from: "o1", to: "t1" }, { from: "o2", to: "t1" }, { from: "t1", to: "c1" }],
  skippedSuggestions: [],
});
const columns = buildColumns(pb, parseSnapshot(snapshotFixture));

describe("readout", () => {
  it("counts the other cards on the route, column by column", () => {
    expect(readout(columns, pb, "t1")).toEqual({ name: "t1", reach: "2 openers, 1 comp" });
  });
  it("says so when a card has no links, and has nothing for an unknown card", () => {
    expect(readout(columns, pb, "x")?.reach).toBe("no links yet");
    expect(readout(columns, pb, "gone")).toBeNull();
  });
});

describe("curve", () => {
  it("starts and ends on the cards and hangs below them", () => {
    const { d, note } = curve({ x: 0, y: 100 }, { x: 90, y: 100 }, 90);
    expect(d.startsWith("M0,100 ")).toBe(true);
    expect(d.endsWith(" 90,100")).toBe(true);
    expect(note.y).toBeGreaterThan(100);
    expect(Math.abs(note.x - 45)).toBeLessThan(2);
  });
});
