// Which click does what on a card. Pure, so the double-click rules can be tested without a browser.

export type Click = { id: string; at: number; x: number; y: number };

export const DOUBLE_MS = 800;
const DOUBLE_PX = 24;

// The second click of a double-click: soon after the last card click and, on a mouse, flagged as the second
// (`detail`), or, on a touch screen where both taps may say 1, close to it.
function isSecond(prev: Click | null, now: Click & { detail: number }): prev is Click {
  if (now.detail === 0) return false; // Enter or Space on a title: every press counts, and all report the same position
  if (!prev || now.at - prev.at >= DOUBLE_MS) return false;
  return now.detail >= 2 || Math.hypot(now.x - prev.x, now.y - prev.y) <= DOUBLE_PX;
}

// A click on a card traces it, except the second click of a double-click that will open a card (the editor: it
// may land on another card because the first click moved the cards) or lands on the same card again (the site).
// On the site two clicks on two different cards both count.
export function tracesClick(prev: Click | null, now: Click & { detail: number }, canOpen: boolean): boolean {
  return !isSecond(prev, now) || (!canOpen && prev.id !== now.id);
}

// The card a double-click opens. A double-click close in time and place to the last card click continues it, so it
// opens the card that click traced, even if the cards moved and something else is under the pointer now. Anywhere
// else, a card's own button, a link line and empty chart open nothing, and a card body opens that card.
export function openTarget(prev: Click | null, now: { at: number; x: number; y: number }, hit: { card?: string; own: boolean }): string | null {
  if (prev && now.at - prev.at < DOUBLE_MS && Math.hypot(now.x - prev.x, now.y - prev.y) <= DOUBLE_PX) return prev.id;
  return hit.own ? null : hit.card ?? null;
}
