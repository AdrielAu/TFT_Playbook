// Where the page scrolls when picks are cleared. Pure; the DOM side is in Chart.tsx.

export type ScrollMemory = {
  picking: boolean;
  origin: number | null; // the scroll before the picks began
};

// Clearing the last picks goes back to where the picks began, unless the page is above the chart (the user is at
// the picker, where Clear is) so nothing jumps. `to` is null when the page stays put.
export function rememberScroll(
  m: ScrollMemory,
  now: { picking: boolean; scroll: number; chartTop: number },
): { memory: ScrollMemory; to: number | null } {
  const to = m.picking && !now.picking && now.scroll >= now.chartTop ? m.origin : null;
  const origin = !now.picking ? null : m.picking ? m.origin : now.scroll;
  return { memory: { picking: now.picking, origin }, to };
}
