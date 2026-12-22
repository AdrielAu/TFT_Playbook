import { conditionKind, resolve, type Resolved } from "./resolve";
import { tiers, type Playbook, type Snapshot, type StartingCondition, type Tier } from "./schema";

// A unit on a card; `items` are its Carry items (empty for units that are not a carry).
export type CardUnit = { unit: Resolved; carry: boolean; items: Resolved[] };
export type Card = { id: string; name: string; tier?: Tier; units: CardUnit[]; condition?: Resolved; category?: Category };
export type Category = StartingCondition["kind"];
export type Column = { title: string; cards: Card[] };
export type Columns = {
  startingConditions: Column;
  openers: Column;
  transitions: Column;
  comps: Column;
};

// The categories of the Starting conditions column, top to bottom.
export const categories: Array<{ kind: Category; label: string }> = [
  { kind: "item", label: "Items" },
  { kind: "emblem", label: "Emblems" },
  { kind: "augment", label: "Augments" },
  { kind: "heroAugment", label: "Hero augments" },
  { kind: "artifact", label: "Artifacts" },
];
const categoryRank = (c: Card) => categories.findIndex((g) => g.kind === c.category);

// S, A, B, C, then file order. Array.prototype.sort is stable, so cards of one
// tier (and cards with no tier) keep the order they have in the file.
const rank = (tier: Tier | undefined) => (tier ? tiers.indexOf(tier) : tiers.length);

function boardCards(playbook: Playbook, snapshot: Snapshot, kind: "opener" | "transition" | "comp"): Card[] {
  return playbook.boards
    .filter((b) => b.kind === kind)
    .map((b) => ({
      id: b.id,
      name: b.name,
      ...(b.tier ? { tier: b.tier } : {}),
      units: b.units.map((u) => {
        const carry = b.carries.find((c) => c.unit === u);
        return {
          unit: resolve("unit", u, playbook, snapshot),
          carry: !!carry,
          items: (carry?.items ?? []).map((i) => resolve("item", i, playbook, snapshot)),
        };
      }),
    }))
    .sort((a, b) => rank(a.tier) - rank(b.tier));
}

// The Compact card's order: Carries first, each group in file order. Returns a new array; the card keeps file order.
export function compactUnits(units: CardUnit[]): CardUnit[] {
  return [...units.filter((u) => u.carry), ...units.filter((u) => !u.carry)];
}

export function buildColumns(playbook: Playbook, snapshot: Snapshot): Columns {
  return {
    startingConditions: {
      title: "Starting conditions",
      // By category, then by name: the file order means nothing to a reader.
      cards: playbook.startingConditions
        .map((c): Card => {
          const condition = resolve(conditionKind(c), c.ref, playbook, snapshot);
          return { id: c.id, name: condition.name, units: [], condition, category: c.kind };
        })
        .sort((a, b) => categoryRank(a) - categoryRank(b) || a.name.localeCompare(b.name)),
    },
    openers: { title: "Openers", cards: boardCards(playbook, snapshot, "opener") },
    transitions: { title: "Transitions", cards: boardCards(playbook, snapshot, "transition") },
    comps: { title: "Late-game comps", cards: boardCards(playbook, snapshot, "comp") },
  };
}
