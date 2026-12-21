import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";

// The public site's data, as one virtual module. It holds the setting, the aliases and the files of
// the published set only. (An import.meta.glob over data/sets/* would put every set's files in dist,
// used or not, so a draft of a new set would be published by the build.)
export const VIRTUAL_ID = "virtual:published-data";

function publishedFiles(dataDir: string): string[] {
  const setting = JSON.parse(readFileSync(join(dataDir, "setting.json"), "utf8")) as { publishedSet: number };
  const dir = `sets/${setting.publishedSet}`;
  const files = ["playbook.json", "snapshot.json", "previous.json"].map((f) => `${dir}/${f}`).filter((f) => existsSync(join(dataDir, f)));
  return ["setting.json", "aliases.json", ...files];
}

export function publishedDataModule(dataDir: string): { code: string; files: string[] } {
  const files = publishedFiles(dataDir);
  const json = (f: string) => JSON.parse(readFileSync(join(dataDir, f), "utf8")) as unknown;
  const raw = {
    setting: json("setting.json"),
    aliases: json("aliases.json"),
    files: Object.fromEntries(files.filter((f) => f.startsWith("sets/")).map((f) => [f, json(f)])),
  };
  return { code: `export default JSON.parse(${JSON.stringify(JSON.stringify(raw))});\n`, files: files.map((f) => join(dataDir, f)) };
}

export const publishedData = (dataDir: string): Plugin => ({
  name: "published-data",
  resolveId: (id) => (id === VIRTUAL_ID ? `\0${VIRTUAL_ID}` : undefined),
  load(id) {
    if (id !== `\0${VIRTUAL_ID}`) return undefined;
    const { code, files } = publishedDataModule(dataDir);
    files.forEach((f) => this.addWatchFile(f));
    return code;
  },
});
