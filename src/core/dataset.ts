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
export type Dataset = { setting: Setting; aliases: Aliases; playbook: Playbook; snapshot: Snapshot };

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
  return { setting, aliases, playbook, snapshot };
}
