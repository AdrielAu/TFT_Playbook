import { itemsOf } from "./flags";
import type { Playbook, Snapshot, StartingCondition } from "./schema";

export const TRAIT_THRESHOLD = 3;
export type Suggestion = { condition: string; board: string };

// shortcut: Data Dragon has no field tying an emblem or trait augment to its trait, so match by id.
// An emblem is `<trait>_Emblem`. A trait augment, for trait `DA_<Key><N>` (N is the set number), is
// `DA_<N>_<Key>Circlet|Crown|PrismaticTour[Plus]`, `DA_<Key><N>_<Name>` or `DA_Augment<N>_<Key>_<Name>`
// (checked against the live 16.24.1 list: every Circlet, Crown, Prismatic Tour and trait-specific augment
// fits, nothing else does). The key is anchored, never matched as a loose substring. Revisit if ids change.
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function isTraitAugment(augment: string, trait: string): boolean {
  const m = /^DA_(.+?)(\d+)$/.exec(trait);
  if (!m) return false;
  const key = escape(m[1]!);
  const set = m[2]!;
  return new RegExp(`^DA_(?:${set}_${key}(?:Circlet|Crown|PrismaticTour(?:Plus)?)$|${key}${set}_|Augment${set}_${key}_)`, "i").test(augment);
}

const traitOf = (c: StartingCondition, snapshot: Snapshot): string | undefined => {
  if (c.kind === "emblem") return c.ref.replace(/_Emblem$/, "");
  if (c.kind !== "augment") return undefined;
  return Object.keys(snapshot.traits).find((t) => isTraitAugment(c.ref, t));
};

/** Ids of boards a starting condition probably leads to, in file order. Ignores links and skips. */
function rawSuggestions(c: StartingCondition, pb: Playbook, snapshot: Snapshot): string[] {
  const ids = (keep: (b: Playbook["boards"][number]) => boolean) => pb.boards.filter(keep).map((b) => b.id);
  if (c.kind === "item") return ids((b) => itemsOf(b).includes(c.ref));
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

/** The playbook with the skips made in a sheet that was then cancelled kept (story 75). Only pairs whose condition and board are saved count, so nothing points at what the cancel dropped. */
export const keepSkips = (saved: Playbook, skips: Playbook["skippedSuggestions"]): Playbook => {
  const merged = [...saved.skippedSuggestions];
  for (const s of skips) {
    const known = saved.startingConditions.some((c) => c.id === s.condition) && saved.boards.some((b) => b.id === s.board);
    if (known && !merged.some((m) => m.condition === s.condition && m.board === s.board)) merged.push(s);
  }
  return merged.length === saved.skippedSuggestions.length ? saved : { ...saved, skippedSuggestions: merged };
};

export const skipSuggestion = (pb: Playbook, condition: string, board: string): Playbook =>
  pb.skippedSuggestions.some((s) => s.condition === condition && s.board === board)
    ? pb
    : { ...pb, skippedSuggestions: [...pb.skippedSuggestions, { condition, board }] };
