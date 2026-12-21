import { describe, expect, it } from "vitest";
import { acknowledgeBoard, dismissFlag, flags, rememberUsed } from "../src/core/flags";
import { publishCheck } from "../src/core/publishCheck";
import { parsePlaybook, parseSnapshot, type Playbook, type Snapshot } from "../src/core/schema";
import { playbookFixture, snapshotFixture } from "./fixtures";

const pb = (f: (p: any) => void = () => {}): Playbook => {
  const p = structuredClone(playbookFixture) as any;
  f(p);
  return parsePlaybook(p);
};
const snap = (f: (s: any) => void = () => {}, version = "16.24.1"): Snapshot => {
  const s = structuredClone(snapshotFixture) as any;
  s.ddragonVersion = version;
  s.units.DA_Yone19 = { name: "Yone", cost: 4, icon: "y.png", traits: ["DA_Heartsteel19"] };
  f(s);
  return parseSnapshot(s);
};
const levels = (fl: ReturnType<typeof flags>) => fl.map((f) => `${f.level}:${f.target}`).sort();

describe("flags", () => {
  it("raises nothing when nothing the playbook uses changed", () => {
    expect(flags(pb(), snap(), snap())).toEqual([]);
  });

  describe("units the wiki has not matched", () => {
    const unmatched = snap((s) => (s.units.DA_Sett19.unmatched = true));
    it("are named in a dismissible Worth a look on each board that uses them, not a blocker", () => {
      const fl = flags(pb(), unmatched, null);
      expect(fl).toHaveLength(1);
      expect(fl[0]).toMatchObject({ level: "look", target: "opener-a" });
      expect(fl[0]!.message).toContain("Sett");
    });
    it("stay quiet once dismissed, and come back on a later Data Dragon version", () => {
      const p = pb();
      const dismissed = dismissFlag(p, flags(p, unmatched, null)[0]!);
      expect(flags(dismissed, unmatched, null)).toEqual([]);
      const later = snap((s) => (s.units.DA_Sett19.unmatched = true), "16.25.1");
      expect(flags(dismissed, later, null)).toHaveLength(1);
    });
    it("do not stop a publish", () => {
      expect(publishCheck(pb(), unmatched, null).blockers).toEqual([]);
      expect(publishCheck(pb(), unmatched, null).warnings.map((w) => w.message).join()).toContain("Sett");
    });
    it("are not raised for a unit no board uses", () => {
      expect(flags(pb(), snap((s) => (s.units.Other = { name: "Other", cost: 1, icon: "o", traits: [], unmatched: true })), null)).toEqual([]);
    });
  });

  describe("Must fix", () => {
    it("a unit on a board left the game", () => {
      const now = snap((s) => delete s.units.DA_Sett19);
      expect(levels(flags(pb(), now, snap()))).toEqual(["must:opener-a"]);
    });
    it("an item on a board left the game", () => {
      const now = snap((s) => delete s.items.DA_InfinityEdge);
      expect(levels(flags(pb(), now, snap()))).toContain("must:comp-a");
    });
    it("a starting condition's item or augment left the game", () => {
      const p = pb((p) => p.startingConditions.push({ id: "sc-aug", kind: "augment", ref: "DA_19_AimHigh" }));
      const now = snap((s) => (delete s.items.DA_InfinityEdge, delete s.augments.DA_19_AimHigh));
      expect(levels(flags(p, now, snap())).filter((l) => l.startsWith("must:sc"))).toEqual(["must:sc-aug", "must:sc-ie"]);
    });
    it("a unit on an opener now costs 4 or more, but not on a comp", () => {
      const p = pb();
      const now = snap((s) => (s.units.DA_Sett19.cost = 4));
      expect(levels(flags(p, now, snap()))).toContain("must:opener-a");
      const comp = snap((s) => (s.units.DA_Yone19.cost = 5));
      expect(levels(flags(p, comp, snap())).filter((l) => l.startsWith("must"))).toEqual([]);
    });
    it("cannot be dismissed, and clears only when its cause is gone", () => {
      const now = snap((s) => delete s.units.DA_Sett19);
      const [f] = flags(pb(), now, snap());
      const dismissed = dismissFlag(pb(), f!);
      expect(flags(dismissed, now, snap())).toHaveLength(1);
      expect(flags(dismissed, snap(), snap())).toEqual([]);
    });
    it("raises even without a previous snapshot", () => {
      const now = snap((s) => delete s.units.DA_Sett19);
      expect(flags(pb(), now, null)).toHaveLength(1);
    });
  });

  describe("Worth a look", () => {
    it("a unit on a board changed its traits (in any order) or cost", () => {
      const now = snap((s) => (s.units.DA_Yone19.traits = ["DA_Other"]));
      expect(levels(flags(pb(), now, snap()))).toEqual(["look:comp-a"]);
      const cost = snap((s) => (s.units.DA_Yone19.cost = 5));
      expect(levels(flags(pb(), cost, snap()))).toEqual(["look:comp-a"]);
      const before = snap((s) => (s.units.DA_Yone19.traits = ["A", "B"]));
      const after = snap((s) => (s.units.DA_Yone19.traits = ["B", "A"]));
      expect(flags(pb(), after, before)).toEqual([]);
    });
    it("an item on a board changed its recipe", () => {
      const now = snap((s) => (s.items.DA_InfinityEdge.recipe = ["DA_Component_BFSword", "DA_Component_BFSword"]));
      expect(levels(flags(pb(), now, snap()))).toEqual(["look:comp-a"]);
    });
    it("raises nothing without a previous snapshot", () => {
      const now = snap((s) => (s.units.DA_Yone19.cost = 5));
      expect(flags(pb(), now, null)).toEqual([]);
    });
    it("is not raised for renames, new icons or things the playbook does not use", () => {
      const now = snap((s) => {
        s.units.DA_Yone19.name = "Yone II";
        s.units.DA_Yone19.icon = "new.png";
        s.units.DA_New = { name: "New", cost: 5, icon: "n.png", traits: [] };
        s.items.DA_Other = { name: "Other", icon: "o.png", kind: "completed", recipe: ["a", "b"] };
      });
      expect(flags(pb(), now, snap())).toEqual([]);
    });
    it("a dismissal lasts until a later refresh changes that thing again, not just any refresh", () => {
      const a = snap((s) => (s.units.DA_Yone19.cost = 5), "16.25.1");
      const [f] = flags(pb(), a, snap());
      const dismissed = dismissFlag(pb(), f!);
      expect(flags(dismissed, a, snap())).toEqual([]);
      const unrelated = snap((s) => ((s.units.DA_Yone19.cost = 5), (s.units.DA_Sett19.name = "Sett II")), "16.26.1");
      expect(flags(dismissed, unrelated, a)).toEqual([]);
      const again = snap((s) => (s.units.DA_Yone19.cost = 3), "16.26.1");
      expect(levels(flags(dismissed, again, a))).toEqual(["look:comp-a"]);
    });
    it("an unhandled flag survives later refreshes that do not touch it", () => {
      const a = snap((s) => (s.units.DA_Yone19.cost = 5), "16.25.1");
      const kept = rememberUsed(pb(), snap()); // what accepting refresh A does to the playbook
      expect(levels(flags(kept, a, snap()))).toEqual(["look:comp-a"]);
      const b = snap((s) => ((s.units.DA_Yone19.cost = 5), (s.units.DA_Sett19.name = "Sett II")), "16.26.1");
      const keptB = rememberUsed(kept, a); // accepting refresh B
      expect(levels(flags(keptB, b, a))).toEqual(["look:comp-a"]);
    });
    it("a flag settled by a board edit comes back only if that thing changes again", () => {
      const a = snap((s) => (s.units.DA_Yone19.cost = 5), "16.25.1");
      const edited = acknowledgeBoard(rememberUsed(pb(), snap()), a, snap(), "comp-a");
      const b = snap((s) => (s.units.DA_Yone19.cost = 5), "16.26.1");
      expect(flags(rememberUsed(edited, a), b, a)).toEqual([]);
      const c = snap((s) => (s.units.DA_Yone19.cost = 2), "16.27.1");
      expect(levels(flags(rememberUsed(edited, b), c, b))).toEqual(["look:comp-a"]);
    });
    it("editing the board clears its Worth a look flags only", () => {
      const now = snap((s) => (s.units.DA_Yone19.cost = 5, s.items.DA_Component_BFSword.name = "x"));
      const other = pb((p) => p.boards.push({ ...p.boards[1], id: "comp-b", name: "B" }));
      expect(levels(flags(other, now, snap()))).toEqual(["look:comp-a", "look:comp-b"]);
      expect(levels(flags(acknowledgeBoard(other, now, snap(), "comp-a"), now, snap()))).toEqual(["look:comp-b"]);
    });
  });
});

describe("rememberUsed", () => {
  it("keeps the old name and icon of what the playbook uses, so it can show greyed out", () => {
    const p = rememberUsed(pb((p) => p.startingConditions.push({ id: "sc-aug", kind: "augment", ref: "DA_19_AimHigh" })), snap());
    expect(p.lastKnown.DA_Sett19).toEqual({ name: "Sett", icon: "DA_Sett19.png", version: "16.24.1" });
    expect(p.lastKnown.DA_InfinityEdge).toEqual({ name: "Infinity Edge", icon: "DA_InfinityEdge.png", version: "16.24.1" });
    expect(p.lastKnown.DA_19_AimHigh).toEqual({ name: "Aim High", icon: "DA_19_AimHigh.png", version: "16.24.1" });
  });
  it("keeps what it knew about things already gone", () => {
    const p = rememberUsed(pb((p) => (p.lastKnown.DA_Gone = { name: "Gone", icon: "g.png" })), snap());
    expect(p.lastKnown.DA_Gone).toEqual({ name: "Gone", icon: "g.png" });
  });
});
