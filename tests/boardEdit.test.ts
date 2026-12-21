import { describe, expect, it } from "vitest";
import type { Board } from "../src/core/schema";
import { addItem, addUnit, openRow, removeItem, removeUnit, rowsOf, toggleRole } from "../src/editor/boardEdit";

const empty: Board = { id: "b", kind: "comp", name: "x", tier: "A", units: [], carries: [], tanks: [] };

describe("board edits", () => {
  it("adds a unit once and removing it clears its roles", () => {
    let b = addUnit(addUnit(empty, "a"), "a");
    expect(b.units).toEqual(["a"]);
    b = toggleRole(toggleRole(b, "carries", "a"), "tanks", "a");
    expect(rowsOf(b).map((r) => r.role)).toEqual(["carries", "tanks"]);
    b = removeUnit(b, "a");
    expect(b).toMatchObject({ units: [], carries: [], tanks: [] });
  });
  it("toggling a role twice removes it", () => {
    expect(toggleRole(toggleRole(addUnit(empty, "a"), "carries", "a"), "carries", "a").carries).toEqual([]);
  });
  it("caps a row at 3 items and removes by position", () => {
    let b = toggleRole(addUnit(empty, "a"), "carries", "a");
    for (const i of ["1", "2", "3", "4"]) b = addItem(b, 0, i);
    expect(b.carries[0]!.items).toEqual(["1", "2", "3"]);
    expect(removeItem(b, 0, 1).carries[0]!.items).toEqual(["1", "3"]);
  });
  it("moves typed items on to the next row with room", () => {
    let b = toggleRole(toggleRole(addUnit(addUnit(empty, "a"), "t"), "carries", "a"), "tanks", "t");
    b = addItem(addItem(addItem(b, 0, "1"), 0, "2"), 0, "3");
    expect(openRow(b, 0)).toBe(1);
    b = addItem(addItem(addItem(b, 1, "4"), 1, "5"), 1, "6");
    expect(openRow(b, 0)).toBe(0); // everything full: stay put
  });
});

describe("positioning and unit removal", () => {
  it("removing a unit drops its hex", () => {
    const b = { ...addUnit(addUnit(empty, "a"), "b"), positioning: [{ unit: "a", row: 0, col: 0 }, { unit: "b", row: 1, col: 1 }] };
    expect(removeUnit(b, "a").positioning).toEqual([{ unit: "b", row: 1, col: 1 }]);
  });
});
