import { describe, expect, it } from "vitest";
import { rememberScroll, type ScrollMemory } from "../src/site/scrollPlan";

describe("rememberScroll: what the page does when the picks change", () => {
  const fresh: ScrollMemory = { picking: false, origin: null };
  const at = (m: ScrollMemory, picking: boolean, scroll: number, chartTop = 500) => rememberScroll(m, { picking, scroll, chartTop });

  it("does nothing while nothing changes", () => {
    expect(at(fresh, false, 300)).toEqual({ memory: fresh, to: null });
  });

  it("clearing picks from the picker does not jump", () => {
    const on = at(fresh, true, 200);
    expect(on.to).toBeNull();
    expect(at(on.memory, false, 100).to).toBeNull(); // above the chart: the user is at the picker
  });

  it("clearing picks while the chart is on screen goes back to where the first pick was made", () => {
    const on = at(fresh, true, 1400);
    const more = at(on.memory, true, 1600);
    expect(more.to).toBeNull();
    expect(at(more.memory, false, 1800)).toEqual({ memory: fresh, to: 1400 });
  });
});
