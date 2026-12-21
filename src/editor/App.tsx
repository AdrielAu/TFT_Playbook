import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildColumns } from "../core/columns";
import type { Dataset } from "../core/dataset";
import { acknowledgeBoard, dismissFlag, flags as flagsOf, type Flag } from "../core/flags";
import { parsePlaybook, type Board, type Playbook } from "../core/schema";
import { Chart } from "../site/Chart";
import { actions, commandFor, shortcutFor } from "./actions";
import { ConditionSheet } from "./ConditionSheet";
import { Attention } from "./Attention";
import { Publish } from "./Publish";
import { Refresh } from "./Refresh";
import { LinkSheet } from "./LinkSheet";
import { addLink, candidates, cardsOf, orient } from "./linkEdit";
import { Sheet } from "./Sheet";
import {
  advance, boardOf, deleteBoard, goBack, mapBoard, mapPlaybook, startEdit, startNew, type Session,
} from "./session";
import { boardSteps } from "./steps";

async function save(playbook: Playbook): Promise<void> {
  const res = await fetch("/api/playbook", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(playbook),
  });
  if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? `save failed (${res.status})`);
}

export function App() {
  const [data, setData] = useState<Dataset | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/data")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`load failed (${r.status})`))))
      .then(setData, (e: Error) => setLoadError(e.message));
  }, []);
  if (loadError) return <p className="ed-fatal" role="alert">Could not load the data: {loadError}</p>;
  if (!data) return <p className="ed-fatal">Loading…</p>;
  return <Editor initial={data} />;
}

function Editor({ initial }: { initial: Dataset }) {
  const { snapshot, aliases, setting, previous } = initial;
  const [playbook, setPlaybook] = useState(initial.playbook);
  const [session, setSession] = useState<Session | null>(null);
  const [linkSheet, setLinkSheet] = useState<{ pb: Playbook; card: string | null } | null>(null);
  const [condSheet, setCondSheet] = useState<{ inbox: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [command, setCommand] = useState("");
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
      setError(e instanceof Error ? e.message : String(e));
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
      setStatus(e instanceof Error ? e.message : String(e));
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

  const onNext = () =>
    setSession((s) => {
      if (!s) return s;
      history.pushState({ sheet: s.step + 1 }, "");
      depth.current += 1;
      return advance(s, boardSteps(boardOf(s).kind), snapshot);
    });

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
        const ok = new Set(candidates(shown, snapshot, linkCard).map((c) => c.id));
        const kinds = new Map(cardsOf(shown, snapshot).map((c) => [c.id, c.kind]));
        const faded = new Set([...kinds.keys()].filter((id) => id !== linkCard && !ok.has(id)));
        return {
          faded,
          onPick: (id: string) => {
            const o = orient(shown, kinds, linkCard, id);
            if (o) editLinks((p) => addLink(p, o.from, o.to));
          },
        };
      })()
    : linkSheet && linkSheet.card === null
      ? { faded: new Set<string>(), onPick: (id: string) => setLinkSheet((l) => l && { ...l, card: id }) }
      : undefined;
  const columns = buildColumns(shown, snapshot);
  const editing = (id: string) => !busy && playbook.boards.some((b) => b.id === id) && open(startEdit(playbook, id));
  const boardColumn = (key: string) => ({ openers: "opener", transitions: "transition", comps: "comp" })[key] as Board["kind"] | undefined;

  return (
    <div className="ed" data-sheet={session ? "open" : "closed"}>
      <header className="site-head ed-head">
        <h1>
          TFT <span>Playbook</span> editor
        </h1>
        <span className="patch">
          Set {snapshot.set}{snapshot.set !== setting.publishedSet && ` (not live; site shows set ${setting.publishedSet})`} · Patch {snapshot.patch}
        </span>
        <div className="ed-bar">
          {actions.map((a) => (
            <button key={a.key} type="button" className="ed-btn" disabled={busy} onClick={() => a.run(api)}>
              <kbd>{a.key.toUpperCase()}</kbd> {a.label}
            </button>
          ))}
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
          <Attention flags={raised} onJump={jump} onDismiss={(f) => void dismiss(f)} />
          <Refresh disabled={!!session} onBusy={setRefreshing} />
          <Publish disabled={busy || refreshing} onJump={jump} onBusy={setRefreshing} />
          <span className="ed-status" role="status">
            {status}
          </span>
        </div>
      </header>
      <div className="ed-body">
        <main className="scroller" tabIndex={0} aria-label="Playbook chart, scrolls sideways">
          <Chart
            columns={columns}
            playbook={shown}
            lit={session?.boardId ?? null}
            allConditions
            badges={badges}
            linking={linking}
            onOpen={editing}
            cardAction={(id) =>
              shown.boards.some((b) => b.id === id) && (
                <button type="button" className="ed-btn ed-edit" disabled={busy} onClick={() => editing(id)}>
                  Edit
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
            onCancel={() => setCondSheet(null)}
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
