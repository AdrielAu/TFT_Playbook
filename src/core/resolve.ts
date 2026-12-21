import type { Playbook, Snapshot } from "./schema";

// shortcut: minimal resolve (name only). The full resolve (icons, kind, left-the-game
// flag) lands with the details ticket.
export function nameOf(ref: string, playbook: Playbook, snapshot: Snapshot): string {
  return (
    snapshot.units[ref]?.name ??
    snapshot.items[ref]?.name ??
    snapshot.augments[ref]?.name ??
    snapshot.traits[ref]?.name ??
    playbook.lastKnown[ref]?.name ??
    ref
  );
}
