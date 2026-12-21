import { conditionKind, resolve, table, type RefKind } from "./resolve";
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
  /** Worth a look only: the state the flag was raised against; dismissing records it as reviewed. */
  seen?: string;
};

const sameSet = (a: string[], b: string[]) => [...a].sort().join("\n") === [...b].sort().join("\n");
export const itemsOf = (b: Board) => [...new Set([...b.carries, ...b.tanks].flatMap((h) => h.items))];

type Watch = { key: string; target: string; fp: string; message: string };

// Everything on a board whose change deserves a look, with a fingerprint of its current state.
function watched(playbook: Playbook, s: Snapshot): Watch[] {
  const out: Watch[] = [];
  for (const b of playbook.boards) {
    for (const u of b.units) {
      const now = s.units[u];
      if (now) out.push({ key: `look:unit:${u}@${b.id}`, target: b.id, fp: `${now.cost}|${[...now.traits].sort().join(",")}`, message: `${now.name} changed its cost or traits (${b.name})` });
    }
    for (const i of itemsOf(b)) {
      const recipe = s.items[i]?.recipe;
      if (recipe) out.push({ key: `look:recipe:${i}@${b.id}`, target: b.id, fp: [...recipe].sort().join(","), message: `${s.items[i]!.name} changed its recipe (${b.name})` });
    }
  }
  return out;
}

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

  // Worth a look: the current data differs from what was last reviewed. The review baseline is
  // stored per flag (accept records it, dismissing and editing a board move it to now); where
  // none is stored yet, the previous snapshot stands in for it.
  const before = new Map((previous ? watched(playbook, previous) : []).map((w) => [w.key, w.fp]));
  for (const w of watched(playbook, snapshot)) {
    const base = playbook.reviewed[w.key] ?? before.get(w.key);
    if (base !== undefined && base !== w.fp) out.push({ key: w.key, level: "look", target: w.target, message: w.message, seen: w.fp });
  }
  // A unit the wiki has not matched yet keeps its last traits, which may be out of date (story 82).
  // Dismissing records this Data Dragon version, so the next refresh raises it again if it is still unmatched.
  for (const b of playbook.boards) {
    for (const u of b.units) {
      const now = snapshot.units[u];
      const key = `look:unmatched:${u}@${b.id}`;
      const seen = `unmatched@${snapshot.ddragonVersion}`;
      if (now?.unmatched && playbook.reviewed[key] !== seen) {
        out.push({ key, level: "look", target: b.id, message: `${now.name} is not matched by the wiki yet, so its traits may be out of date (${b.name})`, seen });
      }
    }
  }
  return out;
}

const settle = (p: Playbook, fs: Flag[]): Playbook => ({
  ...p,
  reviewed: { ...p.reviewed, ...Object.fromEntries(fs.flatMap((f) => (f.seen === undefined ? [] : [[f.key, f.seen]]))) },
});

/** Dismiss one Worth a look flag. Must fix flags can't be dismissed, so this leaves them be. */
export const dismissFlag = (p: Playbook, flag: Flag): Playbook => settle(p, [flag]);

/** Editing a board settles its Worth a look flags. */
export const acknowledgeBoard = (p: Playbook, snapshot: Snapshot, previous: Snapshot | null, boardId: string): Playbook =>
  settle(p, flags(p, snapshot, previous).filter((f) => f.target === boardId));

/** Run on the old snapshot when a refresh is accepted. Records the review baseline for anything
 *  that has none yet, so flags raised by this refresh survive the next ones, and copies the name,
 *  icon and version of everything used into lastKnown so it can show greyed out once it leaves. */
export function rememberUsed(p: Playbook, snapshot: Snapshot): Playbook {
  const lastKnown = { ...p.lastKnown };
  const note = (kind: RefKind, id: string) => {
    const row = table(kind, snapshot)[id] as { name: string; icon: string } | undefined;
    if (row) lastKnown[id] = { name: row.name, icon: row.icon, version: snapshot.ddragonVersion };
  };
  for (const b of p.boards) {
    b.units.forEach((u) => note("unit", u));
    itemsOf(b).forEach((i) => note("item", i));
  }
  for (const c of p.startingConditions) note(conditionKind(c), c.ref);
  // shortcut: baselines of removed boards are never pruned; harmless, revisit if files grow.
  const reviewed = { ...p.reviewed };
  for (const w of watched(p, snapshot)) reviewed[w.key] ??= w.fp;
  return { ...p, lastKnown, reviewed };
}
