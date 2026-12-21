import { useState } from "react";
import "./ui.css";
import { readCardView, saveCardView } from "./viewStore";

export type CardView = "compact" | "full";

export function useCardView(): [CardView, (v: CardView) => void] {
  const [view, setView] = useState<CardView>(readCardView);
  return [
    view,
    (v) => {
      setView(v);
      saveCardView(v);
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
