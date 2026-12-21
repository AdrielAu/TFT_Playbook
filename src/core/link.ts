import type { Board } from "./schema";

// Links run rightwards across the four chart columns, and may skip columns.
export type CardKind = "starting" | "opener" | "transition" | "comp";
const order: CardKind[] = ["starting", "opener", "transition", "comp"];

export const canLink = (from: CardKind, to: CardKind) => order.indexOf(from) < order.indexOf(to);

export const SHARED_UNITS = 3;

/** Ids of boards worth offering as link targets: shared units >= 3, most shared first. */
export function likelyLinks(board: Board, boards: Board[]): string[] {
  return boards
    .filter((b) => b.id !== board.id && canLink(board.kind, b.kind))
    .map((b) => ({ id: b.id, shared: b.units.filter((u) => board.units.includes(u)).length }))
    .filter((x) => x.shared >= SHARED_UNITS)
    .sort((a, b) => b.shared - a.shared)
    .map((x) => x.id);
}
