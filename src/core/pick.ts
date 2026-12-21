import type { Playbook } from "./schema";
import { trace } from "./trace";

// A pick is a Data Dragon id: a starting condition's ref, or a unit id.
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

// Case and punctuation do not matter: "ksante" finds K'Sante. An empty query returns everything.
export function search<T extends { name: string }>(query: string, entries: T[]): T[] {
  const q = norm(query);
  return q ? entries.filter((e) => norm(e.name).includes(q)) : entries;
}

// Cards a pick lights: the conditions with that ref, or the boards containing that unit, plus everything downstream.
function lit(playbook: Playbook, pick: string): Set<string> {
  const seen = new Set<string>([
    ...playbook.startingConditions.filter((c) => c.ref === pick).map((c) => c.id),
    ...playbook.boards.filter((b) => b.units.includes(pick)).map((b) => b.id),
  ]);
  const queue = [...seen];
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    for (const l of playbook.links) {
      if (l.from === id && !seen.has(l.to)) {
        seen.add(l.to);
        queue.push(l.to);
      }
    }
  }
  return seen;
}

const compIds = (playbook: Playbook) => new Set(playbook.boards.filter((b) => b.kind === "comp").map((b) => b.id));

export function reach(playbook: Playbook, pick: string): number {
  const comps = compIds(playbook);
  return [...lit(playbook, pick)].filter((id) => comps.has(id)).length;
}

export type Highlight = {
  /** True when anything is picked; cards not in `counts` are then dimmed (never hidden). */
  active: boolean;
  /** Picks made, the "n" in "k of n". */
  n: number;
  /** For each lit card, how many picks reach it ("k"). */
  counts: Map<string, number>;
  /** Starting conditions the player picked: the only ones the first column shows. */
  shownConditions: string[];
  /** Unpicked conditions on the traced path of `focus`, drawn dashed with a Pick button. */
  ghosts: string[];
};

export function highlight(playbook: Playbook, picks: string[], focus?: string | null): Highlight {
  const counts = new Map<string, number>();
  for (const p of picks) for (const id of lit(playbook, p)) counts.set(id, (counts.get(id) ?? 0) + 1);
  const conditions = playbook.startingConditions;
  const shownConditions = conditions.filter((c) => picks.includes(c.ref)).map((c) => c.id);
  const onPath = focus ? trace(playbook, focus).cards : new Set<string>();
  const ghosts = conditions.filter((c) => onPath.has(c.id) && !picks.includes(c.ref)).map((c) => c.id);
  return { active: picks.length > 0, n: picks.length, counts, shownConditions, ghosts };
}
