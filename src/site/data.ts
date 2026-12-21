import { loadSet, type RawData } from "../core/dataset";
import raw from "virtual:published-data";

// Bundled at build time from committed files only; nothing is fetched. The virtual module
// (scripts/published-data.ts) holds only the published set's files, so a newer set that is
// committed but not live stays out of the build.
export const dataset = loadSet(raw as RawData);
