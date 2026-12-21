import { describe, expect, it } from "vitest";
import { frameScroll, rememberScroll, type ScrollMemory } from "../src/site/scrollPlan";

describe("frameScroll: the least scroll that keeps the traced card and the first linked cards in view", () => {
  const base = { innerHeight: 1000, chartTop: 500 };

  it("stays put when everything is already in view", () => {
    expect(frameScroll({ ...base, scroll: 450, card: { y: 100, h: 100 }, firsts: [{ y: 0, h: 100 }] })).toBe(450);
  });

  it("scrolls down only as far as the lowest card's bottom needs", () => {
    // card bottom is at 500 + 1200 + 100 = 1800, so the scroll must be 1800 + 8 - 1000
    expect(frameScroll({ ...base, scroll: 0, card: { y: 1200, h: 100 }, firsts: [] })).toBe(808);
  });

  it("never scrolls above the column headings", () => {
    expect(frameScroll({ ...base, scroll: 3000, card: { y: 0, h: 100 }, firsts: [{ y: 0, h: 100 }] })).toBe(492);
  });

  it("brings the first linked card of each column with the traced card when both fit", () => {
    // the first card's bottom needs a scroll of 488, which still shows the headings (492), so it is taken
    expect(frameScroll({ ...base, scroll: 0, card: { y: 800, h: 100 }, firsts: [{ y: 880, h: 100 }] })).toBe(488);
  });

  it("lets the traced card win when showing the linked cards too would hide the headings", () => {
    expect(frameScroll({ ...base, scroll: 0, card: { y: 1200, h: 100 }, firsts: [{ y: 5000, h: 100 }] })).toBe(808);
  });

  it("never returns a negative scroll", () => {
    expect(frameScroll({ innerHeight: 1000, chartTop: 0, scroll: 0, card: { y: 0, h: 10 }, firsts: [] })).toBe(0);
  });
});

describe("rememberScroll: what the page does when the trace or the picks change", () => {
  const fresh: ScrollMemory = { traced: null, picking: false, origin: null, beforeTrace: null };
  const at = (m: ScrollMemory, traced: string | null, picking: boolean, scroll: number, chartTop = 500) =>
    rememberScroll(m, { traced, picking, scroll, chartTop });

  it("does nothing while nothing changes", () => {
    expect(at(fresh, null, false, 300)).toEqual({ memory: fresh, act: null });
  });

  it("frames a new trace and goes back to where it began when the trace ends", () => {
    const on = at(fresh, "x", false, 1200);
    expect(on.act).toEqual({ frame: "x" });
    const off = at(on.memory, null, false, 400);
    expect(off.act).toEqual({ to: 1200 });
    expect(off.memory).toEqual(fresh);
  });

  it("moving the trace to another card frames it but remembers the first scroll", () => {
    const on = at(fresh, "x", false, 1200);
    const next = at(on.memory, "y", false, 300);
    expect(next.act).toEqual({ frame: "y" });
    expect(at(next.memory, null, false, 0).act).toEqual({ to: 1200 });
  });

  it("clearing picks from the picker does not jump", () => {
    const on = at(fresh, null, true, 200);
    expect(on.act).toBeNull();
    expect(at(on.memory, null, false, 100).act).toBeNull(); // above the chart: the user is at the picker
  });

  it("clearing picks while the chart is on screen goes back to where the picks began", () => {
    const on = at(fresh, null, true, 1400);
    expect(at(on.memory, null, false, 1800).act).toEqual({ to: 1400 });
  });

  it("pick, then trace, then clear the picks: the trace keeps its order and the page stays", () => {
    let m = at(fresh, null, true, 300).memory;
    m = at(m, "x", true, 900).memory;
    const cleared = at(m, "x", false, 100);
    expect(cleared.act).toBeNull();
    expect(at(cleared.memory, null, false, 100).act).toEqual({ to: 900 }); // the trace's own start wins
  });

  it("pick, then trace, then end the trace first: back to where the trace began, then the picks clear quietly", () => {
    let m = at(fresh, null, true, 300).memory;
    m = at(m, "x", true, 900).memory;
    const ended = at(m, null, true, 1500);
    expect(ended.act).toEqual({ to: 900 });
    expect(at(ended.memory, null, false, 100).act).toBeNull();
  });

  it("trace, then pick, then clear the picks, then end the trace", () => {
    let m = at(fresh, "x", false, 900).memory;
    m = at(m, "x", true, 100).memory;
    const cleared = at(m, "x", false, 100);
    expect(cleared.act).toBeNull();
    expect(at(cleared.memory, null, false, 100).act).toEqual({ to: 900 });
  });
});
