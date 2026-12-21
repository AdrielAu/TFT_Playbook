import { useEffect, useRef } from "react";
import type { Details } from "../core/details";
import { DetailsView } from "../ui/DetailsView";

// Side sheet on desktop, bottom sheet on a phone (CSS). Not modal: the chart behind it keeps its trace.
export function DetailsSheet({ details, onClose, onOpenCard }: { details: Details; onClose: () => void; onOpenCard: (id: string) => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => close.current?.focus(), []);
  useEffect(() => {
    // preventDefault tells the chart the Esc is used up, so it does not clear the trace as well.
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector('[role="tooltip"]')) return;
      e.preventDefault();
      onClose();
    };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <aside className="sheet" role="dialog" aria-label={`${details.name} details`}>
      <button ref={close} type="button" className="btn sheet-close" aria-label="Close details" onClick={onClose}>
        &times;
      </button>
      <DetailsView details={details} onOpenCard={onOpenCard} />
    </aside>
  );
}
