import type { Playbook, Snapshot } from "./schema";

// Saved files are pretty-printed with keys in alphabetical order and
// collections in id order, so git diffs show only real edits.

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => [k, sortKeys(v)]),
    );
  }
  return value;
}

const text = (value: unknown) => JSON.stringify(sortKeys(value), null, 2) + "\n";
const by = <T>(key: (x: T) => string) => (a: T, b: T) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);

export function serializePlaybook(p: Playbook): string {
  // Order of carries, tanks and units inside a board is meaningful, so it is kept.
  return text({
    ...p,
    boards: [...p.boards]
      .sort(by((b) => b.id))
      .map((b) => (b.positioning ? { ...b, positioning: [...b.positioning].sort(by((x) => `${x.row}-${x.col}`)) } : b)),
    startingConditions: [...p.startingConditions].sort(by((c) => c.id)),
    links: [...p.links].sort(by((l) => `${l.from}>${l.to}`)),
    skippedSuggestions: [...p.skippedSuggestions].sort(by((s) => `${s.condition}>${s.board}`)),
    dismissedFlags: [...p.dismissedFlags].sort(by((d) => d.flagKey)),
  });
}

export function serializeSnapshot(s: Snapshot): string {
  return text(s);
}

export const serializeJson = text;
