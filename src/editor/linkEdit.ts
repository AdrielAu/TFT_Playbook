import { buildColumns } from "../core/columns";
import { canLink, likelyLinks, type CardKind } from "../core/link";
import { norm } from "../core/search";
import type { Playbook, Snapshot } from "../core/schema";

// Pure link helpers, shared by the board Links step, the L sheet and (later) suggestions.
export type LinkCard = { id: string; name: string; kind: CardKind; units: string[]; likely?: boolean };

export function cardsOf(pb: Playbook, snapshot: Snapshot): LinkCard[] {
  const c = buildColumns(pb, snapshot);
  const col = (cards: typeof c.openers.cards, kind: CardKind): LinkCard[] =>
    cards.map((x) => ({ id: x.id, name: x.name, kind, units: x.units.map((u) => u.unit.name) }));
  return [
    ...col(c.startingConditions.cards, "starting"),
    ...col(c.openers.cards, "opener"),
    ...col(c.transitions.cards, "transition"),
    ...col(c.comps.cards, "comp"),
  ];
}

/** The link between two cards in whichever direction is allowed, or null (wrong way, same card, already linked). */
export function orient(pb: Playbook, kinds: Map<string, CardKind>, a: string, b: string): { from: string; to: string } | null {
  const ka = kinds.get(a);
  const kb = kinds.get(b);
  if (!ka || !kb || a === b) return null;
  const pair = canLink(ka, kb) ? { from: a, to: b } : canLink(kb, ka) ? { from: b, to: a } : null;
  return pair && !pb.links.some((l) => l.from === pair.from && l.to === pair.to) ? pair : null;
}

export function addLink(pb: Playbook, from: string, to: string, note?: string): Playbook {
  if (pb.links.some((l) => l.from === from && l.to === to)) return pb;
  return { ...pb, links: [...pb.links, { from, to, ...(note ? { note } : {}) }] };
}

/** Links two cards, or removes their link if they have one. Null if they can't be linked. */
export function toggleLink(pb: Playbook, kinds: Map<string, CardKind>, a: string, b: string): { pb: Playbook; link: Playbook["links"][number]; added: boolean } | null {
  const i = pb.links.findIndex((l) => (l.from === a && l.to === b) || (l.from === b && l.to === a));
  if (i >= 0) return { pb: removeLink(pb, i), link: pb.links[i]!, added: false };
  const link = orient(pb, kinds, a, b);
  return link && { pb: addLink(pb, link.from, link.to), link, added: true };
}

/** Cards that can never be linked with `cardId`: those in its own column. */
export function unlinkable(cards: Iterable<LinkCard>, cardId: string): Set<string> {
  const all = [...cards];
  const kind = all.find((c) => c.id === cardId)?.kind;
  return new Set(all.filter((c) => c.kind === kind && c.id !== cardId).map((c) => c.id));
}

/** An empty note removes it. */
export const setNote = (pb: Playbook, index: number, note: string): Playbook => ({
  ...pb,
  links: pb.links.map((l, i) => {
    if (i !== index) return l;
    const { note: _old, ...rest } = l;
    return note ? { ...rest, note } : rest;
  }),
});

export const removeLink = (pb: Playbook, index: number): Playbook => ({ ...pb, links: pb.links.filter((_, i) => i !== index) });

/** Cards that can be linked with `cardId` (either direction), likely ones first, then by name. */
export function candidates(pb: Playbook, snapshot: Snapshot, cardId: string): LinkCard[] {
  const cards = cardsOf(pb, snapshot);
  const kinds = new Map(cards.map((c) => [c.id, c.kind]));
  const me = pb.boards.find((b) => b.id === cardId);
  const likely = new Set<string>();
  if (me) {
    likelyLinks(me, pb.boards).forEach((id) => likely.add(id));
    pb.boards.forEach((b) => likelyLinks(b, pb.boards).includes(me.id) && likely.add(b.id));
  }
  return cards
    .filter((c) => orient(pb, kinds, cardId, c.id))
    .sort((a, b) => Number(likely.has(b.id)) - Number(likely.has(a.id)) || a.name.localeCompare(b.name))
    .map((c) => ({ ...c, ...(likely.has(c.id) ? { likely: true } : {}) }));
}

/** Matches a card by its name or any of its units' names, ignoring case and punctuation. */
export const matches = (c: LinkCard, query: string) => {
  const q = norm(query);
  return !q || [c.name, ...c.units].some((n) => norm(n).includes(q));
};

/** Adds a starting condition for a game-data id, kind taken from the data. Returns the playbook and the condition's id (the existing one if already added). */
export function addCondition(pb: Playbook, snapshot: Snapshot, ref: string, newId: string): { pb: Playbook; id: string } {
  const have = pb.startingConditions.find((c) => c.ref === ref);
  if (have) return { pb, id: have.id };
  const item = snapshot.items[ref];
  const kind = item ? (item.kind === "emblem" ? "emblem" : item.kind === "artifact" ? "artifact" : "item") : snapshot.augments[ref]?.kind === "hero" ? "heroAugment" : "augment";
  return { pb: { ...pb, startingConditions: [...pb.startingConditions, { id: newId, kind, ref }] }, id: newId };
}

/** Removes a starting condition with its links and skipped suggestions. */
export const deleteCondition = (pb: Playbook, id: string): Playbook => ({
  ...pb,
  startingConditions: pb.startingConditions.filter((c) => c.id !== id),
  links: pb.links.filter((l) => l.from !== id),
  skippedSuggestions: pb.skippedSuggestions.filter((s) => s.condition !== id),
});
