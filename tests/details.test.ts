import { describe, expect, it } from "vitest";
import { activeTraits, buildDetails } from "../src/core/details";
import { parsePlaybook, parseSnapshot } from "../src/core/schema";
import { playbookFixture, snapshotFixture } from "./fixtures";

const snapshot = parseSnapshot({
  ...snapshotFixture,
  units: {
    A: { name: "A", cost: 1, icon: "A.png", traits: ["T_Rock", "T_Tank"] },
    B: { name: "B", cost: 2, icon: "B.png", traits: ["T_Rock"] },
    C: { name: "C", cost: 3, icon: "C.png", traits: ["T_Gun"] },
  },
  traits: {
    T_Rock: { name: "Rock", icon: "r.png", kind: "origin" },
    T_Tank: { name: "Tank", icon: "t.png", kind: "class" },
    T_Gun: { name: "Gun", icon: "g.png", kind: "class" },
  },
});
const playbook = parsePlaybook(playbookFixture);
const traits = (units: string[]) =>
  activeTraits(units, playbook, snapshot).map((t) => [t.trait.name, t.count]);

describe("activeTraits", () => {
  it("counts each trait once per unit, including units with several traits", () => {
    expect(traits(["A", "B", "C"])).toEqual([["Rock", 2], ["Gun", 1], ["Tank", 1]]);
  });

  it("counts a unit listed twice once", () => {
    expect(traits(["A", "A"])).toEqual([["Rock", 1], ["Tank", 1]]);
  });

  it("ignores units that left the game", () => {
    expect(traits(["B", "Gone"])).toEqual([["Rock", 1]]);
  });

  it("is empty for no units", () => {
    expect(traits([])).toEqual([]);
  });
});

describe("buildDetails", () => {
  const pb = parsePlaybook({
    ...playbookFixture,
    boards: [
      {
        id: "comp-x", kind: "comp", name: "Comp X", tier: "S", units: ["A", "B", "C"],
        carries: [{ unit: "A", items: ["DA_InfinityEdge"] }, { unit: "C", items: [] }],
        tanks: [{ unit: "B", items: ["DA_InfinityEdge"] }],
        notes: "hold gold",
        positioning: [{ unit: "A", row: 0, col: 3 }],
      },
      { id: "open-y", kind: "opener", name: "Open Y", tier: "A", units: ["A"], carries: [], tanks: [] },
    ],
    startingConditions: [{ id: "sc-ie", kind: "item", ref: "DA_InfinityEdge" }],
    links: [
      { from: "open-y", to: "comp-x", note: "scale" },
      { from: "sc-ie", to: "open-y" },
    ],
  });

  it("lists several carries and tanks, each with its own items", () => {
    const d = buildDetails(pb, snapshot, "comp-x")!;
    expect(d.carries.map((h) => [h.unit.name, h.items.length])).toEqual([["A", 1], ["C", 0]]);
    expect(d.tanks.map((h) => [h.unit.name, h.items.length])).toEqual([["B", 1]]);
  });

  it("gives notes, stored positions and links in with their notes", () => {
    const d = buildDetails(pb, snapshot, "comp-x")!;
    expect(d.notes).toBe("hold gold");
    expect(d.positioning).toMatchObject([{ row: 0, col: 3, unit: { name: "A" } }]);
    expect(d.linksIn).toEqual([{ id: "open-y", name: "Open Y", note: "scale" }]);
  });

  it("names a starting condition on a link in, and links out of an opener", () => {
    const d = buildDetails(pb, snapshot, "open-y")!;
    expect(d.linksIn).toEqual([{ id: "sc-ie", name: "Infinity Edge", condition: true }]);
    expect(d.linksOut.map((l) => l.name)).toEqual(["Comp X"]);
    expect(d.positioning).toBeUndefined();
  });

  it("is undefined for a starting condition", () => {
    expect(buildDetails(pb, snapshot, "sc-ie")).toBeUndefined();
  });
});
