import { resolve, type RefKind, type Resolved } from "./resolve";
import type { Playbook, Snapshot } from "./schema";

export type CatalogTab = { label: string; entries: Resolved[] };

// Everything a player can pick, by tab. Reads the game-data snapshot, so it lists things the playbook does not use yet.
export function buildCatalog(playbook: Playbook, snapshot: Snapshot): CatalogTab[] {
  const list = (kind: RefKind, table: Record<string, { name: string }>, keep: (id: string) => boolean = () => true) =>
    Object.keys(table)
      .filter(keep)
      .map((id) => resolve(kind, id, playbook, snapshot))
      .sort((a, b) => a.name.localeCompare(b.name));
  const item = (k: string) => (id: string) => snapshot.items[id]?.kind === k;
  const aug = (k: string) => (id: string) => snapshot.augments[id]?.kind === k;
  return [
    { label: "Items", entries: list("item", snapshot.items, item("completed")) },
    { label: "Emblems", entries: list("item", snapshot.items, item("emblem")) },
    { label: "Augments", entries: list("augment", snapshot.augments, aug("augment")) },
    { label: "Hero augments", entries: list("augment", snapshot.augments, aug("hero")) },
    { label: "Artifacts", entries: list("item", snapshot.items, item("artifact")) },
    { label: "Units", entries: list("unit", snapshot.units) },
  ];
}
