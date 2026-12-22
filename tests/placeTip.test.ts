import { expect, test } from "vitest";
import { placeTip } from "../src/ui/placeTip";

const screen = { width: 400, height: 600 };
const target = (left: number, top: number) => ({ left, top, bottom: top + 20, width: 20 });

test("sits centred above its target", () => {
  expect(placeTip(target(190, 300), { width: 100, height: 80 }, screen)).toEqual({ left: 150, top: 212 });
});

test("a tall tip that would be cut off at the top goes below", () => {
  expect(placeTip(target(190, 200), { width: 100, height: 240 }, screen).top).toBe(228);
});

test("stays on screen at both side edges", () => {
  expect(placeTip(target(0, 300), { width: 100, height: 80 }, screen).left).toBe(8);
  expect(placeTip(target(380, 300), { width: 100, height: 80 }, screen).left).toBe(292);
});

test("with room on neither side it still keeps its top on screen", () => {
  expect(placeTip(target(190, 290), { width: 100, height: 584 }, screen).top).toBe(8);
});
