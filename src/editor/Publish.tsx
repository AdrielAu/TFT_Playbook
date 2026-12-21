import { useEffect, useRef, useState } from "react";
import type { PublishCheck } from "../core/publishCheck";
import { errorMessage, request } from "./http";
import type { PublishResult, previewPublish } from "./publishApi";

type Preview = ReturnType<typeof previewPublish>;

// Publish button and its dialog. The dialog shows what blocks a publish and any warnings; the
// server runs the check again when the button is pressed, so this view is only for the maintainer.

export function Publish({ disabled, set, revision, onJump, onBusy, onPublished }: {
  disabled: boolean;
  /** The set the page is editing, and the revision of its files that the page loaded. */
  set: number;
  revision: string;
  onJump: (target: string) => void;
  onBusy: (busy: boolean) => void;
  /** The set that is live after a publish, so the header stops saying "not live" without a reload. */
  onPublished: (publishedSet: number) => void;
}) {
  const [check, setCheck] = useState<Preview | null>(null);
  const [switching, setSwitching] = useState(false); // the explicit yes to changing the published set
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);

  // The button is disabled while the dialog is open, so focus can only go back once it is enabled again.
  useEffect(() => {
    if (restoreFocus.current && !disabled && !working) {
      restoreFocus.current = false;
      button.current?.focus();
    }
  });

  const close = () => {
    dialog.current?.close();
    restoreFocus.current = true;
    onBusy(false);
    setCheck(null);
    setDone(null);
    setError(null);
    setSwitching(false);
  };
  const begin = async () => {
    setError(null);
    setDone(null);
    setWorking(true);
    try {
      setCheck(await request<Preview>(`/api/publish/check?set=${set}`));
      dialog.current?.showModal();
      onBusy(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setWorking(false);
    }
  };
  const toggleSwitch = async (on: boolean) => {
    setError(null);
    setSwitching(on);
    try {
      setCheck(await request<Preview>(`/api/publish/check?set=${set}${on ? "&switch=1" : ""}`));
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const confirm = async () => {
    setError(null);
    setWorking(true);
    try {
      const r = await request<PublishResult>("/api/publish", "POST", { set, revision, ...(switching ? { switchTo: check?.editedSet } : {}) });
      if (r.ok) {
        onPublished(r.publishedSet);
        setDone(`Published (${r.commit.slice(0, 7)}). The site updates when the deploy finishes.`);
      } else {
        if (r.blockers && check) setCheck({ ...check, blockers: r.blockers });
        setError(r.message);
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setWorking(false);
    }
  };

  const rows = (title: string, level: "must" | "look", list: PublishCheck["blockers"]) =>
    list.length > 0 && (
      <section>
        <h3>{title} ({list.length})</h3>
        <ul>
          {list.map((f, i) => (
            <li key={i} data-level={level}>
              <strong className="ed-row-tag">{level === "must" ? "Blocks publish" : "Warning"}</strong>
              <button type="button" className="ed-attn-jump" onClick={() => (close(), onJump(f.target))}>{f.message}</button>
            </li>
          ))}
        </ul>
      </section>
    );

  const blocked = (check?.blockers.length ?? 0) > 0;
  return (
    <>
      <button ref={button} type="button" className="ed-btn" disabled={disabled || working} onClick={() => void begin()}>
        {working && !check ? "Checking…" : "Publish"}
      </button>
      {error && !check && <span className="ed-error" role="alert">{error}</span>}
      <dialog ref={dialog} className="ed-dialog" aria-labelledby="publish-title" onCancel={(e) => (e.preventDefault(), close())}>
        {check && (
          <div>
            <h2 id="publish-title">Publish to the site</h2>
            {done ? (
              <p role="status">{done}</p>
            ) : (
              <>
                {blocked && <p className="ed-error">Publishing is blocked until these are fixed.</p>}
                {rows("Blocking", "must", check.blockers)}
                {rows("Worth a look (does not block)", "look", check.warnings)}
                {!blocked && check.warnings.length === 0 && <p>Nothing blocks this and nothing needs a look.</p>}
                {check.editedSet !== check.publishedSet && (
                  <label className="ed-label">
                    <span>
                      <input type="checkbox" checked={switching} disabled={working} onChange={(e) => void toggleSwitch(e.target.checked)} />{" "}
                      Also make set {check.editedSet} the published set
                    </span>
                    <span>
                      {switching
                        ? `The site will switch from set ${check.publishedSet} to set ${check.editedSet} for everyone.`
                        : `Left unticked, set ${check.editedSet} is committed but not live; the site stays on set ${check.publishedSet}.`}
                    </span>
                  </label>
                )}
                {!blocked && <p>This commits the data files and pushes to main. Nothing else is touched.</p>}
              </>
            )}
            <p className="ed-error" role="alert">{error}</p>
            <div className="ed-sheet-foot">
              <button type="button" className="ed-btn" onClick={close}>{done ? "Close" : "Cancel"}</button>
              {!done && (
                <button type="button" className="ed-btn ed-primary" disabled={blocked || working} onClick={() => void confirm()}>
                  {working ? "Publishing…" : switching ? `Publish and switch to set ${check.editedSet}` : "Publish"}
                </button>
              )}
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
