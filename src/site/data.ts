import { loadPublished } from "../core/dataset";
import setting from "../../data/setting.json";
import aliases from "../../data/aliases.json";

// Bundled at build time from committed files only; nothing is fetched.
const modules = import.meta.glob("../../data/sets/*/*.json", { eager: true, import: "default" });
const files = Object.fromEntries(
  Object.entries(modules).map(([path, json]) => [path.replace("../../data/", ""), json]),
);

export const dataset = loadPublished({ setting, aliases, files });
