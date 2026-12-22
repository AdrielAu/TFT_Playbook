import type { CSSProperties, PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { categories, type Card, type Columns } from "../core/columns";
import type { Playbook } from "../core/schema";
import { keepOrder } from "../core/route";
import { neighbours, trace } from "../core/trace";
import type { CardView } from "../ui/cardView";
import { PlaybookCard } from "../ui/Parts";
import { openTarget, tracesClick, type Click } from "./clicks";
import { restingBox, slideCards, type Spot } from "./gather";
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
  /** The traced card, or null (the site's readout). */
  onTrace?: (cardId: string | null) => void;
  /** Sockets become handles: drag a cable from one card to another. A press without a drag only starts. */
  patch?: { onStart: (cardId: string) => void; onDrop: (from: string, to: string) => void; onCancel: () => void };
};

// Things on a card that handle their own click or Enter: its buttons (but not the title that traces) and tooltip targets.
const OWN_CLICK = "button:not(.card-trace), .tip-target, .jack";

// Anything that is not blank space: a click elsewhere on the page clears the trace.
const NOT_BLANK = "li[data-card], button, a, input, select, textarea, label, summary, details, aside, dialog, .link-hit, [role='tooltip']";

const CABLES = 6; // --cable-0 to --cable-5 in tokens.css
const LOAD_MS = 1500; // longer than the last cable's run-in
const DRAG_PX = 6; // less than this is a press on the socket, not a drag

export function Chart({
  columns,
  playbook,
  onDetails,
  cardAction,
  onOpen,
  columnAction,
  lit,
  badges,
  linking,
  onRemoveLink,
  view = "compact",
  still = false,
  onTrace,
  patch,
}: {
  columns: Columns;
  playbook: Playbook;
  onDetails?: (id: string, opener: HTMLElement) => void;
} & ChartExtras) {
  const chart = useRef<HTMLDivElement>(null);
  const [tracedId, setFocus] = useState<string | null>(null);
  // A traced card that was deleted (the editor) is no trace: nothing may stay dimmed on a card that is gone.
  const picked = tracedId && Object.values(columns).some((c) => c.cards.some((x) => x.id === tracedId)) ? tracedId : null;
  useEffect(() => {
    if (tracedId && !picked) setFocus(null);
  }, [tracedId, picked]);
  useEffect(() => onTrace?.(picked), [picked, onTrace]);
  const from = linking?.from;
  const focus = from ? null : (lit ?? picked);
  const [curves, setCurves] = useState<Array<Curve | null>>([]);
  // A trace never moves a card. While linking or with a sheet open
  // the cards keep the order they had, so nothing moves under the pointer between clicks.
  const hold = still || !!linking;
  const onScreen = useRef<Columns | null>(null); // the order of the last commit, which a held chart keeps
  const ordered = hold && onScreen.current ? keepOrder(columns, onScreen.current) : columns;
  const path = from ? neighbours(playbook, from) : focus ? trace(playbook, focus) : null;
  const rows = Object.entries(ordered) as Array<[keyof Columns, Columns[keyof Columns]]>;
  const orderKey = rows.map(([, col]) => col.cards.map((c) => c.id).join(",")).join("|");
  const resting = useRef(new Map<string, Spot>()); // where each card rests, as of the last measure
  // What has focus now, before this render's DOM change moves it. Read here and used by this render's own effect,
  // so a render that React discards or runs twice leaves nothing behind.
  const active = typeof document === "undefined" ? null : document.activeElement;
  const hadFocus = active && chart.current?.contains(active) ? active : null;
  const lastOrder = useRef(orderKey);

  useEffect(() => {
    // A sheet or tooltip that used Esc has already marked it handled: it closes, the trace stays.
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && setFocus(null);
    const onClick = (e: MouseEvent) => e.detail < 2 && !(e.target as Element).closest(NOT_BLANK) && setFocus(null);
    window.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
    };
  }, []);

  // The first cables run in column by column (site.css); a cable added after that must not wait its turn.
  useEffect(() => {
    const t = setTimeout(() => chart.current?.setAttribute("data-live", ""), LOAD_MS);
    return () => clearTimeout(t);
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
  }, [playbook, view, orderKey]);

  useLayoutEffect(() => {
    onScreen.current = ordered;
  });

  // New order: put focus back, and slide the cards from where they were (before measure replaces that).
  useLayoutEffect(() => {
    const el = chart.current!;
    if (hadFocus instanceof HTMLElement && hadFocus.isConnected && document.activeElement !== hadFocus) hadFocus.focus({ preventScroll: true });
    if (lastOrder.current !== orderKey) slideCards(el, resting.current);
    lastOrder.current = orderKey;
  }, [orderKey]);
  useLayoutEffect(measure, [measure]);
  useEffect(() => {
    const ro = new ResizeObserver(measure);
    ro.observe(chart.current!);
    // A card can change height (wrapping, a late image) without the chart's own box changing.
    chart.current!.querySelectorAll("[data-card]").forEach((c) => ro.observe(c, { box: "border-box" }));
    document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [measure]);

  // Every cable out of a card has that card's colour, so neighbours in a column never share one.
  const at = new Map(rows.flatMap(([, col], c) => col.cards.map((x, i) => [x.id, { column: c, cable: `var(--cable-${i % CABLES})` }] as const)));
  const outs = new Set(playbook.links.map((l) => l.from));
  const ins = new Set(playbook.links.map((l) => l.to));

  // Pointing at a card brightens its own cables. Set on the elements directly: it is only a look, and a render per hover would redo every card.
  const hot = (id: string, on: boolean) =>
    chart.current?.querySelectorAll<SVGGElement>(".links g[data-from]").forEach((g) => {
      if (g.dataset.from === id || g.dataset.to === id) g.toggleAttribute("data-hot", on);
    });

  // A cable being dragged from a socket. Its shape follows the pointer without a render per move.
  const [loose, setLoose] = useState<{ id: string; side: "in" | "out"; x: number; y: number } | null>(null);
  const looseEnd = useRef<SVGGElement>(null);
  const patching = useRef(patch);
  useEffect(() => void (patching.current = patch));
  useEffect(() => {
    if (!loose) return;
    const el = chart.current!;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    let over: HTMLElement | null = null;
    let dragged = false;
    const hover = (li: HTMLElement | null) => {
      over?.removeAttribute("data-drop");
      over = li;
      li?.setAttribute("data-drop", "");
    };
    const move = (e: PointerEvent) => {
      const r = resting.current.get(loose.id);
      if (!r) return;
      dragged ||= Math.hypot(e.clientX - loose.x, e.clientY - loose.y) > DRAG_PX;
      if (!dragged) return;
      const box = el.getBoundingClientRect();
      const plug = { x: e.clientX - box.left, y: e.clientY - box.top };
      const socket = { x: loose.side === "out" ? r.x + r.w : r.x, y: r.y + r.h / 2 };
      const { d } = loose.side === "out" ? curve(socket, plug, gap) : curve(plug, socket, gap);
      looseEnd.current?.querySelectorAll("path").forEach((p) => p.setAttribute("d", d));
      looseEnd.current?.querySelector("circle")?.setAttribute("transform", `translate(${plug.x} ${plug.y})`);
      looseEnd.current?.removeAttribute("visibility");
      const li = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("li[data-card]") ?? null;
      hover(li && li.dataset.card !== loose.id && li.dataset.faded === undefined ? li : null);
    };
    const end = (e: PointerEvent) => {
      const to = over?.dataset.card;
      if (e.type === "pointerup" && !dragged) patching.current?.onStart(loose.id);
      else if (e.type === "pointerup" && to) patching.current?.onDrop(loose.id, to);
      else patching.current?.onCancel();
      setLoose(null);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      patching.current?.onCancel();
      setLoose(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    window.addEventListener("keydown", esc, true);
    return () => {
      hover(null);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("keydown", esc, true);
    };
  }, [loose]);
  const grab = (id: string, side: "in" | "out") =>
    patch &&
    ((e: ReactPointerEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      patch.onStart(id);
      setLoose({ id, side, x: e.clientX, y: e.clientY });
    });
  const jack = (id: string, side: "in" | "out") => {
    const can = side === "out" ? at.get(id)!.column < rows.length - 1 : at.get(id)!.column > 0;
    if (!(patch ? can : (side === "out" ? outs : ins).has(id))) return null;
    return (
      <span
        className="jack"
        data-side={side}
        data-plugged={(side === "out" ? outs : ins).has(id) || undefined}
        data-grab={patch ? "" : undefined}
        aria-hidden="true"
        onPointerDown={grab(id, side)}
      />
    );
  };

  const toggle = (id: string) => setFocus((f) => (f === id ? null : id));
  // The card the last click that traced landed on: a double-click opens that card.
  const clicked = useRef<Click | null>(null);

  const item = (card: Card) => (
    <li
      key={card.id}
      data-card={card.id}
      style={{ "--cable": at.get(card.id)!.cable } as CSSProperties}
      onPointerEnter={(e) => e.pointerType === "mouse" && hot(card.id, true)}
      onPointerLeave={() => hot(card.id, false)}
      data-faded={linking?.faded.has(card.id) || undefined}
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
        toggle(card.id);
      }}
    >
      <PlaybookCard
        view={view}
        card={card}
        traced={focus === card.id}
        action={cardAction?.(card.id)}
        {...(card.condition || !onDetails ? {} : { onDetails })}
      />
      {jack(card.id, "in")}
      {jack(card.id, "out")}
      {badges?.get(card.id) && (
        <span className="flag-badge" data-level={badges.get(card.id)}>
          {badges.get(card.id) === "must" ? "Must fix" : "Worth a look"}
        </span>
      )}
    </li>
  );

  return (
    <div
      className="chart"
      data-view={view}
      data-linking={linking ? "" : undefined}
      data-patching={loose ? "" : undefined}
      ref={chart}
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
            <g
              key={`${l.from}>${l.to}`}
              data-state={state}
              data-from={l.from}
              data-to={l.to}
              style={{ "--cable": at.get(l.from)?.cable, "--column": at.get(l.from)?.column } as CSSProperties}
            >
              <path d={c.d} className="cable-shade" />
              <path d={c.d} className="link" pathLength={1} />
              <path d={c.d} className="cable-shine" />
              {on && <path key={focus ?? from} d={c.d} className="signal" pathLength={1} />}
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
      <div className="link-notes" aria-hidden="true">
        {playbook.links.map((l, i) =>
          l.note && curves[i] && path?.links.has(i) ? (
            <span key={i} className="note-text" style={{ left: curves[i]!.note.x, top: curves[i]!.note.y }}>
              {l.note}
            </span>
          ) : null,
        )}
      </div>
      {rows.map(([key, col]) => (
        <section key={col.title} className="col" aria-labelledby={`h-${key}`}>
          <h2 id={`h-${key}`}>
            {col.title} <small>{col.cards.length}</small>
            {columnAction?.(key)}
          </h2>
          {col.cards.length === 0 ? (
            <p className="empty">Nothing here yet.</p>
          ) : key === "startingConditions" ? (
            categories.map(({ kind, label }) => {
              const cards = col.cards.filter((c) => c.category === kind);
              return (
                cards.length > 0 && (
                  <div key={kind} className="cond-group">
                    <h3 id={`h-${kind}`}>
                      {label} <small>{cards.length}</small>
                    </h3>
                    <ul aria-labelledby={`h-${kind}`}>{cards.map(item)}</ul>
                  </div>
                )
              );
            })
          ) : (
            <ul>{col.cards.map(item)}</ul>
          )}
        </section>
      ))}
      {loose && (
        <svg className="links loose-layer" aria-hidden="true">
          <g ref={looseEnd} className="loose" visibility="hidden" style={{ "--cable": at.get(loose.id)?.cable } as CSSProperties}>
            <path className="cable-shade" />
            <path className="link" />
            <path className="cable-shine" />
            <circle r={8} className="plug" />
          </g>
        </svg>
      )}
    </div>
  );
}
