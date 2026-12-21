import type { ReactNode } from "react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Columns } from "../core/columns";
import type { Playbook } from "../core/schema";
import { highlight } from "../core/pick";
import { displayOrder, keepOrder } from "../core/route";
import { neighbours, trace } from "../core/trace";
import type { CardView } from "../ui/cardView";
import { PlaybookCard } from "../ui/Parts";
import { frameRoute, restingBox, slideCards, type Spot } from "./gather";
import { curve, type Curve } from "./links";

// The editor reuses this chart and passes the optional props; the site passes none of them.
export type ChartExtras = {
  /** Button placed in a card's head (Edit). */
  cardAction?: (cardId: string) => ReactNode;
  /** Enter or double-click on a card. */
  onOpen?: (cardId: string) => void;
  /** Column heading extra ("+ Add"); `key` is the key in `columns`. */
  columnAction?: (key: keyof Columns) => ReactNode;
  /** A card whose path is lit from outside (the board being built). */
  lit?: string | null;
  /** Show every starting condition, not only picked ones. */
  allConditions?: boolean;
  /** Flag badge per card id (the editor's "Needs attention"). */
  badges?: Map<string, "must" | "look">;
  /** Linking mode: a click picks the card (unless faded) instead of tracing it. */
  linking?: {
    faded: Set<string>;
    onPick: (cardId: string) => void;
    /** The card being linked: only its own links light up. */
    from?: string;
  };
  /** A click on a visible line; gets the link's index in playbook.links. */
  onRemoveLink?: (index: number) => void;
  /** Compact (default) or Full cards. */
  view?: CardView;
  /** Cards stay where they are (a sheet is open): a trace still dims, but nothing moves. */
  still?: boolean;
};

// Things on a card that handle their own click or Enter: its buttons (but not the title that traces) and tooltip targets.
const OWN_CLICK = "button:not(.card-trace), .tip-target";

export function Chart({
  columns,
  playbook,
  picks = [],
  onPick = () => {},
  onDetails,
  cardAction,
  onOpen,
  columnAction,
  lit,
  allConditions,
  badges,
  linking,
  onRemoveLink,
  view = "compact",
  still = false,
}: {
  columns: Columns;
  playbook: Playbook;
  picks?: string[];
  onPick?: (ref: string) => void;
  onDetails?: (id: string, opener: HTMLElement) => void;
} & ChartExtras) {
  const chart = useRef<HTMLDivElement>(null);
  const [picked, setFocus] = useState<string | null>(null);
  const from = linking?.from;
  const focus = from ? null : (lit ?? picked);
  const [curves, setCurves] = useState<Array<Curve | null>>([]);
  // The route comes together: traced or picked cards first. While linking or with a sheet open
  // the cards keep the order they had, so nothing moves under the pointer between clicks.
  const hold = still || !!linking;
  const shown = useRef<Columns | null>(null);
  const ordered = hold && shown.current ? keepOrder(columns, shown.current) : displayOrder(columns, playbook, picks, focus);
  shown.current = ordered;
  const path = from ? neighbours(playbook, from) : focus ? trace(playbook, focus) : null;
  const hl = highlight(playbook, picks, focus);
  // The Starting condition column shows only picked conditions, plus dashed ones on a traced path.
  const visible = new Set([...hl.shownConditions, ...hl.ghosts]);
  const shownKey = [...visible].join("|");
  const rows = (Object.entries(ordered) as Array<[keyof Columns, Columns[keyof Columns]]>).map(([key, col]) => {
    const cards = col === ordered.startingConditions && !allConditions ? col.cards.filter((c) => visible.has(c.id)) : col.cards;
    return { key, col, cards };
  });
  const orderKey = rows.map((r) => r.cards.map((c) => c.id).join(",")).join("|");
  const here = useRef(new Map<string, Spot>()); // where each card rests, as of the last measure
  const focused = useRef<Element | null>(null);
  focused.current = chart.current?.contains(document.activeElement) ? document.activeElement : null; // before the DOM is reordered
  const placed = useRef<string | null>(null); // the trace the order was last gathered for
  const scrolled = useRef(0); // the page's scroll before the trace began
  const lastOrder = useRef(orderKey);

  useEffect(() => {
    // A sheet or tooltip that used Esc has already marked it handled: it closes, the trace stays.
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && setFocus(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const measure = useCallback(() => {
    const el = chart.current;
    if (!el) return;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    // Where each card rests once any slide is done, so a card mid-slide is measured as if it had arrived.
    const spot = new Map<string, Spot>();
    el.querySelectorAll<HTMLElement>("li[data-card]").forEach((li) => spot.set(li.dataset.card!, restingBox(li, el)));
    here.current = spot;
    const edge = (id: string, side: "right" | "left") => {
      const r = spot.get(id);
      return r && { x: side === "right" ? r.x + r.w : r.x, y: r.y + r.h / 2 };
    };
    setCurves(
      playbook.links.map((l) => {
        const a = edge(l.from, "right");
        const b = edge(l.to, "left");
        return a && b ? curve(a, b, gap) : null;
      }),
    );
  }, [playbook, shownKey, view, orderKey]);

  // New order: put focus back, slide the cards from where they were (before measure replaces that), and scroll.
  useLayoutEffect(() => {
    const el = chart.current!;
    const was = focused.current;
    if (was instanceof HTMLElement && was.isConnected && document.activeElement !== was) was.focus({ preventScroll: true });
    if (lastOrder.current !== orderKey) slideCards(el, here.current);
    lastOrder.current = orderKey;
    if (hold || placed.current === picked) return;
    if (picked && !placed.current) scrolled.current = scrollY;
    if (picked) frameRoute(el, picked);
    else scrollTo({ top: scrolled.current, behavior: "instant" });
    placed.current = picked;
  }, [orderKey, hold, picked]);
  useLayoutEffect(measure, [measure]);
  useEffect(() => {
    const ro = new ResizeObserver(measure);
    ro.observe(chart.current!);
    // A card can change height (wrapping, a late image) without the chart's own box changing.
    chart.current!.querySelectorAll("[data-card]").forEach((c) => ro.observe(c, { box: "border-box" }));
    document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [measure]);

  const toggle = (id: string) => setFocus((f) => (f === id ? null : id));
  // The card the last single click landed on. A double-click's second click can land on another card
  // (the first one moved the cards), so a double-click opens the card the first click traced.
  const clicked = useRef<{ id: string; at: number } | null>(null);

  return (
    <div
      className="chart"
      data-view={view}
      ref={chart}
      onClick={(e) => e.target === e.currentTarget && e.detail < 2 && setFocus(null)}
      onDoubleClick={
        onOpen &&
        ((e) => {
          const last = clicked.current;
          const id = last && e.timeStamp - last.at < 800 ? last.id : (e.target as Element).closest<HTMLElement>("[data-card]")?.dataset.card;
          if (id) onOpen(id);
        })
      }
    >
      <svg className="links" aria-hidden="true">
        {playbook.links.map((l, i) => {
          const c = curves[i];
          if (!c) return null;
          const on = path?.links.has(i);
          const state = path ? (on ? "on" : "off") : "rest";
          return (
            <g key={i} data-state={state}>
              <path d={c.d} className="link" />
              {onRemoveLink && state !== "off" && (
                <path d={c.d} className="link-hit" onClick={() => onRemoveLink(i)}>
                  <title>Click to remove this link</title>
                </path>
              )}
              {l.note && <circle cx={c.note.x} cy={c.note.y} r={5} className="note-dot" />}
            </g>
          );
        })}
      </svg>
      <div className="notes" aria-hidden="true">
        {playbook.links.map((l, i) =>
          l.note && curves[i] && path?.links.has(i) ? (
            <span key={i} className="note-text" style={{ left: curves[i]!.note.x, top: curves[i]!.note.y }}>
              {l.note}
            </span>
          ) : null,
        )}
      </div>
      {rows.map(({ key, col, cards }) => {
        return (
        <section key={col.title} className="col" aria-labelledby={`h-${col.title}`}>
          <h2 id={`h-${col.title}`}>
            {col.title} <small>{cards.length}</small>
            {columnAction?.(key)}
          </h2>
          {cards.length === 0 ? (
            <p className="empty">
              {col === ordered.startingConditions
                ? "Pick what you have above, or click a card to see where its path comes from."
                : "Nothing here yet."}
            </p>
          ) : (
            <ul>
              {cards.map((card) => {
                const k = hl.counts.get(card.id) ?? 0;
                const ghost = hl.ghosts.includes(card.id);
                const look = hl.active ? (k === 0 ? "dim" : hl.n > 1 && k > 1 ? "strong" : "lit") : undefined;
                return (
                <li
                  key={card.id}
                  data-card={card.id}
                  data-ghost={ghost || undefined}
                  data-faded={linking?.faded.has(card.id) || undefined}
                  data-lit={look}
                  data-trace={path ? (card.id === (from ?? focus) ? "focus" : path.cards.has(card.id) ? "on" : from ? undefined : "off") : undefined}
                  onKeyDown={
                    onOpen &&
                    ((e) => {
                      if (e.key !== "Enter" || (e.target as Element).closest(OWN_CLICK)) return;
                      e.preventDefault();
                      onOpen(card.id);
                    })
                  }
                  onClick={(e) => {
                    // Other buttons on the card (Details) and item tooltips do their own thing and leave the trace alone.
                    // A click inside a tooltip bubbles here through React's tree but sits outside the card in the page.
                    if (!e.currentTarget.contains(e.target as Node) || (e.target as Element).closest(OWN_CLICK)) return;
                    if (linking) return linking.faded.has(card.id) || linking.onPick(card.id);
                    if (e.detail < 2) clicked.current = { id: card.id, at: e.timeStamp };
                    if (e.detail < 2) toggle(card.id); // the second click of a double-click only opens
                  }}
                >
                  <PlaybookCard view={view} card={card} traced={focus === card.id} action={cardAction?.(card.id)} {...(card.condition || !onDetails ? {} : { onDetails })} />
                  {ghost && (
                    <div className="ghost-bar">
                      <span>(not picked)</span>
                      <button type="button" className="pick-btn" onClick={() => onPick(card.condition!.id)}>
                        Pick
                      </button>
                    </div>
                  )}
                  {badges?.get(card.id) && (
                    <span className="flag-badge" data-level={badges.get(card.id)}>
                      {badges.get(card.id) === "must" ? "Must fix" : "Worth a look"}
                    </span>
                  )}
                  {hl.n > 1 && k > 0 && col === ordered.comps && <span className="k-of-n">{k} of {hl.n}</span>}
                </li>
                );
              })}
            </ul>
          )}
        </section>
        );
      })}
    </div>
  );
}
