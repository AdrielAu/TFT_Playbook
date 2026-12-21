import type { Playbook } from "./schema";

export type Trace = { cards: Set<string>; links: Set<number> };

/** A card with only its direct links and the cards at their other ends. */
export function neighbours(playbook: Playbook, cardId: string): Trace {
  const cards = new Set([cardId]);
  const links = new Set<number>();
  playbook.links.forEach((l, i) => {
    if (l.from !== cardId && l.to !== cardId) return;
    links.add(i);
    cards.add(l.from).add(l.to);
  });
  return { cards, links };
}

// The Path of a card: everything upstream (what leads to it) and downstream (what it leads to),
// following links through Transitions or straight past them. `links` holds indices into playbook.links.
export function trace(playbook: Playbook, cardId: string): Trace {
  const cards = new Set([cardId]);
  const links = new Set<number>();
  for (const [near, far] of [["from", "to"], ["to", "from"]] as const) {
    const queue = [cardId];
    for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
      playbook.links.forEach((l, i) => {
        if (l[near] !== id) return;
        links.add(i);
        if (!cards.has(l[far])) {
          cards.add(l[far]);
          queue.push(l[far]);
        }
      });
    }
  }
  return { cards, links };
}
