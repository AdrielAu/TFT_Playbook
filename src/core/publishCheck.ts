import { flags } from "./flags";
import type { Playbook, Snapshot } from "./schema";

// What stops a publish and what only deserves a second look. Pure: the editor's Publish button,
// the editor server (again, at publish time) and CI all run this on the committed files.

export type Finding = { target: string; message: string };
export type PublishCheck = { blockers: Finding[]; warnings: Finding[] };

export function publishCheck(playbook: Playbook, snapshot: Snapshot, previous: Snapshot | null = null): PublishCheck {
  const blockers: Finding[] = [];
  const warnings: Finding[] = [];

  for (const f of flags(playbook, snapshot, previous)) {
    (f.level === "must" ? blockers : warnings).push({ target: f.target, message: f.message });
  }
  for (const b of playbook.boards) {
    // A unit the snapshot lacks entirely is already a Must fix flag ("left the game").
    for (const u of b.units) {
      const row = snapshot.units[u];
      if (row && row.traits.length === 0) blockers.push({ target: b.id, message: `${row.name} has no trait data (${b.name})` });
    }
    if (b.kind !== "transition" && b.tier === undefined) blockers.push({ target: b.id, message: `${b.name} has no tier` });
    if (!playbook.links.some((l) => l.from === b.id || l.to === b.id)) {
      warnings.push({ target: b.id, message: `${b.name} has no links in or out` });
    }
  }
  return { blockers, warnings };
}
