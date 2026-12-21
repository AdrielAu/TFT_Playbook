import {
  parseAliases,
  parsePlaybook,
  parseSetting,
  parseSnapshot,
  type Aliases,
  type Playbook,
  type Setting,
  type Snapshot,
} from "./schema";

// Raw, unvalidated file contents. `files` is keyed by path inside data/,
// e.g. "sets/19/playbook.json". Callers (Vite glob, fs, tests) just supply JSON.
export type RawData = { setting: unknown; aliases: unknown; files: Record<string, unknown> };
// `previous` is the snapshot before the last accepted refresh (previous.json, committed with the set),
// so flags can be worked out from committed files alone. Null until a refresh has been accepted.
export type Dataset = { setting: Setting; aliases: Aliases; playbook: Playbook; snapshot: Snapshot; previous: Snapshot | null };

// Loads one set. The site passes none (the published set only, so a broken draft of a new set cannot
// take it down); the editor passes the set it is working on, which may be an unpublished one.
export function loadSet(raw: RawData, set?: number): Dataset {
  const setting = parseSetting(raw.setting, "setting.json");
  const aliases = parseAliases(raw.aliases, "aliases.json");
  const set_ = set ?? setting.publishedSet;
  const label = set_ === setting.publishedSet ? "published set" : "set";
  const dir = `sets/${set_}`;
  const playbookPath = `${dir}/playbook.json`;
  const snapshotPath = `${dir}/snapshot.json`;
  const rawPlaybook = raw.files[playbookPath];
  const rawSnapshot = raw.files[snapshotPath];
  if (rawPlaybook === undefined) throw new Error(`no playbook for ${label} ${set_} (${playbookPath})`);
  if (rawSnapshot === undefined) throw new Error(`no snapshot for ${label} ${set_} (${snapshotPath})`);

  const playbook = parsePlaybook(rawPlaybook, playbookPath);
  const snapshot = parseSnapshot(rawSnapshot, snapshotPath);
  for (const [path, set] of [[playbookPath, playbook.set], [snapshotPath, snapshot.set]] as const) {
    if (set !== set_) {
      throw new Error(`${path} is for set ${set} but sits in the folder for set ${set_}`);
    }
  }
  const previousPath = `${dir}/previous.json`;
  const previous = raw.files[previousPath] === undefined ? null : parseSnapshot(raw.files[previousPath], previousPath);
  if (previous && previous.set !== set_) throw new Error(`${previousPath} is for set ${previous.set}`);
  return { setting, aliases, playbook, snapshot, previous };
}
