import { conditionKind, resolve, type RefKind } from "./resolve";
import type { Board, Playbook, Snapshot } from "./schema";

// What a patch broke in the playbook. Pure: it reads the playbook and two snapshots, so the
// editor and the publish check (CI, from committed files) get the same answer.

export type Flag = {
  /** Stable per cause and card, so a dismissal can name it. */
  key: string;
  level: "must" | "look";
  /** The board or starting condition card it belongs to. */
  target: string;
  message: string;
};

const sameSet = (a: string[], b: string[]) => [...a].sort().join("\n") === [...b].sort().join("\n");
const itemsOf = (b: Board) => [...new Set([...b.carries, ...b.tanks].flatMap((h) => h.items))];
const table = (kind: RefKind, s: Snapshot): Record<string, unknown> => ({ unit: s.units, item: s.items, augment: s.augments, trait: s.traits })[kind];

export function flags(playbook: Playbook, snapshot: Snapshot, previous: Snapshot | null): Flag[] {
  const out: Flag[] = [];
  const name = (kind: RefKind, id: string) => resolve(kind, id, playbook, snapshot).name;
  const gone = (kind: RefKind, id: string, target: string, label: string) =>
    table(kind, snapshot)[id] === undefined &&
    out.push({ key: `must:gone:${id}@${target}`, level: "must", target, message: `${name(kind, id)} left the game (${label})` });

  for (const b of playbook.boards) {
    for (const u of b.units) {
      gone("unit", u, b.id, b.name);
      const now = snapshot.units[u];
      if (b.kind === "opener" && now && now.cost >= 4) {
        out.push({ key: `must:cost:${u}@${b.id}`, level: "must", target: b.id, message: `${now.name} now costs ${now.cost}, too much for an opener (${b.name})` });
      }
    }
    for (const i of itemsOf(b)) gone("item", i, b.id, b.name);
  }
  for (const c of playbook.startingConditions) gone(conditionKind(c), c.ref, c.id, "starting condition");

  if (previous) {
    for (const b of playbook.boards) {
      for (const u of b.units) {
        const was = previous.units[u];
        const now = snapshot.units[u];
        if (was && now && (was.cost !== now.cost || !sameSet(was.traits, now.traits))) {
          out.push({ key: `look:unit:${u}@${b.id}`, level: "look", target: b.id, message: `${now.name} changed its ${was.cost !== now.cost ? "cost" : "traits"} (${b.name})` });
        }
      }
      for (const i of itemsOf(b)) {
        const was = previous.items[i]?.recipe;
        const now = snapshot.items[i]?.recipe;
        if (was && now && !sameSet(was, now)) {
          out.push({ key: `look:recipe:${i}@${b.id}`, level: "look", target: b.id, message: `${snapshot.items[i]!.name} changed its recipe (${b.name})` });
        }
      }
    }
  }

  // A Worth a look flag stays quiet only for the snapshot it was dismissed against.
  const quiet = new Set(playbook.dismissedFlags.filter((d) => d.snapshotVersion === snapshot.ddragonVersion).map((d) => d.flagKey));
  return out.filter((f) => f.level === "must" || !quiet.has(f.key));
}

const dismissing = (p: Playbook, fs: Flag[], snapshot: Snapshot): Playbook => {
  const add = fs.filter((f) => f.level === "look").map((f) => ({ flagKey: f.key, snapshotVersion: snapshot.ddragonVersion }));
  const keep = p.dismissedFlags.filter((d) => !add.some((a) => a.flagKey === d.flagKey));
  return { ...p, dismissedFlags: [...keep, ...add] };
};

/** Dismiss one Worth a look flag. Must fix flags can't be dismissed, so this leaves them be. */
export const dismissFlag = (p: Playbook, flag: Flag, snapshot: Snapshot): Playbook => dismissing(p, [flag], snapshot);

/** Editing a board settles its Worth a look flags. */
export const acknowledgeBoard = (p: Playbook, snapshot: Snapshot, previous: Snapshot | null, boardId: string): Playbook =>
  dismissing(p, flags(p, snapshot, previous).filter((f) => f.target === boardId), snapshot);

/** Copies the name and icon of everything the playbook uses from `snapshot` into lastKnown,
 *  so it can still show greyed out once a later refresh drops it. Run on the old snapshot at accept. */
export function rememberUsed(p: Playbook, snapshot: Snapshot): Playbook {
  const lastKnown = { ...p.lastKnown };
  const note = (kind: RefKind, id: string) => {
    const row = table(kind, snapshot)[id] as { name: string; icon: string } | undefined;
    if (row) lastKnown[id] = { name: row.name, icon: row.icon };
  };
  for (const b of p.boards) {
    b.units.forEach((u) => note("unit", u));
    itemsOf(b).forEach((i) => note("item", i));
  }
  for (const c of p.startingConditions) note(conditionKind(c), c.ref);
  return { ...p, lastKnown };
}
