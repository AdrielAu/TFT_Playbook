import { describe, expect, it } from "vitest";
import { parsePlaybook } from "../src/core/schema";
import { highlight, reach, search } from "../src/core/pick";
import { playbookFixture } from "./fixtures";

// sc1(item A) -> o1 -> t1 -> c1 ; o1 -> c2 ; sc2(emblem E) -> o2 -> c1 ; x lone comp.
// Units: o1 has U1, o2 has U2, c2 has U1.
function chain() {
  const p = structuredClone(playbookFixture) as any;
  const board = (id: string, kind: string, units: string[] = []) => ({
    id, kind, name: id, tier: kind === "transition" ? undefined : "A", units, carries: [], tanks: [],
  });
  p.boards = [
    board("o1", "opener", ["U1"]), board("o2", "opener", ["U2"]), board("t1", "transition"),
    board("c1", "comp"), board("c2", "comp", ["U1"]), board("x", "comp"),
  ];
  p.startingConditions = [
    { id: "sc1", kind: "item", ref: "A" },
    { id: "sc2", kind: "emblem", ref: "E" },
  ];
  p.links = [
    { from: "sc1", to: "o1" }, { from: "o1", to: "t1" }, { from: "t1", to: "c1" },
    { from: "o1", to: "c2" }, { from: "sc2", to: "o2" }, { from: "o2", to: "c1" },
  ];
  return parsePlaybook(p);
}

describe("search", () => {
  const entries = [{ name: "K'Sante" }, { name: "Guinsoo's Rageblade" }, { name: "B.F. Sword" }];
  it("ignores case and punctuation", () => {
    expect(search("ksante", entries)).toEqual([entries[0]]);
    expect(search("GUINSOO", entries)).toEqual([entries[1]]);
    expect(search("bf s", entries)).toEqual([entries[2]]);
  });
  it("returns everything for an empty query", () => {
    expect(search("  '", entries)).toEqual(entries);
  });
});

describe("reach", () => {
  it("counts the comps a starting condition reaches", () => {
    expect(reach(chain(), "A")).toBe(2); // c1 via t1, c2
    expect(reach(chain(), "E")).toBe(1);
  });
  it("counts the comps a unit reaches through every board containing it", () => {
    expect(reach(chain(), "U1")).toBe(2); // c2 itself, c1 via o1
    expect(reach(chain(), "U2")).toBe(1);
  });
  it("is zero for something the playbook never uses", () => {
    expect(reach(chain(), "nope")).toBe(0);
  });
});

describe("highlight", () => {
  it("no picks: nothing is dimmed", () => {
    const h = highlight(chain(), []);
    expect(h.active).toBe(false);
    expect(h.shownConditions).toEqual([]);
  });
  it("a picked starting condition lights what it links to and everything downstream", () => {
    const h = highlight(chain(), ["A"]);
    expect([...h.counts.keys()].sort()).toEqual(["c1", "c2", "o1", "sc1", "t1"]);
    expect(h.shownConditions).toEqual(["sc1"]);
  });
  it("a picked unit lights every board containing it and downstream, not upstream", () => {
    const h = highlight(chain(), ["U1"]);
    expect([...h.counts.keys()].sort()).toEqual(["c1", "c2", "o1", "t1"]);
  });
  it("several picks count how many of them reach each card", () => {
    const h = highlight(chain(), ["A", "E"]);
    expect(h.n).toBe(2);
    expect(h.counts.get("c1")).toBe(2);
    expect(h.counts.get("c2")).toBe(1);
    expect(h.counts.get("o2")).toBe(1);
    expect(h.counts.has("x")).toBe(false);
  });
  it("a traced path through an unpicked condition shows it as a ghost", () => {
    const h = highlight(chain(), ["A"], "c1");
    expect(h.ghosts).toEqual(["sc2"]);
    expect(highlight(chain(), ["A", "E"], "c1").ghosts).toEqual([]);
    expect(highlight(chain(), ["A"]).ghosts).toEqual([]);
  });
});

import { buildCatalog } from "../src/core/catalog";
import { parseSnapshot } from "../src/core/schema";
import { snapshotFixture } from "./fixtures";

describe("buildCatalog", () => {
  it("sorts snapshot entries into the six tabs", () => {
    const tabs = buildCatalog(chain(), parseSnapshot(snapshotFixture));
    expect(tabs.map((t) => t.label)).toEqual(["Items", "Emblems", "Augments", "Hero augments", "Artifacts", "Units"]);
    expect(tabs[0]!.entries.map((e) => e.name)).toEqual(["Infinity Edge"]);
    expect(tabs[2]!.entries.map((e) => e.name)).toEqual(["Aim High"]);
    expect(tabs[5]!.entries.map((e) => e.name)).toEqual(["Sett"]);
  });
});
