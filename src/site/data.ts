import { loadPublished } from "../core/dataset";
import setting from "../../data/setting.json";
import aliases from "../../data/aliases.json";

// Bundled at build time from committed files only; nothing is fetched. Only the published set's
// files are loaded, so a newer set that is committed but not live stays out of the page.
const modules = import.meta.glob("../../data/sets/*/*.json", { import: "default" });
const prefix = `../../data/sets/${setting.publishedSet}/`;
const files = Object.fromEntries(
  await Promise.all(
    Object.entries(modules)
      .filter(([path]) => path.startsWith(prefix))
      .map(async ([path, load]) => [path.replace("../../data/", ""), await load()] as const),
  ),
);

export const dataset = loadPublished({ setting, aliases, files });
