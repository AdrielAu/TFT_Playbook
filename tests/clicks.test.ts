import { describe, expect, it } from "vitest";
import { openTarget, tracesClick, type Click } from "../src/site/clicks";

const A: Click = { id: "a", at: 1000, x: 100, y: 100 };
const click = (over: Partial<Click & { detail: number }> = {}) => ({ id: "b", at: 1150, x: 104, y: 400, detail: 1, ...over });

describe("tracesClick: does a click on a card trace it", () => {
  it("a first click always traces", () => {
    expect(tracesClick(null, click(), true)).toBe(true);
    expect(tracesClick(null, click({ detail: 2 }), false)).toBe(true); // nothing remembered: not the second of anything
  });

  it("the second click of a double-click on the editor only opens, whichever card it landed on", () => {
    expect(tracesClick(A, click({ id: "a", detail: 2 }), true)).toBe(false);
    expect(tracesClick(A, click({ id: "b", detail: 2 }), true)).toBe(false);
  });

  it("on the site the second click on the same card is dropped, but on a different card it counts", () => {
    expect(tracesClick(A, click({ id: "a", detail: 2 }), false)).toBe(false);
    expect(tracesClick(A, click({ id: "b", detail: 2 }), false)).toBe(true);
  });

  it("two deliberate clicks on two cards far apart both count on the site, with detail 1", () => {
    expect(tracesClick(A, click({ id: "b", detail: 1, x: 900 }), false)).toBe(true);
  });

  it("quick presses of Enter or Space always count: they report detail 0 and may share a position", () => {
    const at0 = { ...A, x: 0, y: 0 };
    for (const canOpen of [true, false])
      for (const id of ["a", "b"]) expect(tracesClick(at0, click({ id, detail: 0, x: 0, y: 0 }), canOpen)).toBe(true);
  });

  it("a touch double tap whose taps both say detail 1 is still a second click when close in time and place", () => {
    expect(tracesClick(A, click({ id: "b", detail: 1, x: 110, y: 110 }), true)).toBe(false);
    expect(tracesClick(A, click({ id: "a", detail: 1, x: 110, y: 110 }), false)).toBe(false);
  });

  it("a click long after the last one is a first click, even with detail 2", () => {
    expect(tracesClick(A, click({ at: 1000 + 2000, detail: 2 }), true)).toBe(true);
  });
});

describe("openTarget: which card a double-click opens", () => {
  const dbl = (over: Partial<{ at: number; x: number; y: number }> = {}) => ({ at: 1300, x: 104, y: 102, ...over });

  it("opens the card the first click traced, even if the cards moved and another is under the pointer", () => {
    expect(openTarget(A, dbl(), { card: "b", own: false })).toBe("a");
    expect(openTarget(A, dbl(), { card: "b", own: true })).toBe("a"); // a touch double tap landing on a moved card's button
    expect(openTarget(A, dbl(), { own: false })).toBe("a");
  });

  it("opens the card under the pointer when nothing is remembered, it is old, or the pointer is elsewhere", () => {
    expect(openTarget(null, dbl(), { card: "b", own: false })).toBe("b");
    expect(openTarget(A, dbl({ at: 1000 + 5000 }), { card: "b", own: false })).toBe("b");
    expect(openTarget(A, dbl({ x: 600 }), { card: "b", own: false })).toBe("b");
  });

  it("opens nothing for a card's own button far from the last click, even with a remembered click", () => {
    expect(openTarget(A, dbl({ x: 600 }), { card: "b", own: true })).toBeNull();
  });

  it("opens nothing for empty chart or a link line far from the last click, even with a remembered click", () => {
    expect(openTarget(A, dbl({ x: 600 }), { own: false })).toBeNull();
    expect(openTarget(null, dbl(), { own: false })).toBeNull();
  });
});
