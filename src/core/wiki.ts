import { LuaFactory } from "wasmoon";
import { z } from "zod";
import { ValidationError } from "./schema";

// The League wiki's unit and item data modules (Lua, CC BY-SA 3.0), read at refresh time.
// The Lua is run in wasmoon with no standard library at all, so it has no files, network,
// os, require or load. The modules are plain `return { ... }` tables, which need nothing else.

export const wikiUnitsUrl = "https://wiki.leagueoflegends.com/en-us/Module:TFTUnitData/data?action=raw";
export const wikiItemsUrl = "https://wiki.leagueoflegends.com/en-us/Module:TFTItemData/data?action=raw";
export type FetchText = (url: string) => Promise<string>;

export type WikiUnit = { origin: string[]; class: string[] };
export type WikiData = {
  // unit display name -> set number (as text) -> its traits
  units: Record<string, Record<string, WikiUnit>>;
  // item display name -> recipe component names from the wiki's "Current" entry, or null when it has none
  items: Record<string, [string, string] | null>;
};

// The wiki's modules take well under a second and a few tens of MB; these caps only stop a runaway
// script (an endless loop, a table that grows without end) from hanging or exhausting the editor.
export const LUA_LIMITS = { ms: 10_000, bytes: 256 * 1024 * 1024 };

export async function runLua(source: string, limits: { ms: number; bytes: number } = LUA_LIMITS): Promise<unknown> {
  const engine = await new LuaFactory().createEngine({ openStandardLibs: false, traceAllocations: true });
  engine.global.setMemoryMax(limits.bytes);
  const start = Date.now();
  engine.global.setTimeout(start + limits.ms);
  try {
    return await engine.doString(source);
  } catch (e) {
    // wasmoon's timeout surfaces as a wasm abort; say what actually happened.
    if (Date.now() - start >= limits.ms) throw new Error(`the Lua ran longer than ${limits.ms / 1000}s and was stopped`);
    if (/not enough memory/i.test(String(e))) throw new Error(`the Lua used more than ${Math.round(limits.bytes / 1024 / 1024)} MB and was stopped`);
    throw e;
  } finally {
    try {
      engine.global.close();
    } catch {
      // an aborted engine can't be closed cleanly; it is dropped with its wasm instance
    }
  }
}

// Wiki markup is not text: [[a|b]] gives b, {{name|a|...}} gives a, bold/italic quotes and html tags go.
export function stripMarkup(s: string): string {
  let out = s;
  for (let prev = ""; prev !== out; ) {
    prev = out;
    out = out.replace(/\{\{[^{}|]*(?:\|([^{}|]*)[^{}]*)?\}\}/g, "$1");
  }
  return out
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/'{2,}/g, "")
    .replace(/<[^>]*>/g, "")
    .replace(/[\s\u00a0]+/g, " ")
    .trim();
}

// Lua turns {"a","b"} and {[1]=..,[2]=..} into arrays and sparse tables into objects; read both as objects.
const Table = <T extends z.ZodType>(v: T) =>
  z.preprocess((x) => (Array.isArray(x) ? Object.fromEntries(x.map((e, i) => [String(i + 1), e])) : x), z.record(z.string(), v));
const Names = z.preprocess(
  (x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.values(x) : x),
  z.array(z.string()).transform((a) => a.map(stripMarkup).filter((n) => n !== "")),
);
const UnitEntry = z.object({ origin: Names.default([]), class: Names.default([]) });
const Recipe = z.tuple([z.string(), z.string()]).transform((r) => r.map(stripMarkup) as [string, string]);
const ItemCurrent = z.object({ recipe: Recipe.optional() });

function check<T>(schema: z.ZodType<T>, value: unknown, file: string): T {
  const r = schema.safeParse(value);
  if (!r.success) throw new ValidationError(file, r.error.issues);
  return r.data;
}

async function lua(source: string, file: string): Promise<unknown> {
  try {
    return await runLua(source);
  } catch (e) {
    throw new Error(`${file} could not be read: ${e instanceof Error ? e.message : String(e)}`);
  }
}

export async function parseWiki(src: { units: string; items: string }): Promise<WikiData> {
  const rawUnits = check(Table(Table(z.unknown())), await lua(src.units, "TFTUnitData"), "TFTUnitData");
  const units: WikiData["units"] = {};
  for (const [name, sets] of Object.entries(rawUnits)) {
    units[stripMarkup(name)] = {};
    for (const [set, entry] of Object.entries(sets)) {
      const parsed = UnitEntry.safeParse(entry);
      // Old variants may carry fields we do not read; an entry that is not a table is skipped, not fatal.
      if (parsed.success) units[stripMarkup(name)]![set] = parsed.data;
    }
  }
  const rawItems = check(Table(Table(z.unknown())), await lua(src.items, "TFTItemData"), "TFTItemData");
  const items: WikiData["items"] = {};
  for (const [name, versions] of Object.entries(rawItems)) {
    if (versions["Current"] === undefined) continue;
    items[stripMarkup(name)] = check(ItemCurrent, versions["Current"], `TFTItemData "${name}"`).recipe ?? null;
  }
  return { units, items };
}

export async function fetchWiki(fetchText: FetchText): Promise<WikiData> {
  let units: string, items: string;
  try {
    [units, items] = await Promise.all([fetchText(wikiUnitsUrl), fetchText(wikiItemsUrl)]);
  } catch (e) {
    throw new Error(
      `The League wiki could not be fetched (${e instanceof Error ? e.message : String(e)}). It may be blocking automated requests; nothing was changed, and the last good data is kept.`,
    );
  }
  return parseWiki({ units, items });
}
