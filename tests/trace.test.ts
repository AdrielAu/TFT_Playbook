import { describe, expect, it } from "vitest";
import { parsePlaybook } from "../src/core/schema";
import { neighbours, trace } from "../src/core/trace";
import { playbookFixture } from "./fixtures";

// sc -> o1 -> t1 -> c1, o1 -> c2 (skips the transition), o2 -> c1, and a lone card x.
function chain() {
  const p = structuredClone(playbookFixture) as any;
  const board = (id: string, kind: string) => ({
    id, kind, name: id, tier: kind === "transition" ? undefined : "A", units: [], carries: [], tanks: [],
  });
  p.boards = [
    board("o1", "opener"), board("o2", "opener"), board("t1", "transition"),
    board("c1", "comp"), board("c2", "comp"), board("x", "comp"),
  ];
  p.startingConditions = [{ id: "sc", kind: "item", ref: "DA_InfinityEdge" }];
  p.links = [
    { from: "sc", to: "o1" },
    { from: "o1", to: "t1" },
    { from: "t1", to: "c1" },
    { from: "o1", to: "c2" },
    { from: "o2", to: "c1" },
  ];
  return parsePlaybook(p);
}

describe("trace", () => {
  it("walks downstream through a transition", () => {
    const t = trace(chain(), "o1");
    expect([...t.cards].sort()).toEqual(["c1", "c2", "o1", "sc", "t1"]);
  });

  it("reaches a comp straight from an opener with no transition", () => {
    expect(trace(chain(), "c2").cards).toEqual(new Set(["c2", "o1", "sc"]));
  });

  it("walks upstream through a transition to every opener", () => {
    expect(trace(chain(), "c1").cards).toEqual(new Set(["c1", "t1", "o1", "o2", "sc"]));
  });

  it("does not include siblings: upstream is not followed back down", () => {
    expect(trace(chain(), "t1").cards).toEqual(new Set(["t1", "o1", "sc", "c1"]));
  });

  it("returns the indices of the links on the path", () => {
    expect([...trace(chain(), "t1").links].sort()).toEqual([0, 1, 2]);
  });

  it("returns just the card when nothing links to it", () => {
    const t = trace(chain(), "x");
    expect(t.cards).toEqual(new Set(["x"]));
    expect(t.links.size).toBe(0);
  });
});

describe("neighbours", () => {
  it("is the card, its direct links and their other ends only", () => {
    const n = neighbours(chain(), "t1");
    expect([...n.cards].sort()).toEqual(["c1", "o1", "t1"]);
    expect([...n.links]).toEqual([1, 2]);
  });
});
