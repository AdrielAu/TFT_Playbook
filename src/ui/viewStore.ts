import type { CardView } from "./cardView";

const KEY = "tft-playbook-card-view";

// Storage can be blocked (private mode, policy) or missing: reading or writing then fails, and the page stays on Compact.
export function readCardView(): CardView {
  try {
    return localStorage.getItem(KEY) === "full" ? "full" : "compact";
  } catch {
    return "compact";
  }
}

export function saveCardView(v: CardView) {
  try {
    localStorage.setItem(KEY, v);
  } catch {
    // Not remembered; the switch still works for this visit.
  }
}
