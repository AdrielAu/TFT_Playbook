import { useRef, useState } from "react";
import type { PublishCheck } from "../core/publishCheck";
import type { PublishResult, previewPublish } from "./publishApi";

type Preview = ReturnType<typeof previewPublish>;

// Publish button and its dialog. The dialog shows what blocks a publish and any warnings; the
// server runs the check again when the button is pressed, so this view is only for the maintainer.

const call = async <T,>(path: string, method: "GET" | "POST", body: unknown = {}): Promise<T> => {
  const res = await fetch(path, { method, headers: { "content-type": "application/json" }, body: method === "POST" ? JSON.stringify(body) : undefined });
  const json = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !json) throw new Error(json?.error ?? `request failed (${res.status})`);
  return json;
};

export function Publish({ disabled, onJump, onBusy }: { disabled: boolean; onJump: (target: string) => void; onBusy: (busy: boolean) => void }) {
  const [check, setCheck] = useState<Preview | null>(null);
  const [switching, setSwitching] = useState(false); // the explicit yes to changing the published set
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  const close = () => {
    dialog.current?.close();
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
      setCheck(await call<Preview>("/api/publish/check", "GET"));
      dialog.current?.showModal();
      onBusy(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setWorking(false);
    }
  };
  const toggleSwitch = async (on: boolean) => {
    setError(null);
    setSwitching(on);
    try {
      setCheck(await call<Preview>(`/api/publish/check${on ? "?switch=1" : ""}`, "GET"));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const confirm = async () => {
    setError(null);
    setWorking(true);
    try {
      const r = await call<PublishResult>("/api/publish", "POST", switching ? { switchTo: check?.editedSet } : {});
      if (r.ok) setDone(`Published (${r.commit.slice(0, 7)}). The site updates when the deploy finishes.`);
      else {
        if (r.blockers && check) setCheck({ ...check, blockers: r.blockers });
        setError(r.message);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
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
              <button type="button" className="ed-attn-jump" onClick={() => (close(), onJump(f.target))}>{f.message}</button>
            </li>
          ))}
        </ul>
      </section>
    );

  const blocked = (check?.blockers.length ?? 0) > 0;
  return (
    <>
      <button type="button" className="ed-btn" disabled={disabled || working} onClick={() => void begin()}>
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
