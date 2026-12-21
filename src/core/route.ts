import type { Columns } from "./columns";
import { highlight } from "./pick";
import type { Playbook } from "./schema";
import { trace } from "./trace";

// The display order that brings a route together. Display only: the playbook is never changed.
// A traced card puts the cards on its Path first in each column. With no trace, cards reached by
// more picks come first, then the other matches, then the rest. Within each group the usual order
// (tier, then file order) holds, because Array.prototype.sort is stable. Nothing is dropped.
export function displayOrder(columns: Columns, playbook: Playbook, picks: string[], focus: string | null): Columns {
  let rank: (id: string) => number;
  if (focus) {
    const path = trace(playbook, focus).cards;
    rank = (id) => (path.has(id) ? 0 : 1);
  } else if (picks.length > 0) {
    const { counts } = highlight(playbook, picks);
    rank = (id) => picks.length - (counts.get(id) ?? 0); // 0 picks reaching it ranks last
  } else {
    return columns;
  }
  const sorted = ([key, col]: [string, Columns[keyof Columns]]) =>
    [key, { ...col, cards: [...col.cards].sort((a, b) => rank(a.id) - rank(b.id)) }] as const;
  return Object.fromEntries(Object.entries(columns).map(sorted)) as Columns;
}

// While linking or while a sheet is open the cards must not move under the pointer: show `columns`
// in the order `shown` had. A card `shown` did not have sits just after the card before it in the usual order.
export function keepOrder(columns: Columns, shown: Columns): Columns {
  const sorted = ([key, col]: [string, Columns[keyof Columns]]) => {
    const was = new Map(shown[key as keyof Columns].cards.map((c, i) => [c.id, i]));
    let at = -0.5;
    const place = new Map(col.cards.map((c) => [c.id, (at = was.get(c.id) ?? at + 0.001)]));
    return [key, { ...col, cards: [...col.cards].sort((a, b) => place.get(a.id)! - place.get(b.id)!) }] as const;
  };
  return Object.fromEntries(Object.entries(columns).map(sorted)) as Columns;
}
