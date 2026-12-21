// Where the page scrolls when a route is gathered or let go. Pure; the DOM side is in gather.ts and Chart.tsx.

export type Box = { y: number; h: number }; // relative to the chart's top

const MARGIN = 8;

// The least scroll that keeps the traced card and the first linked card of every column in view together
// (they sit at the top of the chart after a gather); if both cannot fit, the traced card wins.
// `firsts` are the first cards that are on the path.
export function frameScroll(i: { scroll: number; innerHeight: number; chartTop: number; card: Box; firsts: Box[] }): number {
  const bottomOf = (b: Box) => i.chartTop + b.y + b.h + MARGIN - i.innerHeight; // the scroll at which this card's bottom just fits
  const high = i.chartTop - MARGIN; // scrolling above this hides the column headings
  const lowCard = bottomOf(i.card);
  const lowAll = Math.max(lowCard, ...i.firsts.map(bottomOf));
  const low = lowAll <= high ? lowAll : lowCard;
  const want = low > high ? low : Math.min(Math.max(i.scroll, low), high);
  return Math.max(0, want);
}

export type ScrollMemory = {
  traced: string | null; // the trace the page was last scrolled for
  picking: boolean;
  origin: number | null; // the scroll before the order first left its normal state
  beforeTrace: number | null; // the scroll before the current trace began
};
export type ScrollAct = { frame: string } | { to: number } | null;

// Looks at what changed since the last call: a trace that began or moved is framed, one that ended goes back to
// where it began, and clearing the last picks goes back to where the picks began, unless the page is above the
// chart (the user is at the picker, where Clear is) so nothing jumps.
export function rememberScroll(
  m: ScrollMemory,
  now: { traced: string | null; picking: boolean; scroll: number; chartTop: number },
): { memory: ScrollMemory; act: ScrollAct } {
  let { origin, beforeTrace } = m;
  let act: ScrollAct = null;
  if (m.traced === null && !m.picking && (now.traced !== null || now.picking)) origin = now.scroll;
  if (now.traced !== m.traced) {
    if (now.traced !== null) {
      if (m.traced === null) beforeTrace = now.scroll;
      act = { frame: now.traced };
    } else {
      if (beforeTrace !== null) act = { to: beforeTrace };
      beforeTrace = null;
    }
  } else if (m.picking && !now.picking && now.traced === null && origin !== null && now.scroll >= now.chartTop) {
    act = { to: origin };
  }
  if (now.traced === null && !now.picking) origin = null;
  return { memory: { traced: now.traced, picking: now.picking, origin, beforeTrace }, act };
}
