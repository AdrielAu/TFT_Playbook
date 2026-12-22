import { useEffect, useRef } from "react";
import type { Details } from "../core/details";
import { DetailsView } from "../ui/DetailsView";

// Side sheet on desktop, bottom sheet on a phone (CSS). Not modal: the chart behind it keeps its trace.
export function DetailsSheet({ details, onClose, onOpenCard }: { details: Details; onClose: () => void; onOpenCard: (id: string) => void }) {
  const close = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLElement>(null);
  // Also when a link inside the sheet opens another board: start at its top, with focus on something that still exists.
  useEffect(() => {
    sheet.current!.scrollTop = 0;
    close.current?.focus({ preventScroll: true });
    revealCard(details.id, sheet.current!);
  }, [details.id]);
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
    <aside ref={sheet} className="sheet" role="dialog" aria-label={`${details.name} details`}>
      <DetailsView
        details={details}
        onOpenCard={onOpenCard}
        close={
          <button ref={close} type="button" className="btn sheet-close" aria-label="Close details" onClick={onClose}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M3 3l10 10M13 3L3 13" />
            </svg>
          </button>
        }
      />
    </aside>
  );
}

// Scrolls the chart so the side sheet does not cover the card it describes. The bottom sheet on a phone leaves it alone.
function revealCard(id: string, sheet: HTMLElement) {
  const card = document.querySelector<HTMLElement>(`[data-card="${CSS.escape(id)}"]`);
  const scroller = card?.closest(".scroller");
  if (!card || !scroller || matchMedia("(max-width: 700px)").matches) return;
  const box = card.getBoundingClientRect();
  const view = scroller.getBoundingClientRect();
  const margin = 24;
  const right = window.innerWidth - sheet.offsetWidth - margin; // offsetWidth: its place once the slide-in is done
  const left = box.right > right ? Math.min(box.right - right, box.left - margin) : Math.min(0, box.left - margin);
  const top = box.top < view.top + 60 || box.bottom > view.bottom ? box.top - view.top - 80 : 0;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (left || top) scroller.scrollBy({ left, top, behavior: reduce ? "auto" : "smooth" });
}
