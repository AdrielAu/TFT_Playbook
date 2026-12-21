import { useEffect } from "react";
import type { Playbook, Snapshot } from "../core/schema";
import { boardOf, saveNow, type Session } from "./session";
import { boardSteps, type StepContext } from "./steps";

export type SheetProps = {
  session: Session;
  snapshot: Snapshot;
  aliases: Record<string, string>;
  error: string | null;
  confirmingDelete: boolean;
  edit: StepContext["edit"];
  editPb: StepContext["editPb"];
  onNext: () => void;
  onBack: () => void;
  onStep: (step: number) => void;
  onCancel: () => void;
  onSave: (pb: Playbook) => void;
  onDelete: () => void;
};

// The side sheet. The step list comes from the board's kind; this shell only moves
// between steps, so a new step needs no change here.
export function Sheet(p: SheetProps) {
  const { session } = p;
  const board = boardOf(session);
  const steps = boardSteps(board.kind);
  const step = steps[session.step]!;
  const last = session.step === steps.length - 1;
  const blocked = step.blocked?.(board) ?? null;
  // Save works from any step. A new board gets it once it has everything it needs (a tier).
  const saved = saveNow(session, steps, p.snapshot);

  // Esc cancels. The sheet is open for the whole session, so one listener is enough.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && p.onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [p.onCancel]);

  const next = () => (last ? undefined : blocked ? undefined : p.onNext());
  const ctx: StepContext = { board, pb: session.pb, snapshot: p.snapshot, aliases: p.aliases, edit: p.edit, editPb: p.editPb, next };
  const verb = session.isNew ? "Add" : "Edit";

  return (
    <aside className="ed-sheet" aria-label={`${verb} ${board.kind}`}>
      <header className="ed-sheet-head">
        <h2>
          {verb} {board.kind}
        </h2>
        <button type="button" className="ed-btn" onClick={p.onCancel}>
          Cancel <kbd>Esc</kbd>
        </button>
      </header>
      <ol className="ed-steps" aria-label="Steps">
        {steps.map((s, i) => (
          <li key={s.id} data-done={i < session.step}>
            <button type="button" className="ed-step-link" aria-current={i === session.step ? "step" : undefined} onClick={() => p.onStep(i)}>
              {i + 1}. {s.title}
            </button>
          </li>
        ))}
      </ol>
      <div className="ed-step" key={step.id}>
        <step.View {...ctx} />
      </div>
      <p className="ed-error" role="alert">
        {p.error ?? (blocked && !last ? blocked : "")}
      </p>
      <footer className="ed-sheet-foot">
        <button type="button" className="ed-btn" disabled={session.step === 0} onClick={p.onBack}>
          Back
        </button>
        {!last && (
          <button type="button" className={`ed-btn${"pb" in saved ? "" : " ed-primary"}`} disabled={blocked !== null} onClick={p.onNext}>
            Next
          </button>
        )}
        {(!session.isNew || "pb" in saved) && (
          <button type="button" className="ed-btn ed-primary" disabled={!("pb" in saved)} onClick={() => "pb" in saved && p.onSave(saved.pb)}>
            Save
          </button>
        )}
        {!session.isNew && (
          <button type="button" className="ed-btn ed-danger" onClick={p.onDelete}>
            {p.confirmingDelete ? "Really delete?" : "Delete"}
          </button>
        )}
      </footer>
    </aside>
  );
}
