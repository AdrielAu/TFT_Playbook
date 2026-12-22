import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Resolved } from "../core/resolve";
import { placeTip } from "./placeTip";

// Where the pointer last really moved. Cards that move under a still pointer make the browser enter whatever is
// now under it, with no pointermove: such an enter has the position of the last move.
let lastMove: { x: number; y: number } | null = null;
if (typeof document !== "undefined") {
  document.addEventListener("pointermove", (e) => (lastMove = { x: e.clientX, y: e.clientY }), { capture: true, passive: true });
}

// Hover or keyboard focus shows the tip; on a phone a tap pins it and a second tap or any tap elsewhere closes it.
// The popover is portalled to <body> and fixed, because the chart's scroller would clip it.
export function Tip({ tip, children }: { tip: Resolved; children: ReactNode }) {
  const [at, setAt] = useState<DOMRect | null>(null);
  const el = useRef<HTMLSpanElement>(null);
  const touched = useRef(false);
  const underStill = useRef(false); // opened by cards moving under a pointer that did not
  const id = useId();

  const open = () => el.current && setAt(el.current.getBoundingClientRect());
  const close = () => setAt(null);

  useEffect(() => {
    if (!at) return;
    const away = (e: PointerEvent) => !el.current?.contains(e.target as Node) && close();
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (!underStill.current) e.preventDefault(); // used up: closes the tip only, not the chart's trace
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
      onPointerEnter={(e) => {
        if (e.pointerType !== "mouse" || e.buttons) return; // a button held is a drag passing over (a cable in the editor)
        underStill.current = lastMove?.x === e.clientX && lastMove.y === e.clientY;
        open();
      }}
      onPointerLeave={(e) => e.pointerType === "mouse" && close()}
      onFocus={() => {
        underStill.current = false;
        if (!touched.current) open();
      }}
      onBlur={close}
      onClick={() => touched.current && (at ? close() : open())}
    >
      {children}
      {at && createPortal(<Popover id={id} tip={tip} at={at} />, document.body)}
    </span>
  );
}

function Popover({ id, tip, at }: { id: string; tip: Resolved; at: DOMRect }) {
  // Placed from its real size, before paint, so a long text never runs off the screen.
  const el = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const { offsetWidth: width, offsetHeight: height } = el.current!;
    setSpot(placeTip(at, { width, height }, { width: document.documentElement.clientWidth, height: window.innerHeight }));
  }, [at, tip]);
  const augment = tip.description !== undefined;
  return (
    <div ref={el} id={id} role="tooltip" className="tip" style={spot ?? { left: 0, top: 0, visibility: "hidden" }}>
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
