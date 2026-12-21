import type { Snapshot } from "./schema";

// A new board's name: its carry's most shared trait, then the carry ("Jazz Kayle").
export function defaultName(units: string[], carry: string | undefined, snapshot: Snapshot): string {
  if (!carry) return "";
  const unit = snapshot.units[carry];
  if (!unit) return carry;
  let best: string | undefined;
  let bestCount = 0;
  for (const t of unit.traits) {
    const count = units.filter((u) => snapshot.units[u]?.traits.includes(t)).length;
    if (count > bestCount) [best, bestCount] = [t, count];
  }
  const trait = best && snapshot.traits[best]?.name;
  return trait ? `${trait} ${unit.name}` : unit.name;
}

// First guess at roles: the costliest unit carries, the next costliest tanks
// (the carry tanks alone on a one-unit board). Ties keep board order.
export function guessRoles(units: string[], snapshot: Snapshot): { carry?: string; tank?: string } {
  const byCost = units
    .map((u, i) => ({ u, i, cost: snapshot.units[u]?.cost ?? 0 }))
    .sort((a, b) => b.cost - a.cost || a.i - b.i)
    .map((x) => x.u);
  const carry = byCost[0];
  const tank = byCost[1] ?? carry;
  return { ...(carry ? { carry } : {}), ...(tank ? { tank } : {}) };
}
