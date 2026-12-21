import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Resolved } from "../core/resolve";

// Hover or keyboard focus shows the tip; on a phone a tap pins it and a second tap or any tap elsewhere closes it.
// The popover is portalled to <body> and fixed, because the chart's scroller would clip it.
export function Tip({ tip, children }: { tip: Resolved; children: ReactNode }) {
  const [at, setAt] = useState<DOMRect | null>(null);
  const el = useRef<HTMLSpanElement>(null);
  const touched = useRef(false);
  const id = useId();

  const open = () => el.current && setAt(el.current.getBoundingClientRect());
  const close = () => setAt(null);

  useEffect(() => {
    if (!at) return;
    const away = (e: PointerEvent) => !el.current?.contains(e.target as Node) && close();
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault(); // used up: closes the tip only, not the chart's trace
      close();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", close, true);
    };
  }, [at]);

  return (
    <span
      ref={el}
      className="tip-target"
      tabIndex={0}
      aria-describedby={at ? id : undefined}
      onPointerDown={(e) => (touched.current = e.pointerType !== "mouse")}
      onPointerEnter={(e) => e.pointerType === "mouse" && open()}
      onPointerLeave={(e) => e.pointerType === "mouse" && close()}
      onFocus={() => !touched.current && open()}
      onBlur={close}
      onClick={() => touched.current && (at ? close() : open())}
    >
      {children}
      {at && createPortal(<Popover id={id} tip={tip} at={at} />, document.body)}
    </span>
  );
}

const HALF = 140; // half the popover's max width

function Popover({ id, tip, at }: { id: string; tip: Resolved; at: DOMRect }) {
  const below = at.top < 160;
  const x = Math.min(Math.max(at.left + at.width / 2, HALF + 8), window.innerWidth - HALF - 8);
  const style = {
    left: x,
    top: below ? at.bottom + 8 : at.top - 8,
    transform: below ? "translateX(-50%)" : "translate(-50%, -100%)",
  };
  const augment = tip.description !== undefined;
  return (
    <div id={id} role="tooltip" className="tip" style={style}>
      <img className="icon" src={tip.iconUrl} width={augment ? 72 : 64} height={augment ? 72 : 64} alt="" />
      <div className="tip-body">
        <strong>{tip.name}</strong>
        {tip.gone && <span className="tip-note">left the game</span>}
        {tip.description !== undefined && <p>{tip.description}</p>}
        {tip.components && (
          <ul className="tip-parts">
            {tip.components.map((c, i) => (
              <li key={`${c.id}-${i}`}>
                {c.iconUrl && <img className="icon" src={c.iconUrl} width={36} height={36} alt="" />}
                <span>{c.name}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
