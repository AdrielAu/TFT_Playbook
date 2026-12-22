import { describe, expect, it } from "vitest";
import { buildColumns, compactUnits } from "../src/core/columns";
import { parsePlaybook, parseSnapshot, type Playbook } from "../src/core/schema";
import { playbookFixture, snapshotFixture } from "./fixtures";

const snapshot = parseSnapshot(snapshotFixture);

function withBoards(boards: Array<{ id: string; kind?: string; tier?: string }>): Playbook {
  const p = structuredClone(playbookFixture) as any;
  p.links = [];
  p.boards = boards.map((b) => ({
    id: b.id,
    kind: b.kind ?? "comp",
    name: b.id.toUpperCase(),
    tier: b.tier,
    units: [],
    carries: [],
    tanks: [],
  }));
  return parsePlaybook(p);
}
const ids = (cards: { id: string }[]) => cards.map((c) => c.id);

describe("buildColumns", () => {
  it("sorts a column S, A, B, C", () => {
    const cols = buildColumns(
      withBoards([
        { id: "c1", tier: "C" },
        { id: "s1", tier: "S" },
        { id: "b1", tier: "B" },
        { id: "a1", tier: "A" },
      ]),
      snapshot,
    );
    expect(ids(cols.comps.cards)).toEqual(["s1", "a1", "b1", "c1"]);
  });

  it("keeps file order within a tier", () => {
    const cols = buildColumns(
      withBoards([
        { id: "a-zed", tier: "A" },
        { id: "a-abe", tier: "A" },
        { id: "s1", tier: "S" },
        { id: "a-mid", tier: "A" },
      ]),
      snapshot,
    );
    expect(ids(cols.comps.cards)).toEqual(["s1", "a-zed", "a-abe", "a-mid"]);
  });

  it("keeps file order in a column with no tiers", () => {
    const cols = buildColumns(
      withBoards([
        { id: "t2", kind: "transition" },
        { id: "t1", kind: "transition" },
      ]),
      snapshot,
    );
    expect(ids(cols.transitions.cards)).toEqual(["t2", "t1"]);
  });

  it("puts each board kind in its own column with a count", () => {
    const cols = buildColumns(
      withBoards([
        { id: "o1", kind: "opener", tier: "B" },
        { id: "o2", kind: "opener", tier: "A" },
        { id: "t1", kind: "transition" },
        { id: "c1", tier: "S" },
      ]),
      snapshot,
    );
    expect(cols.openers.cards).toHaveLength(2);
    expect(cols.transitions.cards).toHaveLength(1);
    expect(cols.comps.cards).toHaveLength(1);
    expect(cols.startingConditions.cards).toHaveLength(1);
    expect(cols.openers.title).toBe("Openers");
  });

  it("names a starting condition from the snapshot", () => {
    const cols = buildColumns(parsePlaybook(playbookFixture), snapshot);
    expect(cols.startingConditions.cards[0]?.name).toBe("Infinity Edge");
  });

  it("sorts starting conditions by category, then by name", () => {
    const p = structuredClone(playbookFixture) as any;
    p.links = [];
    p.startingConditions = [
      { id: "art", kind: "artifact", ref: "R1" },
      { id: "hero", kind: "heroAugment", ref: "H1" },
      { id: "item-z", kind: "item", ref: "Z" },
      { id: "aug", kind: "augment", ref: "G1" },
      { id: "emb", kind: "emblem", ref: "E1" },
      { id: "item-a", kind: "item", ref: "A" },
    ];
    const { cards } = buildColumns(parsePlaybook(p), snapshot).startingConditions;
    expect(ids(cards)).toEqual(["item-a", "item-z", "emb", "aug", "hero", "art"]);
    expect(cards.map((c) => c.category)).toEqual(["item", "item", "emblem", "augment", "heroAugment", "artifact"]);
  });

  it("falls back to the last known name when the id left the game", () => {
    const p = structuredClone(playbookFixture) as any;
    p.startingConditions = [{ id: "sc-gone", kind: "item", ref: "DA_Gone" }];
    p.lastKnown.DA_Gone = { name: "Old Item", icon: "old.png" };
    p.links = [];
    const cols = buildColumns(parsePlaybook(p), snapshot);
    expect(cols.startingConditions.cards[0]?.name).toBe("Old Item");
  });
});

describe("card contents", () => {
  it("gives each board unit with the items of its carry only", () => {
    const cols = buildColumns(parsePlaybook(playbookFixture), snapshot);
    const comp = cols.comps.cards[0]!;
    expect(comp.units.map((u) => u.unit.id)).toEqual(["DA_Yone19"]);
    expect(comp.units[0]!.items.map((i) => i.name)).toEqual(["Infinity Edge"]);
    const opener = cols.openers.cards[0]!;
    expect(opener.units[0]!.items).toEqual([]);
    expect(opener.units[0]!.unit.name).toBe("Sett");
  });
});

describe("compactUnits", () => {
  function board(units: string[], carries: string[]) {
    const p = structuredClone(playbookFixture) as any;
    p.links = [];
    p.boards = [
      { id: "b", kind: "comp", name: "B", tier: "S", units, carries: carries.map((unit) => ({ unit, items: [] })), tanks: [] },
    ];
    return buildColumns(parsePlaybook(p), snapshot).comps.cards[0]!;
  }
  const ids = (us: { unit: { id: string } }[]) => us.map((u) => u.unit.id);

  it("puts carries first and keeps the file order inside each group", () => {
    const card = board(["DA_Sett19", "DA_Yone19", "DA_Jinx19", "DA_Kayle19"], ["DA_Jinx19", "DA_Yone19"]);
    expect(ids(compactUnits(card.units))).toEqual(["DA_Yone19", "DA_Jinx19", "DA_Sett19", "DA_Kayle19"]);
  });

  it("leaves the card's own units in file order", () => {
    const card = board(["DA_Sett19", "DA_Yone19", "DA_Jinx19"], ["DA_Jinx19"]);
    compactUnits(card.units);
    expect(ids(card.units)).toEqual(["DA_Sett19", "DA_Yone19", "DA_Jinx19"]);
  });

  it("treats a carry with no items as a carry", () => {
    const card = board(["DA_Sett19", "DA_Yone19"], ["DA_Yone19"]);
    expect(ids(compactUnits(card.units))[0]).toBe("DA_Yone19");
  });
});
