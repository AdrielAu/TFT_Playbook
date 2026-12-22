import { conditionKind, resolve, type Resolved } from "./resolve";
import type { Playbook, Snapshot } from "./schema";

export type TraitCount = { trait: Resolved; count: number };

// shortcut: the snapshot has no trait breakpoints, so "active" means every trait
// at least one unit has, with its count. Add breakpoints when the refresh stores them.
export function activeTraits(unitIds: string[], playbook: Playbook, snapshot: Snapshot): TraitCount[] {
  const counts = new Map<string, number>();
  for (const unit of new Set(unitIds)) {
    for (const t of snapshot.units[unit]?.traits ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  return [...counts]
    .map(([id, count]) => ({ trait: resolve("trait", id, playbook, snapshot), count }))
    .sort((a, b) => b.count - a.count || a.trait.name.localeCompare(b.trait.name));
}

export type DetailUnit = { unit: Resolved; traits: Resolved[] };
export type Holder = { unit: Resolved; items: Resolved[] };
/** `condition`: the other end is a starting condition, which has no details to open. */
export type DetailLink = { id: string; name: string; note?: string; condition?: true };
export type Details = {
  id: string;
  name: string;
  kind: "opener" | "transition" | "comp";
  tier?: string;
  units: DetailUnit[];
  carries: Holder[];
  tanks: Holder[];
  traits: TraitCount[];
  notes?: string;
  linksIn: DetailLink[];
  linksOut: DetailLink[];
  /** Comps only: where each unit stands on the 4-by-7 board. */
  positioning?: { unit: Resolved; row: number; col: number }[];
};

// Details for a board card; undefined for a starting condition or an unknown id.
export function buildDetails(playbook: Playbook, snapshot: Snapshot, id: string): Details | undefined {
  const board = playbook.boards.find((b) => b.id === id);
  if (!board) return undefined;
  const unit = (u: string) => resolve("unit", u, playbook, snapshot);
  const holder = (h: { unit: string; items: string[] }): Holder => ({
    unit: unit(h.unit),
    items: h.items.map((i) => resolve("item", i, playbook, snapshot)),
  });
  const name = (cardId: string) => {
    const c = playbook.startingConditions.find((sc) => sc.id === cardId);
    return c ? resolve(conditionKind(c), c.ref, playbook, snapshot).name : (playbook.boards.find((b) => b.id === cardId)?.name ?? cardId);
  };
  const link = (cardId: string, note?: string): DetailLink => ({
    id: cardId,
    name: name(cardId),
    ...(note ? { note } : {}),
    ...(playbook.startingConditions.some((c) => c.id === cardId) ? { condition: true } : {}),
  });
  return {
    id: board.id,
    name: board.name,
    kind: board.kind,
    ...(board.tier ? { tier: board.tier } : {}),
    units: board.units.map((u) => ({
      unit: unit(u),
      traits: (snapshot.units[u]?.traits ?? []).map((t) => resolve("trait", t, playbook, snapshot)),
    })),
    carries: board.carries.map(holder),
    tanks: board.tanks.map(holder),
    traits: activeTraits(board.units, playbook, snapshot),
    ...(board.notes ? { notes: board.notes } : {}),
    linksIn: playbook.links.filter((l) => l.to === id).map((l) => link(l.from, l.note)),
    linksOut: playbook.links.filter((l) => l.from === id).map((l) => link(l.to, l.note)),
    ...(board.positioning ? { positioning: board.positioning.map((p) => ({ ...p, unit: unit(p.unit) })) } : {}),
  };
}
