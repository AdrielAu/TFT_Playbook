import type { Card, Columns } from "./columns";

// The same change to every column's cards.
function mapCards(columns: Columns, f: (cards: Card[], key: keyof Columns) => Card[]): Columns {
  const keys = Object.keys(columns) as Array<keyof Columns>;
  return Object.fromEntries(keys.map((key) => [key, { ...columns[key], cards: f(columns[key].cards, key) }])) as Columns;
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
