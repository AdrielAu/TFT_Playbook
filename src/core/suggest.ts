import type { Playbook, Snapshot, StartingCondition } from "./schema";

export const TRAIT_THRESHOLD = 3;
export type Suggestion = { condition: string; board: string };

// shortcut: Data Dragon has no field tying an emblem or trait augment to its trait, so match by id
// (`<trait>_Emblem`, or an augment id that contains the trait's name). Revisit if the ids stop fitting.
const traitOf = (c: StartingCondition, snapshot: Snapshot): string | undefined => {
  if (c.kind === "emblem") return c.ref.replace(/_Emblem$/, "");
  if (c.kind !== "augment") return undefined;
  return Object.keys(snapshot.traits).find((t) => c.ref.includes(t.replace(/^DA_/, "").replace(/19$/, "")));
};

/** Ids of boards a starting condition probably leads to, in file order. Ignores links and skips. */
function rawSuggestions(c: StartingCondition, pb: Playbook, snapshot: Snapshot): string[] {
  const ids = (keep: (b: Playbook["boards"][number]) => boolean) => pb.boards.filter(keep).map((b) => b.id);
  if (c.kind === "item") return ids((b) => [...b.carries, ...b.tanks].some((h) => h.items.includes(c.ref)));
  if (c.kind === "heroAugment") {
    const unit = c.ref.replace(/_HeroAugment$/, "");
    return ids((b) => b.units.includes(unit));
  }
  const trait = traitOf(c, snapshot);
  if (!trait) return [];
  return ids((b) => b.units.filter((u) => snapshot.units[u]?.traits.includes(trait)).length >= TRAIT_THRESHOLD);
}

export function suggestLinks(c: StartingCondition, pb: Playbook, snapshot: Snapshot): string[] {
  return rawSuggestions(c, pb, snapshot).filter(
    (board) =>
      !pb.links.some((l) => l.from === c.id && l.to === board) &&
      !pb.skippedSuggestions.some((s) => s.condition === c.id && s.board === board),
  );
}

/** Every suggestion still waiting for an answer, condition by condition. */
export const pendingSuggestions = (pb: Playbook, snapshot: Snapshot): Suggestion[] =>
  pb.startingConditions.flatMap((c) => suggestLinks(c, pb, snapshot).map((board) => ({ condition: c.id, board })));

export const skipSuggestion = (pb: Playbook, condition: string, board: string): Playbook =>
  pb.skippedSuggestions.some((s) => s.condition === condition && s.board === board)
    ? pb
    : { ...pb, skippedSuggestions: [...pb.skippedSuggestions, { condition, board }] };
