import { describe, expect, it } from "vitest";
import { parsePlaybook, parseSnapshot } from "../src/core/schema";
import { addUnit } from "../src/editor/boardEdit";
import { advance, boardOf, deleteBoard, goBack, mapBoard, startEdit, startNew, type StepRules } from "../src/editor/session";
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
  it("deleting a board drops its links", () => {
    const after = deleteBoard(pb, "comp-a");
    expect(after.boards.some((b) => b.id === "comp-a")).toBe(false);
    expect(after.links).toEqual([]);
  });
});
