import { useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import type { Playbook, Snapshot } from "../core/schema";
import { Chart } from "../site/Chart";
import { errorMessage } from "./http";
import { addLink, cardsOf, orient, toggleLink, unlinkable } from "./linkEdit";

type Edit = { pb: Playbook; text: string; undo?: Op };
type Op = (pb: Playbook) => Edit | null;

// The chart with linking built in, no sheet needed: a card's Link button starts linking, then each
// card clicked is linked or unlinked; a click on a line removes it. Every edit is saved at once and
// can be undone. `enabled` is off while a sheet is open: the sheet then does its own linking.
export function LinkableChart({ snapshot, enabled, commit, ...chart }: ComponentProps<typeof Chart> & {
  snapshot: Snapshot;
  enabled: boolean;
  /** Saves the playbook; rejects if it could not be saved. */
  commit: (pb: Playbook) => Promise<void>;
}) {
  const { playbook, cardAction } = chart;
  const [source, setSource] = useState<string | null>(null);
  const [last, setLast] = useState<{ text: string; undo?: Op } | null>(null);
  const [queue, setQueue] = useState<Op[]>([]);
  const saving = useRef(false);

  const cards = useMemo(() => new Map(cardsOf(playbook, snapshot).map((c) => [c.id, c])), [playbook, snapshot]);
  const from = enabled && source !== null && cards.has(source) ? source : null;

  // One save at a time: each needs the revision and playbook the one before it left behind.
  useEffect(() => {
    const op = queue[0];
    if (!op || saving.current) return;
    saving.current = true;
    const run = async () => {
      try {
        const edit = op(playbook);
        if (!edit) return;
        await commit(edit.pb);
        setLast({ text: edit.text, ...(edit.undo ? { undo: edit.undo } : {}) });
      } catch (e) {
        setLast({ text: `Not saved: ${errorMessage(e)}` });
      }
    };
    void run().finally(() => {
      saving.current = false;
      setQueue((q) => q.slice(1));
    });
  }, [queue, playbook, commit]);

  // Opening a sheet ends linking.
  useEffect(() => {
    if (enabled) return;
    setSource(null);
    setLast(null);
  }, [enabled]);

  useEffect(() => {
    if (from === null && last === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      setSource(null);
      setLast(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [from, last]);

  const patch = {
    onStart: (id: string) => (setLast(null), setSource(id)),
    onCancel: () => setSource(null),
    // Dropping a cable only ever adds a link: a drop on a card that is already linked says so and changes nothing.
    onDrop: (a: string, b: string) => {
      setSource(null);
      if (playbook.links.some((l) => (l.from === a && l.to === b) || (l.from === b && l.to === a))) {
        return setLast({ text: `${cards.get(a)?.name} and ${cards.get(b)?.name} are already linked` });
      }
      toggle(a, b);
    },
  };

  const push = (op: Op) => setQueue((q) => [...q, op]);
  const toggle = (a: string, b: string) =>
    push((pb) => {
      const kinds = new Map(cardsOf(pb, snapshot).map((c) => [c.id, c.kind]));
      const r = toggleLink(pb, kinds, a, b);
      if (!r) return null;
      const { link, added } = r;
      const ends = `${cards.get(link.from)?.name} → ${cards.get(link.to)?.name}`;
      const undo: Op = (now) => {
        const have = now.links.some((l) => l.from === link.from && l.to === link.to);
        if (added) return have ? { pb: { ...now, links: now.links.filter((l) => l.from !== link.from || l.to !== link.to) }, text: `Undone: ${ends}` } : null;
        const nowKinds = new Map(cardsOf(now, snapshot).map((c) => [c.id, c.kind])); // an end may be gone by now
        return orient(now, nowKinds, link.from, link.to) ? { pb: addLink(now, link.from, link.to, link.note), text: `Restored ${ends}` } : null;
      };
      return { pb: r.pb, text: `${added ? "Linked" : "Removed"} ${ends}`, undo };
    });

  const faded = from === null ? null : unlinkable(cards.values(), from);
  const linked = new Set(playbook.links.flatMap((l) => (l.from === from ? [l.to] : l.to === from ? [l.from] : [])));
  const action = (id: string) => {
    const name = <span className="sr-only"> {cards.get(id)?.name}</span>;
    if (from === null) {
      return (
        <span className="ed-card-actions">
          <button type="button" className="ed-btn" onClick={() => (setLast(null), setSource(id))}>Link{name}</button>
          {cardAction?.(id)}
        </span>
      );
    }
    if (id === from) return <button type="button" className="ed-btn ed-primary ed-edit" onClick={() => setSource(null)}>Done</button>;
    if (faded?.has(id)) return null;
    return (
      <button type="button" className="ed-btn ed-edit" onClick={() => toggle(from, id)}>
        {linked.has(id) ? "Unlink" : "+ Link"}{name}
      </button>
    );
  };

  // One tree whether or not a sheet is open, so the chart keeps its trace (and its order) across it.
  const { onOpen, ...rest } = chart;
  return (
    <>
      <Chart
        {...(!enabled
          ? { ...chart, still: true }
          : {
              ...rest,
              ...(from === null && onOpen ? { onOpen } : {}),
              ...(from !== null && faded ? { linking: { from, faded, onPick: (id: string) => id !== from && toggle(from, id) } } : {}),
              cardAction: action,
              patch,
              onRemoveLink: (i: number) => {
                const l = playbook.links[i];
                if (l) toggle(l.from, l.to);
              },
            })}
      />
      {enabled && (
        <div className="ed-linkbar" data-open={from !== null || last !== null || undefined}>
          <span role="status">
            {from !== null && <>Linking <b>{cards.get(from)?.name}</b>: drop the cable on a card, or click cards to link or unlink. </>}
            {last?.text}
          </span>
          {last?.undo && (
            <button type="button" className="ed-btn" onClick={() => push(last.undo!)}>Undo</button>
          )}
          {(from !== null || last !== null) && (
            <button type="button" className="ed-btn" onClick={() => (setSource(null), setLast(null))}>
              {from !== null ? "Done" : "Dismiss"} <kbd>Esc</kbd>
            </button>
          )}
        </div>
      )}
    </>
  );
}
