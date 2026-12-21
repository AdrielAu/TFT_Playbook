import { useEffect, useMemo, useState } from "react";
import type { Playbook, Snapshot } from "../core/schema";
import { LinkPanel } from "./LinkPanel";
import { cardsOf, matches } from "./linkEdit";

// The L key: pick any card, then add, edit and remove its links. Works on a copy of the
// playbook; Save writes it, Cancel or Esc drops it.
export function LinkSheet({ pb, snapshot, card, error, setCard, editPb, onSave, onCancel }: {
  pb: Playbook;
  snapshot: Snapshot;
  card: string | null;
  error: string | null;
  setCard: (id: string | null) => void;
  editPb: (f: (pb: Playbook) => Playbook) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const [query, setQuery] = useState("");
  const cards = useMemo(() => cardsOf(pb, snapshot), [pb, snapshot]);
  const found = cards.filter((c) => matches(c, query));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <aside className="ed-sheet" aria-label="Link cards">
      <header className="ed-sheet-head">
        <h2>Link</h2>
        <button type="button" className="ed-btn" onClick={onCancel}>
          Cancel <kbd>Esc</kbd>
        </button>
      </header>
      <div className="ed-step">
        {card === null ? (
          <>
            <p className="ed-help">Which card do you want to link? Type a name or unit and press Enter, or click it in the chart.</p>
            <label className="ed-label">
              Card
              <input
                className="ed-input"
                value={query}
                autoFocus
                autoComplete="off"
                spellCheck={false}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && found[0] && (e.preventDefault(), setCard(found[0].id))}
              />
            </label>
            <ul className="ed-tiles" aria-label="Cards">
              {found.slice(0, 40).map((c) => (
                <li key={c.id}>
                  <button type="button" className="ed-tile" onClick={() => setCard(c.id)}>
                    <span>{c.name}</span>
                    <small>{c.kind === "starting" ? "starting condition" : c.kind}</small>
                  </button>
                </li>
              ))}
              {found.length === 0 && <li className="ed-none">Nothing matches.</li>}
            </ul>
          </>
        ) : (
          <>
            <p className="ed-help">
              Linking <b>{cards.find((c) => c.id === card)?.name}</b>.{" "}
              <button type="button" className="ed-btn" onClick={() => setCard(null)}>Pick another card</button>
            </p>
            <LinkPanel pb={pb} snapshot={snapshot} cardId={card} editPb={editPb} />
          </>
        )}
      </div>
      <p className="ed-error" role="alert">{error ?? ""}</p>
      <footer className="ed-sheet-foot">
        <button type="button" className="ed-btn ed-primary" onClick={onSave}>Save</button>
      </footer>
    </aside>
  );
}
