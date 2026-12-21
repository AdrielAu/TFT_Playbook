import type { Board } from "../core/schema";

// The home shortcuts and command-bar commands. Later tickets append their own (S, L, I).
export type EditorApi = { addBoard: (kind: Board["kind"]) => void; startLink: () => void; addCondition: () => void; openInbox: () => void };
export type Action = { key: string; label: string; command: string; run: (api: EditorApi) => void };

export const actions: Action[] = [
  { key: "o", label: "Opener", command: "opener", run: (a) => a.addBoard("opener") },
  { key: "t", label: "Transition", command: "transition", run: (a) => a.addBoard("transition") },
  { key: "c", label: "Comp", command: "comp", run: (a) => a.addBoard("comp") },
  { key: "l", label: "Link", command: "link", run: (a) => a.startLink() },
  { key: "s", label: "Starting condition", command: "starting", run: (a) => a.addCondition() },
  { key: "i", label: "Inbox", command: "inbox", run: (a) => a.openInbox() },
];

// Shortcuts never fire while a sheet is open, while typing, or with a modifier held.
export function shortcutFor(e: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "target">, sheetOpen: boolean): Action | undefined {
  if (sheetOpen || e.ctrlKey || e.metaKey || e.altKey) return undefined;
  const el = e.target as Element | null;
  if (el?.closest("input, textarea, select, [contenteditable]")) return undefined;
  return actions.find((a) => a.key === e.key.toLowerCase());
}

export function commandFor(text: string): Action | undefined {
  const q = text.trim().toLowerCase();
  return q ? actions.find((a) => a.command.startsWith(q)) : undefined;
}
