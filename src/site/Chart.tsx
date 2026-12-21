import type { ReactNode } from "react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Columns } from "../core/columns";
import type { Playbook } from "../core/schema";
import { highlight } from "../core/pick";
import { displayOrder, keepOrder } from "../core/route";
import { neighbours, trace } from "../core/trace";
import type { CardView } from "../ui/cardView";
import { PlaybookCard } from "../ui/Parts";
import { openTarget, tracesClick, type Click } from "./clicks";
import { restingBox, slideCards, type Spot } from "./gather";
import { curve, type Curve } from "./links";
import { rememberScroll, type ScrollMemory } from "./scrollPlan";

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
  /** Cards stay where they are (a sheet is open). */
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
  // The traced card, and the card whose starting conditions the first column shows. They differ when a condition
  // is clicked during a trace: the other conditions stay, so the clicked one does not move.
  const [traced, setFocus] = useState<{ id: string; conditionsOf: string } | null>(null);
  const tracedId = traced?.id ?? null;
  // A traced card that was deleted (the editor) is no trace: nothing may stay dimmed on a card that is gone.
  const picked = tracedId && Object.values(columns).some((c) => c.cards.some((x) => x.id === tracedId)) ? tracedId : null;
  useEffect(() => {
    if (tracedId && !picked) setFocus(null);
  }, [tracedId, picked]);
  const from = linking?.from;
  const focus = from ? null : (lit ?? picked);
  const [curves, setCurves] = useState<Array<Curve | null>>([]);
  // Picked cards come first; a trace never moves a card. While linking or with a sheet open
  // the cards keep the order they had, so nothing moves under the pointer between clicks.
  const hold = still || !!linking;
  const onScreen = useRef<Columns | null>(null); // the order of the last commit, which a held chart keeps
  const ordered = hold && onScreen.current ? keepOrder(columns, onScreen.current) : displayOrder(columns, playbook, picks);
  const path = from ? neighbours(playbook, from) : focus ? trace(playbook, focus) : null;
  const hl = highlight(playbook, picks, focus && (lit ?? traced?.conditionsOf));
  // The Starting condition column shows only picked conditions, plus dashed ones on a traced path.
  const visible = new Set([...hl.shownConditions, ...hl.ghosts, ...(focus ? [focus] : [])]);
  const shownKey = [...visible].join("|");
  const rows = (Object.entries(ordered) as Array<[keyof Columns, Columns[keyof Columns]]>).map(([key, col]) => {
    const cards = col === ordered.startingConditions && !allConditions ? col.cards.filter((c) => visible.has(c.id)) : col.cards;
    return { key, col, cards };
  });
  const orderKey = rows.map((r) => r.cards.map((c) => c.id).join(",")).join("|");
  const resting = useRef(new Map<string, Spot>()); // where each card rests, as of the last measure
  // What has focus now, before this render's DOM change moves it. Read here and used by this render's own effect,
  // so a render that React discards or runs twice leaves nothing behind.
  const active = typeof document === "undefined" ? null : document.activeElement;
  const hadFocus = active && chart.current?.contains(active) ? active : null;
  const scrollMemory = useRef<ScrollMemory>({ picking: false, origin: null });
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
    resting.current = spot;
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

  useLayoutEffect(() => {
    onScreen.current = ordered;
  });

  // New order: put focus back, slide the cards from where they were (before measure replaces that), and scroll.
  const picking = picks.length > 0;
  useLayoutEffect(() => {
    const el = chart.current!;
    if (hadFocus instanceof HTMLElement && hadFocus.isConnected && document.activeElement !== hadFocus) hadFocus.focus({ preventScroll: true });
    if (lastOrder.current !== orderKey) slideCards(el, resting.current);
    lastOrder.current = orderKey;
    if (hold) return;
    const now = { picking, scroll: scrollY, chartTop: el.getBoundingClientRect().top + scrollY };
    const { memory, to } = rememberScroll(scrollMemory.current, now);
    scrollMemory.current = memory;
    if (to !== null) scrollTo({ top: to, behavior: "instant" });
  }, [orderKey, hold, picking]);
  useLayoutEffect(measure, [measure]);
  useEffect(() => {
    const ro = new ResizeObserver(measure);
    ro.observe(chart.current!);
    // A card can change height (wrapping, a late image) without the chart's own box changing.
    chart.current!.querySelectorAll("[data-card]").forEach((c) => ro.observe(c, { box: "border-box" }));
    document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [measure]);

  const toggle = (id: string, isCondition: boolean) =>
    setFocus((f) => (f?.id === id ? null : { id, conditionsOf: isCondition && f ? f.conditionsOf : id }));
  // The card the last click that traced landed on: a double-click opens that card.
  const clicked = useRef<Click | null>(null);

  return (
    <div
      className="chart"
      data-view={view}
      ref={chart}
      onClick={(e) => e.target === e.currentTarget && e.detail < 2 && setFocus(null)}
      onDoubleClick={
        onOpen &&
        ((e) => {
          const t = e.target as Element;
          const id = openTarget(clicked.current, { at: e.timeStamp, x: e.clientX, y: e.clientY }, { card: t.closest<HTMLElement>("[data-card]")?.dataset.card, own: !!t.closest(OWN_CLICK) });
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
                const ghost = !allConditions && !!card.condition && !hl.shownConditions.includes(card.id); // a dashed card needs a picker; the editor has no picks
                const pickRow = ghost && (
                  <>
                    <span className="ghost-note">(not picked)</span>
                    <button type="button" className="pick-btn" onClick={() => onPick(card.condition!.id)}>
                      Pick
                    </button>
                  </>
                );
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
                    const click = { id: card.id, at: e.timeStamp, x: e.clientX, y: e.clientY };
                    if (!tracesClick(clicked.current, { ...click, detail: e.detail }, !!onOpen)) return; // the second click of a double-click only opens
                    clicked.current = click;
                    toggle(card.id, !!card.condition);
                  }}
                >
                  <PlaybookCard view={view} card={card} traced={focus === card.id} action={
                      view === "compact" && pickRow ? (
                        <>
                          {pickRow}
                          {cardAction?.(card.id)}
                        </>
                      ) : (
                        cardAction?.(card.id)
                      )
                    }
                    {...(card.condition || !onDetails ? {} : { onDetails })} />
                  {view === "full" && pickRow && <div className="ghost-bar">{pickRow}</div>}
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
