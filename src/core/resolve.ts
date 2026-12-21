import type { Playbook, Snapshot, StartingCondition } from "./schema";

export type RefKind = "unit" | "item" | "augment" | "trait";

export type Resolved = {
  id: string;
  name: string;
  /** Unit cost; absent for non-units and for units that left the game. */
  cost?: number;
  /** True when the id is no longer in the game data (name and icon are last known). */
  gone: boolean;
  /** Data Dragon CDN URL, versioned; absent when nothing is known about the id. */
  iconUrl?: string;
};

const folder: Record<RefKind, string> = {
  unit: "tft-champion",
  item: "tft-item",
  augment: "tft-augment",
  trait: "tft-trait",
};

const table = (kind: RefKind, s: Snapshot): Record<string, { name: string; icon: string; cost?: number }> =>
  ({ unit: s.units, item: s.items, augment: s.augments, trait: s.traits })[kind];

export function iconUrl(version: string, kind: RefKind, file: string): string {
  return `https://ddragon.leagueoflegends.com/cdn/${version}/img/${folder[kind]}/${file}`;
}

export function resolve(kind: RefKind, id: string, playbook: Playbook, snapshot: Snapshot): Resolved {
  const current = table(kind, snapshot)[id];
  if (current) {
    return {
      id,
      name: current.name,
      ...(current.cost !== undefined ? { cost: current.cost } : {}),
      gone: false,
      iconUrl: iconUrl(snapshot.ddragonVersion, kind, current.icon),
    };
  }
  const last = playbook.lastKnown[id];
  if (last) return { id, name: last.name, gone: true, iconUrl: iconUrl(snapshot.ddragonVersion, kind, last.icon) };
  return { id, name: id, gone: true };
}

// A starting condition points at an item (item, emblem, artifact) or an augment (augment, hero augment).
export const conditionKind = (c: StartingCondition): RefKind =>
  c.kind === "augment" || c.kind === "heroAugment" ? "augment" : "item";
