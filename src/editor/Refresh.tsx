import { useEffect, useRef, useState } from "react";
import { errorMessage, request } from "./http";
import type { RefreshStatus, RefreshSummary } from "./refreshApi";

// The patch refresh in the editor: a "newer data" notice, a Refresh button, and a summary
// dialog with Accept (needs a typed patch label) and Cancel. Types only come from the server module.

// `disabled` is true while any sheet is open (accepting reloads the page, which would lose unsaved work)
// and while the page shows an older set (a refresh works on the newest one). `revision` is what the
// page was built from; the server refuses an accept if the files have changed since.
export function Refresh({ disabled, revision, onBusy }: { disabled: boolean; revision: string; onBusy: (busy: boolean) => void }) {
  const [status, setStatus] = useState<RefreshStatus | null>(null);
  const [summary, setSummary] = useState<RefreshSummary | null>(null);
  const [working, setWorking] = useState(false);
  const [patch, setPatch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    request<RefreshStatus>("/api/refresh/status").then(setStatus, () => setStatus(null));
  }, []);
  useEffect(() => {
    if (summary) dialog.current?.showModal();
  }, [summary]);

  const start = async () => {
    setError(null);
    setWorking(true);
    onBusy(true);
    try {
      setSummary(await request<RefreshSummary>("/api/refresh/start", "POST", {}));
    } catch (e) {
      setError(errorMessage(e));
      onBusy(false);
    } finally {
      setWorking(false);
    }
  };
  const cancel = () => {
    void request("/api/refresh/cancel", "POST", {}).catch(() => undefined);
    dialog.current?.close();
    setSummary(null);
    setPatch("");
    onBusy(false);
  };
  const startNewSet = async () => {
    setError(null);
    try {
      await request("/api/refresh/new-set", "POST", { patch, revision });
      location.assign(location.pathname); // open on the new set
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const accept = async () => {
    setError(null);
    try {
      await request("/api/refresh/accept", "POST", { patch, revision });
      // The button is off while a sheet is open, so there is no unsaved work for this reload to lose.
      location.reload();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const s = summary?.summary;
  const list = (title: string, rows: string[]) =>
    rows.length > 0 && (
      <section>
        <h3>{title} ({rows.length})</h3>
        <ul>{rows.map((r) => <li key={r}>{r}</li>)}</ul>
      </section>
    );

  return (
    <>
      {status?.newer && (
        <span className="ed-notice" role="status">
          Newer data on Data Dragon: {status.newer} (you have {status.current})
        </span>
      )}
      <button type="button" className="ed-btn" disabled={disabled || working} onClick={() => void start()}>
        {working ? "Fetching…" : "Refresh data"}
      </button>
      {error && !summary && <span className="ed-error" role="alert">{error}</span>}
      <dialog ref={dialog} className="ed-dialog" aria-labelledby="refresh-title" onCancel={(e) => (e.preventDefault(), cancel())}>
        {summary && s && (
          <form method="dialog" onSubmit={(e) => (e.preventDefault(), void (summary.newSet ? startNewSet() : accept()))}>
            <h2 id="refresh-title">Refresh to Data Dragon {summary.ddragonVersion}</h2>
            {summary.newSet && (
              <p role="alert">
                Unit ids are now set {summary.detectedSet}, so this is a new set. Starting it makes a fresh playbook in its own folder,
                keeping only starting conditions made of items that still exist. The old set&apos;s files stay as they are, and the site
                stays on the published set until you switch it in Publish.
              </p>
            )}
            {summary.carryOver && <CarryOverNote c={summary.carryOver} newSet={summary.detectedSet} />}
            {s.added.length + s.removed.length + s.renamed.length + s.costChanges.length + s.traitChanges.length + s.recipeChanges.length === 0 && <p>Nothing changed.</p>}
            {list("Added", s.added.map((x) => `${x.category}: ${x.name} (${x.id})`))}
            {list("Removed", s.removed.map((x) => `${x.category}: ${x.name} (${x.id})`))}
            {list("Renamed", s.renamed.map((x) => `${x.category}: ${x.from} → ${x.to}`))}
            {list("Unit cost changes", s.costChanges.map((x) => `${x.name}: ${x.from} → ${x.to}`))}
            {list("Unit trait changes", s.traitChanges.map((x) => `${x.name}: ${x.from.join(" + ")} → ${x.to.join(" + ")}`))}
            {list("Recipe changes", s.recipeChanges.map((x) => `${x.name}: ${x.from.join(" + ")} → ${x.to.join(" + ")}`))}
            {list("Units the wiki did not match (traits kept as they were)", s.unmatchedUnits)}
            {list("Completed items and emblems with no recipe", s.itemsWithoutRecipe)}
            {list("Check these id habits", s.habitWarnings)}
            <label className="ed-label">
              Patch label (such as 19.2)
              <input className="ed-input" value={patch} onChange={(e) => setPatch(e.target.value)} inputMode="decimal" autoComplete="off" />
            </label>
            <p className="ed-error" role="alert">{error}</p>
            <div className="ed-sheet-foot">
              <button type="button" className="ed-btn" onClick={cancel}>Cancel</button>
              <button type="submit" className="ed-btn ed-primary" disabled={patch.trim() === ""}>{summary.newSet ? `Start set ${summary.detectedSet}` : "Accept"}</button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}

// Shown for a new set only, before it is started: whether the item ids survived and what would carry over.
function CarryOverNote({ c, newSet }: { c: NonNullable<RefreshSummary["carryOver"]>; newSet: number | null }) {
  const { kept, total } = c.completedItems;
  return (
    <section aria-label={`What carries over to set ${newSet}`}>
      <h3>What carries over to set {newSet}</h3>
      <p>
        Item ids: {kept} of {total} completed items from the old set have the same id in the new one
        {total > 0 && kept === 0 ? ", so no item conditions will carry over" : kept === total ? ", so every item id survived" : ""}.
      </p>
      <p>
        Starting conditions kept: {c.kept.length === 0 ? "none" : c.kept.join(", ")}. Boards are not copied
        ({c.boardsLeftBehind} stay in the old set, still on disk).
      </p>
      {c.dropped.length > 0 && (
        <>
          <p>Left behind ({c.dropped.length}):</p>
          <ul>{c.dropped.map((d, i) => <li key={i}>{d.name}: {d.why}</li>)}</ul>
        </>
      )}
    </section>
  );
}
