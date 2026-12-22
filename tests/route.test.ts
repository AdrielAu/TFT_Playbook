import { describe, expect, it } from "vitest";
import type { Card, Columns } from "../src/core/columns";
import { keepOrder } from "../src/core/route";

const card = (id: string): Card => ({ id, name: id, units: [] });
const columns: Columns = {
  startingConditions: { title: "Starting conditions", cards: ["sc2", "sc1"].map(card) },
  openers: { title: "Openers", cards: ["o3", "o1", "o2"].map(card) },
  transitions: { title: "Transitions", cards: ["t1"].map(card) },
  comps: { title: "Late-game comps", cards: ["c3", "c1", "c2"].map(card) },
};
const ids = (c: Columns) => Object.values(c).map((col) => col.cards.map((x) => x.id));

describe("keepOrder", () => {
  // On screen the columns had a different order.
  const shown: Columns = {
    ...columns,
    openers: { ...columns.openers, cards: ["o1", "o3", "o2"].map(card) },
    comps: { ...columns.comps, cards: ["c1", "c2", "c3"].map(card) },
  };

  it("keeps the order that was on screen even when the usual order differs", () => {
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
