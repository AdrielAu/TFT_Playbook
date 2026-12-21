import { describe, expect, it } from "vitest";
import { parsePlaybook, parseSnapshot } from "../src/core/schema";
import { addCondition, addLink, candidates, deleteCondition, orient, removeLink, setNote, toggleLink, unlinkable } from "../src/editor/linkEdit";
import { playbookFixture, snapshotFixture } from "./fixtures";

const snapshot = parseSnapshot(snapshotFixture);
const pb = parsePlaybook({ ...playbookFixture, links: [] });
const kinds = new Map([["sc-ie", "starting"], ["opener-a", "opener"], ["comp-a", "comp"]] as const);

describe("link edits", () => {
  it("orient finds the allowed direction and refuses the rest", () => {
    expect(orient(pb, kinds, "comp-a", "opener-a")).toEqual({ from: "opener-a", to: "comp-a" });
    expect(orient(pb, kinds, "opener-a", "opener-a")).toBeNull();
    expect(orient(addLink(pb, "opener-a", "comp-a"), kinds, "opener-a", "comp-a")).toBeNull();
  });
  it("adds once, edits and clears a note, removes", () => {
    const a = addLink(addLink(pb, "opener-a", "comp-a", "go"), "opener-a", "comp-a");
    expect(a.links).toEqual([{ from: "opener-a", to: "comp-a", note: "go" }]);
    expect(setNote(a, 0, "later").links[0]!.note).toBe("later");
    expect(setNote(a, 0, "").links[0]).toEqual({ from: "opener-a", to: "comp-a" });
    expect(removeLink(a, 0).links).toEqual([]);
  });
  it("candidates for a comp are the cards left of it, minus linked ones", () => {
    expect(candidates(pb, snapshot, "comp-a").map((c) => c.id).sort()).toEqual(["opener-a", "sc-ie"]);
    expect(candidates(addLink(pb, "sc-ie", "comp-a"), snapshot, "comp-a").map((c) => c.id)).toEqual(["opener-a"]);
  });
});

describe("toggleLink", () => {
  it("links two cards picked in either order, then removes that link and hands it back with its note", () => {
    const added = toggleLink(pb, kinds, "comp-a", "opener-a")!;
    expect(added).toMatchObject({ added: true, link: { from: "opener-a", to: "comp-a" } });
    const noted = setNote(added.pb, 0, "go");
    expect(toggleLink(noted, kinds, "comp-a", "opener-a")).toEqual({ pb, added: false, link: { from: "opener-a", to: "comp-a", note: "go" } });
  });
  it("refuses cards that can't be linked", () => {
    expect(toggleLink(pb, kinds, "opener-a", "opener-a")).toBeNull();
    expect(toggleLink(pb, new Map([["x", "comp"], ["y", "comp"]] as const), "x", "y")).toBeNull();
  });
  it("unlinkable is the card's own column", () => {
    const card = (id: string, kind: "opener" | "comp") => ({ id, kind, name: id, units: [] });
    expect([...unlinkable([card("a", "opener"), card("b", "opener"), card("c", "comp")], "a")]).toEqual(["b"]);
  });
});

describe("deleteCondition", () => {
  it("removes the condition with its links and skips, and nothing else", () => {
    const linked = addLink(addLink(pb, "sc-ie", "comp-a"), "opener-a", "comp-a");
    const after = deleteCondition({ ...linked, skippedSuggestions: [{ condition: "sc-ie", board: "opener-a" }] }, "sc-ie");
    expect(after.startingConditions).toEqual(pb.startingConditions.filter((c) => c.id !== "sc-ie"));
    expect(after.links).toEqual([{ from: "opener-a", to: "comp-a" }]);
    expect(after.skippedSuggestions).toEqual([]);
    expect(after.boards).toEqual(pb.boards);
  });
});

describe("addCondition", () => {
  it("takes the kind from game data and adds a ref once", () => {
    const a = addCondition(pb, snapshot, "DA_19_AimHigh", "sc-new");
    expect(a.pb.startingConditions.at(-1)).toEqual({ id: "sc-new", kind: "augment", ref: "DA_19_AimHigh" });
    const again = addCondition(a.pb, snapshot, "DA_19_AimHigh", "sc-other");
    expect(again.id).toBe("sc-new");
    expect(again.pb.startingConditions).toHaveLength(2);
  });
});
