import type { Flag } from "../core/flags";

// The "Needs attention" list: one list of every open flag. Clicking one jumps to its card;
// Worth a look can be dismissed in one click, Must fix can't.
export function Attention({ flags, onJump, onDismiss }: { flags: Flag[]; onJump: (target: string) => void; onDismiss: (f: Flag) => void }) {
  if (flags.length === 0) return <span className="ed-status">Nothing needs attention</span>;
  const ordered = [...flags].sort((a, b) => Number(b.level === "must") - Number(a.level === "must"));
  return (
    <details className="ed-attn">
      <summary className="ed-btn">Needs attention ({flags.length})</summary>
      <ul>
        {ordered.map((f) => (
          <li key={f.key} data-level={f.level}>
            <button type="button" className="ed-attn-jump" onClick={() => onJump(f.target)}>
              <strong>{f.level === "must" ? "Must fix" : "Worth a look"}</strong> {f.message}
            </button>
            {f.level === "look" && (
              <button type="button" className="ed-btn" onClick={() => onDismiss(f)}>
                Dismiss
              </button>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
