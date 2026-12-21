import { useState } from "react";
import "./ui.css";

export type CardView = "compact" | "full";

const KEY = "tft-playbook-card-view";

// Storage can be blocked (private mode, policy): reading or writing then throws, and the page stays on Compact.
function read(): CardView {
  try {
    return localStorage.getItem(KEY) === "full" ? "full" : "compact";
  } catch {
    return "compact";
  }
}

export function useCardView(): [CardView, (v: CardView) => void] {
  const [view, setView] = useState<CardView>(read);
  return [
    view,
    (v) => {
      setView(v);
      try {
        localStorage.setItem(KEY, v);
      } catch {
        // Not remembered; the switch still works for this visit.
      }
    },
  ];
}

export function ViewSwitch({ view, onChange }: { view: CardView; onChange: (v: CardView) => void }) {
  return (
    <div className="view-switch" role="group" aria-label="Card size">
      {(["compact", "full"] as const).map((v) => (
        <button key={v} type="button" className="view-opt" aria-pressed={view === v} onClick={() => onChange(v)}>
          {v === "compact" ? "Compact" : "Full"}
        </button>
      ))}
    </div>
  );
}
