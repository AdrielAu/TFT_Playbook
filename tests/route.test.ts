import { describe, expect, it } from "vitest";
import type { Card, Columns } from "../src/core/columns";
import { displayOrder, keepOrder } from "../src/core/route";
import { parsePlaybook } from "../src/core/schema";
import { playbookFixture } from "./fixtures";

// sc1(item A) -> o1 -> t1 -> c1 ; o1 -> c2 ; sc2(emblem E) -> o2 -> c1 ; o3 and c3 are loose.
// o1 has U1, o2 has U2, c2 has U1. Normal order is the order written here.
function chain() {
  const p = structuredClone(playbookFixture) as any;
  const board = (id: string, kind: string, units: string[] = []) => ({
    id, kind, name: id, tier: kind === "transition" ? undefined : "A", units, carries: [], tanks: [],
  });
  p.boards = [
    board("o3", "opener"), board("o1", "opener", ["U1"]), board("o2", "opener", ["U2"]),
    board("t1", "transition"),
    board("c3", "comp"), board("c1", "comp"), board("c2", "comp", ["U1"]),
  ];
  p.startingConditions = [
    { id: "sc2", kind: "emblem", ref: "E" },
    { id: "sc1", kind: "item", ref: "A" },
  ];
  p.links = [
    { from: "sc1", to: "o1" }, { from: "o1", to: "t1" }, { from: "t1", to: "c1" },
    { from: "o1", to: "c2" }, { from: "sc2", to: "o2" }, { from: "o2", to: "c1" },
  ];
  return parsePlaybook(p);
}

const card = (id: string): Card => ({ id, name: id, units: [] });
const columns: Columns = {
  startingConditions: { title: "Starting conditions", cards: ["sc2", "sc1"].map(card) },
  openers: { title: "Openers", cards: ["o3", "o1", "o2"].map(card) },
  transitions: { title: "Transitions", cards: ["t1"].map(card) },
  comps: { title: "Late-game comps", cards: ["c3", "c1", "c2"].map(card) },
};
const ids = (c: Columns) => Object.values(c).map((col) => col.cards.map((x) => x.id));
const normal = ids(columns);

describe("displayOrder", () => {
  it("nothing picked keeps the normal order", () => {
    expect(ids(displayOrder(columns, chain(), []))).toEqual(normal);
  });

  it("one pick puts the cards it reaches first", () => {
    // A reaches sc1, o1, t1, c1, c2
    expect(ids(displayOrder(columns, chain(), ["A"]))).toEqual([
      ["sc1", "sc2"],
      ["o1", "o3", "o2"],
      ["t1"],
      ["c1", "c2", "c3"],
    ]);
  });

  it("several picks put cards reached by more picks first, then the other matches, then the rest", () => {
    // A reaches sc1 o1 t1 c1 c2; E reaches sc2 o2 c1; so c1 has 2, c2 has 1, c3 has 0
    expect(ids(displayOrder(columns, chain(), ["A", "E"]))).toEqual([
      ["sc2", "sc1"],
      ["o1", "o2", "o3"],
      ["t1"],
      ["c1", "c2", "c3"],
    ]);
    // U2 reaches o2 and c1; A reaches o1, c1 and c2: c1 has 2, c2 1; o1 and o2 tie at 1 and keep file order
    expect(ids(displayOrder(columns, chain(), ["U2", "A"]))[3]).toEqual(["c1", "c2", "c3"]);
    expect(ids(displayOrder(columns, chain(), ["U2", "A"]))[1]).toEqual(["o1", "o2", "o3"]);
  });

  it("cleared picks restore the normal order, with every card still present", () => {
    const picked = displayOrder(columns, chain(), ["A", "E"]);
    expect(ids(picked).flat().sort()).toEqual(normal.flat().sort());
    expect(ids(displayOrder(columns, chain(), []))).toEqual(normal);
  });

  it("does not change its input", () => {
    displayOrder(columns, chain(), ["A"]);
    expect(ids(columns)).toEqual(normal);
  });
});

describe("keepOrder", () => {
  const shown = displayOrder(columns, chain(), ["A"]);

  it("keeps the order that was on screen even when the picks have changed", () => {
    expect(ids(keepOrder(columns, shown))).toEqual(ids(shown));
  });

  it("puts a card that was not on screen just after the card before it in the usual order", () => {
    const withNew: Columns = {
      ...columns,
      openers: { ...columns.openers, cards: ["o3", "o1", "new", "o2"].map(card) },
    };
    // on screen: o1 o3 o2. "new" follows o1 in the usual order, so it lands right after o1.
    expect(ids(keepOrder(withNew, shown))[1]).toEqual(["o1", "new", "o3", "o2"]);
  });

  it("drops cards that are gone", () => {
    const fewer: Columns = { ...columns, comps: { ...columns.comps, cards: ["c3", "c2"].map(card) } };
    expect(ids(keepOrder(fewer, shown))[3]).toEqual(["c2", "c3"]);
  });
});
