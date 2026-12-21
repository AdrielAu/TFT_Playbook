import { describe, expect, it } from "vitest";
import { publishCheck } from "../src/core/publishCheck";
import { parsePlaybook, parseSnapshot } from "../src/core/schema";
import { playbookFixture, snapshotFixture } from "./fixtures";

const pb = (f: (p: any) => void = () => {}) => {
  const p = structuredClone(playbookFixture) as any;
  p.boards[1].units = ["DA_Yone19"];
  f(p);
  return parsePlaybook(p);
};
const snap = (f: (s: any) => void = () => {}) => {
  const s = structuredClone(snapshotFixture) as any;
  s.units.DA_Yone19 = { name: "Yone", cost: 4, icon: "y.png", traits: ["DA_Heartsteel19"] };
  f(s);
  return parseSnapshot(s);
};

describe("publishCheck", () => {
  it("passes a clean playbook with nothing to say", () => {
    expect(publishCheck(pb(), snap(), snap())).toEqual({ blockers: [], warnings: [] });
  });

  describe("blockers", () => {
    it("an open Must fix flag", () => {
      const now = snap((s) => delete s.units.DA_Sett19);
      const r = publishCheck(pb(), now, snap());
      expect(r.blockers).toHaveLength(1);
      expect(r.blockers[0]).toMatchObject({ target: "opener-a" });
      expect(r.blockers[0]!.message).toMatch(/Sett left the game/);
    });
    it("a unit with no trait data", () => {
      const now = snap((s) => (s.units.DA_Yone19.traits = []));
      const r = publishCheck(pb(), now, now);
      expect(r.blockers.map((b) => b.target)).toEqual(["comp-a"]);
      expect(r.blockers[0]!.message).toMatch(/Yone has no trait data/);
    });
    it("an opener or comp with no tier", () => {
      // The schema refuses these, so build the broken playbook past it.
      const p = pb();
      delete (p.boards[0] as any).tier;
      delete (p.boards[1] as any).tier;
      const r = publishCheck(p, snap(), snap());
      expect(r.blockers.map((b) => b.target)).toEqual(["opener-a", "comp-a"]);
    });
    it("a transition needs no tier", () => {
      const p = pb((p) => {
        p.boards.push({ id: "tr", kind: "transition", name: "Tr", units: [], carries: [], tanks: [] });
        p.links.push({ from: "opener-a", to: "tr" }, { from: "tr", to: "comp-a" });
      });
      expect(publishCheck(p, snap(), snap()).blockers).toEqual([]);
    });
  });

  describe("warnings", () => {
    it("a Worth a look flag", () => {
      const now = snap((s) => (s.units.DA_Sett19.cost = 2));
      const r = publishCheck(pb(), now, snap());
      expect(r.blockers).toEqual([]);
      expect(r.warnings.map((w) => w.target)).toEqual(["opener-a"]);
    });
    it("a board with no links in or out", () => {
      const p = pb((p) => (p.links = []));
      const r = publishCheck(p, snap(), snap());
      expect(r.blockers).toEqual([]);
      expect(r.warnings.map((w) => w.target).sort()).toEqual(["comp-a", "opener-a"]);
      expect(r.warnings[0]!.message).toMatch(/no links/);
    });
  });
});
