import { useEffect, useMemo, useRef, useState } from "react";
import type { Playbook, Snapshot } from "../core/schema";
import { addLink, candidates, cardsOf, matches, orient, removeLink, setNote } from "./linkEdit";

// Links of one card: type a board name or unit (or click a card in the chart) to link it, then
// optionally add a note. Works on a board or a starting condition; used by the board Links step
// and the L sheet. Which end is "from" follows the column order, so the user never picks a direction.
export function LinkPanel({ pb, snapshot, cardId, editPb }: {
  pb: Playbook;
  snapshot: Snapshot;
  cardId: string;
  editPb: (f: (pb: Playbook) => Playbook) => void;
}) {
  const [query, setQuery] = useState("");
  const find = useRef<HTMLInputElement>(null);
  const notes = useRef(new Map<number, HTMLInputElement>());
  const cards = useMemo(() => cardsOf(pb, snapshot), [pb, snapshot]);
  const name = (id: string) => cards.find((c) => c.id === id)?.name ?? id;
  const options = candidates(pb, snapshot, cardId).filter((c) => matches(c, query));
  const mine = pb.links.flatMap((l, i) => (l.from === cardId || l.to === cardId ? [{ l, i }] : []));

  // A new link (typed or clicked in the chart) sends focus to its note.
  const count = useRef(pb.links.length);
  useEffect(() => {
    if (pb.links.length > count.current) notes.current.get(pb.links.length - 1)?.focus();
    count.current = pb.links.length;
  }, [pb.links.length]);

  const link = (other: string) => {
    const kinds = new Map(cards.map((c) => [c.id, c.kind]));
    const o = orient(pb, kinds, cardId, other);
    if (o) editPb((p) => addLink(p, o.from, o.to));
    setQuery("");
  };

  return (
    <>
      <p className="ed-help">
        Type a board name or a unit and press Enter, or click a card in the chart. Clicking a linked card or its line removes the link. Links run left to right; cards that can't be linked fade.
      </p>
      <label className="ed-label">
        Link to
        <input
          ref={find}
          className="ed-input"
          value={query}
          autoFocus
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (options[0] && query.trim()) link(options[0].id);
          }}
        />
      </label>
      <ul className="ed-tiles" aria-label="Link targets">
        {options.slice(0, 40).map((c) => (
          <li key={c.id}>
            <button type="button" className="ed-tile" onMouseDown={(e) => e.preventDefault()} onClick={() => link(c.id)}>
              <span>{c.name}</span>
              <small>{c.kind === "starting" ? "starting condition" : c.kind}{c.likely ? " · likely" : ""}</small>
            </button>
          </li>
        ))}
        {options.length === 0 && <li className="ed-none">Nothing to link.</li>}
      </ul>
      <ul className="ed-links" aria-label="Links on this card">
        {mine.map(({ l, i }) => (
          <li key={`${l.from}>${l.to}`}>
            <span className="ed-link-ends">
              {l.from === cardId ? <>to <b>{name(l.to)}</b></> : <>from <b>{name(l.from)}</b></>}
            </span>
            <input
              ref={(el) => void (el ? notes.current.set(i, el) : notes.current.delete(i))}
              className="ed-input"
              aria-label={`Note for the link ${name(l.from)} to ${name(l.to)}`}
              placeholder="Note (optional)"
              value={l.note ?? ""}
              onChange={(e) => editPb((p) => setNote(p, i, e.target.value))}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), find.current?.focus())}
            />
            <button type="button" className="ed-btn" onClick={() => editPb((p) => removeLink(p, i))}>
              Remove<span className="sr-only"> link {name(l.from)} to {name(l.to)}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
