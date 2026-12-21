import { useEffect, useMemo, useState } from "react";
import { buildCatalog } from "../core/catalog";
import { conditionKind, resolve } from "../core/resolve";
import type { Playbook, Snapshot } from "../core/schema";
import { pendingSuggestions, skipSuggestion, suggestLinks } from "../core/suggest";
import { Picker } from "../ui/Picker";
import { addCondition, addLink, cardsOf } from "./linkEdit";

// The S key (pick a starting condition, then answer its suggestions) and the I key (the inbox of
// every pending suggestion). Works on a copy of the playbook; Done saves it, Cancel or Esc drops it
// except for the suggestions skipped, which stay skipped.
// `scope`: null = still picking, a condition id = that condition's suggestions, "inbox" = all of them.
export function ConditionSheet({ initial, snapshot, inbox, error, onSave, onCancel }: {
  initial: Playbook;
  snapshot: Snapshot;
  inbox: boolean;
  error: string | null;
  onSave: (pb: Playbook) => void;
  /** The skips made in this sheet, which are kept even though everything else is dropped. */
  onCancel: (skips: Playbook["skippedSuggestions"]) => void;
}) {
  const [pb, setPb] = useState(initial);
  const [scope, setScope] = useState<string | null>(inbox ? "inbox" : null);
  const [note, setNote] = useState("");
  const tabs = useMemo(() => buildCatalog(pb, snapshot).filter((t) => t.label !== "Units"), [pb, snapshot]);
  const cards = useMemo(() => cardsOf(pb, snapshot), [pb, snapshot]);
  const name = (id: string) => cards.find((c) => c.id === id);
  const queue =
    scope === "inbox"
      ? pendingSuggestions(pb, snapshot)
      : scope
        ? suggestLinks(pb.startingConditions.find((c) => c.id === scope)!, pb, snapshot).map((board) => ({ condition: scope, board }))
        : [];
  const current = queue[0];

  const yes = () => {
    if (!current) return;
    setPb(addLink(pb, current.condition, current.board, note.trim() || undefined));
    setNote("");
  };
  const no = () => current && setPb(skipSuggestion(pb, current.condition, current.board));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onCancel(pb.skippedSuggestions);
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as Element | null)?.closest("input, textarea, select")) return;
      if (e.key.toLowerCase() === "y") yes();
      if (e.key.toLowerCase() === "n") no();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const cond = current && pb.startingConditions.find((c) => c.id === current.condition);
  const icon = cond && resolve(conditionKind(cond), cond.ref, pb, snapshot).iconUrl;
  const board = current && name(current.board);

  return (
    <aside className="ed-sheet" aria-label={inbox ? "Suggestion inbox" : "Add starting condition"}>
      <header className="ed-sheet-head">
        <h2>{inbox ? "Inbox" : "Starting condition"}</h2>
        <button type="button" className="ed-btn" onClick={() => onCancel(pb.skippedSuggestions)}>
          Cancel <kbd>Esc</kbd>
        </button>
      </header>
      <div className="ed-step">
        {scope === null ? (
          <>
            <p className="ed-help">Pick an item, emblem, augment, hero augment or artifact. Its name, icon and text come from the game data.</p>
            <Picker
              tabs={tabs}
              picks={[]}
              names={(id) => ({ name: id })}
              onToggle={(ref) => {
                const added = addCondition(pb, snapshot, ref, `sc-${crypto.randomUUID().slice(0, 8)}`);
                setPb(added.pb);
                setScope(added.id);
              }}
            />
          </>
        ) : current && cond && board ? (
          <>
            <p className="ed-help">
              {queue.length === 1 ? "1 suggestion left." : `${queue.length} suggestions left.`} Link them?
            </p>
            <p className="ed-suggest" aria-live="polite">
              {icon && <img className="icon" src={icon} width={40} height={40} alt="" />}
              <span>
                <b>{name(cond.id)?.name}</b> to <b>{board.name}</b>
                <small>{board.kind}{board.units.length ? `: ${board.units.join(", ")}` : ""}</small>
              </span>
            </p>
            <label className="ed-label">
              Note (optional)
              <input
                key={`${current.condition}>${current.board}`}
                className="ed-input"
                value={note}
                autoComplete="off"
                onChange={(e) => setNote(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), yes())}
              />
            </label>
            <div className="ed-sheet-foot">
              <button type="button" className="ed-btn ed-primary" onClick={yes}>Yes, link <kbd>Y</kbd></button>
              <button type="button" className="ed-btn" onClick={no}>Skip <kbd>N</kbd></button>
            </div>
          </>
        ) : (
          <p className="ed-help" role="status">
            {inbox ? "The inbox is empty." : "No more suggestions for this condition. Link it by hand with L if you need to."}
          </p>
        )}
      </div>
      <p className="ed-error" role="alert">{error ?? ""}</p>
      <footer className="ed-sheet-foot">
        <button type="button" className="ed-btn ed-primary" onClick={() => onSave(pb)}>Done</button>
      </footer>
    </aside>
  );
}
