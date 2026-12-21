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

// Only the published set is loaded, so a broken draft of a new set cannot take the site down.
export function loadPublished(raw: RawData): Dataset {
  const setting = parseSetting(raw.setting, "setting.json");
  const aliases = parseAliases(raw.aliases, "aliases.json");
  const dir = `sets/${setting.publishedSet}`;
  const playbookPath = `${dir}/playbook.json`;
  const snapshotPath = `${dir}/snapshot.json`;
  const rawPlaybook = raw.files[playbookPath];
  const rawSnapshot = raw.files[snapshotPath];
  if (rawPlaybook === undefined) throw new Error(`no playbook for published set ${setting.publishedSet} (${playbookPath})`);
  if (rawSnapshot === undefined) throw new Error(`no snapshot for published set ${setting.publishedSet} (${snapshotPath})`);

  const playbook = parsePlaybook(rawPlaybook, playbookPath);
  const snapshot = parseSnapshot(rawSnapshot, snapshotPath);
  for (const [path, set] of [[playbookPath, playbook.set], [snapshotPath, snapshot.set]] as const) {
    if (set !== setting.publishedSet) {
      throw new Error(`${path} is for set ${set} but sits in the folder for set ${setting.publishedSet}`);
    }
  }
  const previousPath = `${dir}/previous.json`;
  const previous = raw.files[previousPath] === undefined ? null : parseSnapshot(raw.files[previousPath], previousPath);
  if (previous && previous.set !== setting.publishedSet) throw new Error(`${previousPath} is for set ${previous.set}`);
  return { setting, aliases, playbook, snapshot, previous };
}
