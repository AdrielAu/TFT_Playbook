import { nameOf } from "./resolve";
import { tiers, type Playbook, type Snapshot, type Tier } from "./schema";

export type Card = { id: string; name: string; tier?: Tier };
export type Column = { title: string; cards: Card[] };
export type Columns = {
  startingConditions: Column;
  openers: Column;
  transitions: Column;
  comps: Column;
};

// S, A, B, C, then file order. Array.prototype.sort is stable, so cards of one
// tier (and cards with no tier) keep the order they have in the file.
const rank = (tier: Tier | undefined) => (tier ? tiers.indexOf(tier) : tiers.length);

function boardCards(playbook: Playbook, kind: "opener" | "transition" | "comp"): Card[] {
  return playbook.boards
    .filter((b) => b.kind === kind)
    .map((b) => ({ id: b.id, name: b.name, ...(b.tier ? { tier: b.tier } : {}) }))
    .sort((a, b) => rank(a.tier) - rank(b.tier));
}

export function buildColumns(playbook: Playbook, snapshot: Snapshot): Columns {
  return {
    startingConditions: {
      title: "Starting conditions",
      cards: playbook.startingConditions.map((c) => ({ id: c.id, name: nameOf(c.ref, playbook, snapshot) })),
    },
    openers: { title: "Openers", cards: boardCards(playbook, "opener") },
    transitions: { title: "Transitions", cards: boardCards(playbook, "transition") },
    comps: { title: "Late-game comps", cards: boardCards(playbook, "comp") },
  };
}
