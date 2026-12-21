import type { Card, Columns } from "./columns";
import { highlight } from "./pick";
import type { Playbook } from "./schema";
import { trace } from "./trace";

// The same change to every column's cards.
function mapCards(columns: Columns, f: (cards: Card[], key: keyof Columns) => Card[]): Columns {
  const keys = Object.keys(columns) as Array<keyof Columns>;
  return Object.fromEntries(keys.map((key) => [key, { ...columns[key], cards: f(columns[key].cards, key) }])) as Columns;
}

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
  return mapCards(columns, (cards) => [...cards].sort((a, b) => rank(a.id) - rank(b.id)));
}

// While linking or while a sheet is open the cards must not move under the pointer: show `columns`
// in the order `shown` had. A card `shown` did not have sits just after the card before it in the usual order.
export function keepOrder(columns: Columns, shown: Columns): Columns {
  return mapCards(columns, (cards, key) => {
    const was = new Map(shown[key].cards.map((c, i) => [c.id, i]));
    let at = -0.5;
    const place = new Map(cards.map((c) => [c.id, (at = was.get(c.id) ?? at + 0.001)]));
    return [...cards].sort((a, b) => place.get(a.id)! - place.get(b.id)!);
  });
}
