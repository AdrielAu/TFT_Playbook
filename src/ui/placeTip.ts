type Size = { width: number; height: number };

const GAP = 8; // from the target, and from the screen's edges

// Where a tooltip goes: above its target, below when there is no room above, and always inside the screen.
export function placeTip(at: { left: number; top: number; bottom: number; width: number }, tip: Size, screen: Size) {
  const inside = (v: number, max: number) => Math.max(GAP, Math.min(v, max - GAP));
  const above = at.top - GAP - tip.height;
  const fitsBelow = at.bottom + GAP + tip.height <= screen.height - GAP;
  const moreBelow = screen.height - at.bottom > at.top;
  const top = above >= GAP ? above : fitsBelow || moreBelow ? at.bottom + GAP : above;
  return {
    left: inside(at.left + at.width / 2 - tip.width / 2, screen.width - tip.width),
    top: inside(top, screen.height - tip.height),
  };
}
