import { describe, expect, it } from "vitest";
import { parsePlaybook, parseSnapshot } from "../src/core/schema";
import { addUnit } from "../src/editor/boardEdit";
import { advance, boardOf, deleteBoard, goBack, jumpTo, mapBoard, saveNow, startEdit, startNew, type StepRules } from "../src/editor/session";
import { playbookFixture, snapshotFixture } from "./fixtures";

const pb = parsePlaybook(playbookFixture);
const snap = parseSnapshot(snapshotFixture);
const steps: StepRules[] = [{}, { enter: (b) => ({ ...b, name: "entered" }) }, {}];

describe("session", () => {
  it("starts a new board in a working copy and leaves the saved playbook alone", () => {
    const s = startNew(pb, "opener", "o-new");
    expect(boardOf(s)).toMatchObject({ kind: "opener", units: [] });
    expect(boardOf(s).tier).toBeUndefined(); // the maintainer picks one
    expect(pb.boards.some((b) => b.id === "o-new")).toBe(false);
    expect(startNew(pb, "transition", "t").pb.boards.at(-1)!.tier).toBeUndefined();
  });
  it("Back undoes only what the last step did", () => {
    let s = mapBoard(startNew(pb, "comp", "c"), (b) => addUnit(b, "DA_Sett19")); // step 0 work
    s = advance(s, steps, snap); // step 1: enter() renames
    s = mapBoard(s, (b) => addUnit(b, "DA_Yone19")); // step 1 work
    expect(boardOf(s).name).toBe("entered");
    s = goBack(s);
    expect(s.step).toBe(0);
    expect(boardOf(s)).toMatchObject({ name: "New comp", units: ["DA_Sett19"] });
  });
  it("does not run past the last step or back past the first", () => {
    let s = startEdit(pb, "comp-a");
    expect(goBack(s)).toBe(s);
    s = advance(advance(advance(s, steps, snap), steps, snap), steps, snap);
    expect(s.step).toBe(2);
  });
  it("jumpTo keeps every edit going back, and Back then undoes only later work", () => {
    const s = mapBoard(jumpTo(startEdit(pb, "comp-a"), 2, steps, snap), (b) => ({ ...b, notes: "mine" }));
    expect(s.step).toBe(2);
    const back = jumpTo(s, 1, steps, snap);
    expect(back.step).toBe(1);
    expect(back.pb).toBe(s.pb);
    const undone = goBack(mapBoard(back, (b) => ({ ...b, notes: "later" })));
    expect(undone.step).toBe(0);
    expect(boardOf(undone).notes).toBe("mine");
  });
  it("jumpTo stops at a step that still needs something", () => {
    const rules: StepRules[] = [{}, { blocked: () => "Pick a tier." }, {}];
    expect(jumpTo(startNew(pb, "comp", "c"), 2, rules, snap).step).toBe(1);
  });
  it("saveNow gives what Next to the end would, from any step", () => {
    const s = startEdit(pb, "comp-a");
    const all = advance(advance(s, steps, snap), steps, snap);
    expect(saveNow(s, steps, snap)).toEqual({ pb: all.pb });
    expect(boardOf(all).name).toBe("entered");
    expect(saveNow(all, steps, snap)).toEqual({ pb: all.pb });
  });
  it("saveNow reports a later step that still needs something", () => {
    const rules: StepRules[] = [{}, { blocked: (b) => (b.tier ? null : "Pick a tier.") }, {}];
    const s = startNew(pb, "comp", "c");
    expect(saveNow(s, rules, snap)).toEqual({ blocked: "Pick a tier." });
    expect(saveNow(mapBoard(s, (b) => ({ ...b, tier: "A" })), rules, snap)).toHaveProperty("pb");
  });
  it("deleting a board drops its links", () => {
    const after = deleteBoard(pb, "comp-a");
    expect(after.boards.some((b) => b.id === "comp-a")).toBe(false);
    expect(after.links).toEqual([]);
  });
});
