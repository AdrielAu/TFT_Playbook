import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildColumns } from "../core/columns";
import type { Dataset } from "../core/dataset";
import { acknowledgeBoard, dismissFlag, flags as flagsOf, type Flag } from "../core/flags";
import { parsePlaybook, type Board, type Playbook } from "../core/schema";
import { useCardView, ViewSwitch } from "../ui/cardView";
import { keepSkips } from "../core/suggest";
import { errorMessage, request } from "./http";
import { actions, commandFor, shortcutFor } from "./actions";
import { ConditionSheet } from "./ConditionSheet";
import { Attention } from "./Attention";
import { Publish } from "./Publish";
import { Refresh } from "./Refresh";
import { LinkableChart } from "./LinkableChart";
import { LinkSheet } from "./LinkSheet";
import { cardsOf, deleteCondition, removeLink, toggleLink, unlinkable } from "./linkEdit";
import { Sheet } from "./Sheet";
import {
  advance, boardOf, deleteBoard, goBack, jumpTo, mapBoard, mapPlaybook, startEdit, startNew, type Session,
} from "./session";
import { boardSteps } from "./steps";

// The server sends the revision of the files the page was built from and the sets that exist;
// the page sends the revision back with every write, so a stale page can't overwrite newer edits.
type Loaded = Dataset & { revision: string; sets: number[] };

// Which set the page edits is in the address (?set=19); without it, the newest.
const wantedSet = () => new URLSearchParams(location.search).get("set");

export function App() {
  const [data, setData] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => {
    const set = wantedSet();
    request<Loaded>(set ? `/api/data?set=${encodeURIComponent(set)}` : "/api/data").then(setData, (e) => setLoadError(errorMessage(e)));
  }, []);
  if (loadError) return <p className="ed-fatal" role="alert">Could not load the data: {loadError}</p>;
  if (!data) return <p className="ed-fatal">Loading…</p>;
  return <Editor initial={data} />;
}

function Editor({ initial }: { initial: Loaded }) {
  const { snapshot, aliases, setting, previous, sets } = initial;
  const [playbook, setPlaybook] = useState(initial.playbook);
  const [revision, setRevision] = useState(initial.revision);
  const [published, setPublished] = useState(setting.publishedSet); // changes when Publish switches the set
  const skipSaveFailed = useRef(false);

  // Writes the playbook if the files are still as this page loaded them, and keeps the new revision.
  const save = async (pb: Playbook) => {
    const res = await request<{ revision: string }>(`/api/playbook?set=${snapshot.set}`, "PUT", pb, { "if-match": revision });
    setRevision(res.revision);
  };
  const [session, setSession] = useState<Session | null>(null);
  const [linkSheet, setLinkSheet] = useState<{ pb: Playbook; card: string | null } | null>(null);
  const [condSheet, setCondSheet] = useState<{ inbox: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [confirmingCondition, setConfirmingCondition] = useState<string | null>(null);
  const [command, setCommand] = useState("");
  const [view, setView] = useCardView();
  const [status, setStatus] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const depth = useRef(0); // history entries pushed for the open sheet
  const closing = useRef(false);

  const open = (s: Session) => {
    setError(null);
    setConfirmingDelete(false);
    setSession(s);
    history.pushState({ sheet: 0 }, "");
    depth.current = 1;
  };
  const close = useCallback(() => {
    setSession(null);
    if (depth.current > 0) {
      closing.current = true;
      history.go(-depth.current);
      depth.current = 0;
    }
  }, []);

  const addBoard = useCallback(
    (kind: Board["kind"]) => open(startNew(playbook, kind, `${kind}-${crypto.randomUUID().slice(0, 8)}`)),
    [playbook],
  );
  const startLink = useCallback(() => {
    setError(null);
    setLinkSheet({ pb: playbook, card: null });
  }, [playbook]);
  const addCondition = useCallback(() => (setError(null), setCondSheet({ inbox: false })), []);
  const openInbox = useCallback(() => (setError(null), setCondSheet({ inbox: true })), []);
  const api = useMemo(() => ({ addBoard, startLink, addCondition, openInbox }), [addBoard, startLink, addCondition, openInbox]);

  // The browser's Back goes back a step (or closes the sheet from the first step).
  useEffect(() => {
    const onPop = () => {
      if (closing.current) {
        closing.current = false;
        return;
      }
      if (depth.current === 0) return;
      depth.current -= 1;
      setError(null);
      setSession((s) => (s && s.step > 0 ? goBack(s) : null));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const a = shortcutFor(e, session !== null || linkSheet !== null || condSheet !== null || refreshing);
      if (!a) return;
      e.preventDefault();
      a.run(api);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [session, linkSheet, condSheet, refreshing, api]);

  const finish = async (pb: Playbook) => {
    try {
      // Saving a board settles its Worth a look flags.
      const valid = parsePlaybook(session && !session.isNew ? acknowledgeBoard(pb, snapshot, previous, session.boardId) : pb);
      await save(valid);
      setPlaybook(valid);
      setStatus(`Saved ${new Date().toLocaleTimeString()}`);
      setLinkSheet(null);
      setCondSheet(null);
      close();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  // Cancelling the inbox or the condition sheet drops its links and conditions but keeps its skips (story 75).
  // If that save fails, the next Cancel just closes (so a stale page can still be left).
  const cancelCondSheet = async (skips: Playbook["skippedSuggestions"]) => {
    const kept = keepSkips(playbook, skips);
    if (kept === playbook || skipSaveFailed.current) {
      skipSaveFailed.current = false;
      return setCondSheet(null);
    }
    try {
      await save(kept);
      setPlaybook(kept);
      setCondSheet(null);
    } catch (e) {
      skipSaveFailed.current = true;
      setError(`${errorMessage(e)} Your skips were not kept; Cancel again to close anyway.`);
    }
  };

  const raised = useMemo(() => flagsOf(playbook, snapshot, previous), [playbook, snapshot, previous]);
  const badges = useMemo(() => {
    const m = new Map<string, Flag["level"]>();
    for (const f of raised) if (f.level === "must" || !m.has(f.target)) m.set(f.target, f.level);
    return m;
  }, [raised]);
  const dismiss = async (f: Flag) => {
    try {
      const next = dismissFlag(playbook, f);
      await save(next);
      setPlaybook(next);
    } catch (e) {
      setStatus(errorMessage(e));
    }
  };
  const jump = (target: string) => {
    const card = document.querySelector<HTMLElement>(`[data-card="${CSS.escape(target)}"]`);
    if (!card) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    card.scrollIntoView({ block: "center", inline: "center", behavior: reduce ? "auto" : "smooth" });
    card.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
  };

  const onDelete = () => {
    if (!session) return;
    if (!confirmingDelete) return setConfirmingDelete(true);
    void finish(deleteBoard(session.pb, session.boardId));
  };

  // Links edited straight on the chart: saved at once, no sheet.
  const saveLinks = async (pb: Playbook) => {
    const valid = parsePlaybook(pb);
    await save(valid);
    setPlaybook(valid);
    setStatus(`Saved ${new Date().toLocaleTimeString()}`);
  };

  // A starting condition has no sheet to edit it in, so it is deleted from its card (two clicks).
  const onDeleteCondition = async (id: string) => {
    if (confirmingCondition !== id) return setConfirmingCondition(id);
    setConfirmingCondition(null);
    try {
      const next = deleteCondition(playbook, id);
      await save(next);
      setPlaybook(next);
      setStatus(`Saved ${new Date().toLocaleTimeString()}`);
    } catch (e) {
      setStatus(errorMessage(e));
    }
  };

  const onNext = () =>
    setSession((s) => {
      if (!s) return s;
      history.pushState({ sheet: s.step + 1 }, "");
      depth.current += 1;
      return advance(s, boardSteps(boardOf(s).kind), snapshot);
    });

  // A click on a step's name. The browser history keeps one entry per step, so its Back still works.
  const onStep = (step: number) => {
    if (!session) return;
    const next = jumpTo(session, step, boardSteps(boardOf(session).kind), snapshot);
    const moved = next.step - session.step;
    if (moved === 0) return;
    setError(null);
    setSession(next);
    for (let i = 1; i <= moved; i++) history.pushState({ sheet: session.step + i }, "");
    if (moved < 0) {
      closing.current = true; // the popstate this causes is not a Back click
      history.go(moved);
    }
    depth.current += moved;
  };

  // Keep the board being built in view: its column may be scrolled off beside the sheet.
  const unitCount = session ? boardOf(session).units.length : 0;
  const building = session?.boardId;
  useEffect(() => {
    if (!building || unitCount === 0) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.querySelector(`[data-card="${CSS.escape(building)}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduce ? "auto" : "smooth" });
  }, [building, unitCount]);

  const shown = session ? session.pb : (linkSheet?.pb ?? playbook);
  const busy = session !== null || linkSheet !== null || condSheet !== null;
  // Linking mode: the board's Links step, or the L sheet once a card is chosen.
  const linkCard = session ? (boardSteps(boardOf(session).kind)[session.step]?.id === "links" ? session.boardId : null) : linkSheet?.card ?? null;
  const editLinks = (f: (pb: Playbook) => Playbook) =>
    session ? setSession((s) => s && mapPlaybook(s, f)) : setLinkSheet((l) => l && { ...l, pb: f(l.pb) });
  const linking = linkCard
    ? (() => {
        const cards = cardsOf(shown, snapshot);
        const kinds = new Map(cards.map((c) => [c.id, c.kind]));
        return {
          from: linkCard,
          faded: unlinkable(cards, linkCard),
          onPick: (id: string) => editLinks((p) => toggleLink(p, kinds, linkCard, id)?.pb ?? p),
        };
      })()
    : linkSheet && linkSheet.card === null
      ? { faded: new Set<string>(), onPick: (id: string) => setLinkSheet((l) => l && { ...l, card: id }) }
      : undefined;
  const columns = buildColumns(shown, snapshot);
  const editing = (id: string) => !busy && playbook.boards.some((b) => b.id === id) && open(startEdit(playbook, id));
  const boardColumn = (key: string) => ({ openers: "opener", transitions: "transition", comps: "comp" })[key] as Board["kind"] | undefined;

  return (
    <div className="ed frame" data-sheet={session ? "open" : "closed"}>
      <header className="site-head ed-head">
        <h1>
          TFT Playbook <span>editor</span>
        </h1>
        <span className="patch">
          Set {snapshot.set}{snapshot.set !== published && ` (not live; site shows set ${published})`} · Patch {snapshot.patch}
        </span>
        {sets.length > 1 && (
          <label className="ed-set">
            Editing set{" "}
            <select
              className="ed-input"
              value={snapshot.set}
              disabled={busy || refreshing}
              onChange={(e) => location.assign(`${location.pathname}?set=${e.target.value}`)}
            >
              {sets.map((n) => (
                <option key={n} value={n}>
                  {n}{n === published ? " (live)" : ""}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="ed-file">
          <span className="ed-status ed-saved" role="status">
            {status}
          </span>
          <Attention flags={raised} onJump={jump} onDismiss={(f) => void dismiss(f)} />
          <Refresh
            disabled={busy || snapshot.set !== sets[sets.length - 1]}
            revision={revision}
            onBusy={setRefreshing}
          />
          <Publish disabled={busy || refreshing} set={snapshot.set} revision={revision} onJump={jump} onBusy={setRefreshing} onPublished={setPublished} />
        </div>
        <div className="ed-bar">
          <div className="ed-keys">
            {actions.map((a) => (
              <button key={a.key} type="button" className="ed-btn" disabled={busy} onClick={() => a.run(api)}>
                <kbd>{a.key.toUpperCase()}</kbd> {a.label}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const a = commandFor(command);
              if (a && !busy) (a.run(api), setCommand(""));
            }}
          >
            <input
              className="ed-input ed-command"
              aria-label="Command bar"
              list="ed-commands"
              placeholder="Command (opener, comp…)"
              value={command}
              disabled={busy}
              onChange={(e) => setCommand(e.target.value)}
            />
            <datalist id="ed-commands">
              {actions.map((a) => (
                <option key={a.command} value={a.command} />
              ))}
            </datalist>
          </form>
          <ViewSwitch view={view} onChange={setView} />
        </div>
      </header>
      <div className="ed-body">
        <main className="scroller" data-view={view} tabIndex={0} aria-label="Playbook chart, scrolls both ways">
          <LinkableChart
            view={view}
            snapshot={snapshot}
            enabled={!busy && !refreshing}
            commit={saveLinks}
            columns={columns}
            playbook={shown}
            lit={session?.boardId ?? null}
            badges={badges}
            {...(linking ? { linking } : {})}
            {...(linkCard ? { onRemoveLink: (i: number) => editLinks((p) => removeLink(p, i)) } : {})}
            onOpen={editing}
            cardAction={(id) =>
              shown.boards.some((b) => b.id === id) ? (
                <button type="button" className="ed-btn ed-edit" disabled={busy} onClick={() => editing(id)}>
                  Edit
                </button>
              ) : (
                <button
                  type="button"
                  className="ed-btn ed-edit"
                  disabled={busy || refreshing}
                  onClick={() => void onDeleteCondition(id)}
                  onBlur={() => setConfirmingCondition(null)}
                >
                  {confirmingCondition === id ? "Really delete?" : "Delete"}
                </button>
              )
            }
            columnAction={(key) => {
              const kind = boardColumn(key);
              return kind && (
                <button type="button" className="ed-btn ed-add" disabled={busy} onClick={() => addBoard(kind)}>
                  + Add
                </button>
              );
            }}
          />
        </main>
        {session && (
          <Sheet
            session={session}
            snapshot={snapshot}
            aliases={aliases.aliases}
            error={error}
            confirmingDelete={confirmingDelete}
            edit={(f) => setSession((s) => s && mapBoard(s, f))}
            editPb={editLinks}
            onNext={onNext}
            onBack={() => history.back()}
            onStep={onStep}
            onCancel={close}
            onSave={(pb) => void finish(pb)}
            onDelete={onDelete}
          />
        )}
        {condSheet && (
          <ConditionSheet
            initial={playbook}
            snapshot={snapshot}
            inbox={condSheet.inbox}
            error={error}
            onSave={(pb) => void finish(pb)}
            onCancel={(skips) => void cancelCondSheet(skips)}
          />
        )}
        {linkSheet && (
          <LinkSheet
            pb={linkSheet.pb}
            snapshot={snapshot}
            card={linkSheet.card}
            error={error}
            setCard={(card) => setLinkSheet((l) => l && { ...l, card })}
            editPb={editLinks}
            onSave={() => void finish(linkSheet.pb)}
            onCancel={() => setLinkSheet(null)}
          />
        )}
      </div>
    </div>
  );
}
