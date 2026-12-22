import { useEffect, useLayoutEffect, useRef } from "react";
import type { Details } from "../core/details";
import { DetailsView } from "../ui/DetailsView";

// Side sheet on desktop, bottom sheet on a phone (CSS). Not modal: the chart behind it keeps its trace.
export function DetailsSheet({ details, onClose, onOpenCard, onPickCard }: {
  details: Details;
  onClose: () => void;
  onOpenCard: (id: string) => void;
  /** A card in the chart was clicked while the sheet is open. */
  onPickCard: (id: string) => void;
}) {
  const close = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLElement>(null);
  // Opening scrolls the chart sideways to uncover the card, so closing puts it back where it was.
  useLayoutEffect(() => {
    const scroller = document.querySelector<HTMLElement>(".scroller");
    const left = scroller?.scrollLeft ?? 0;
    return () => scroller?.scrollTo({ left, behavior: "instant" });
  }, []);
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
  useEffect(() => {
    // A click on blank space closes the sheet, and the chart clears its trace on the same click. A click on
    // a card moves the sheet to it (the card still traces). Other controls keep their own click.
    let startedInside = false; // a text selection dragged out of the sheet is not a click outside it
    const down = (e: PointerEvent) => (startedInside = sheet.current!.contains(e.target as Node));
    const click = (e: MouseEvent) => {
      const at = e.target as Element;
      if (sheet.current!.contains(at)) return;
      if (startedInside) return e.stopPropagation();
      if (at.closest("button:not(.card-trace), a")) return;
      const card = at.closest<HTMLElement>("li[data-card]");
      if (card) {
        const tapOnIcon = (e as PointerEvent).pointerType === "touch" && at.closest(".tip-target"); // shows the icon's tooltip
        if (!tapOnIcon) onPickCard(card.dataset.card!);
        return;
      }
      onClose();
    };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("click", click, true);
    return () => {
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("click", click, true);
    };
  }, [onClose, onPickCard]);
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
