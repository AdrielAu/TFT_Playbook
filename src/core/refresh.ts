import { z } from "zod";
import { parsePlaybook, parseSnapshot, ValidationError, type Aliases, type Playbook, type Snapshot } from "./schema";
import { conditionKind, resolve } from "./resolve";
import type { WikiData } from "./wiki";

// The patch refresh as a pure pipeline: raw source data in, a proposed snapshot and a change
// summary out. Nothing here fetches or writes; the editor server does that around it.
// Sources plug in as stages inside buildProposal (marked "seam" below).

export const DDRAGON = "https://ddragon.leagueoflegends.com";
export const versionsUrl = `${DDRAGON}/api/versions.json`;
export const ddragonFiles = ["champion", "item", "augments", "trait"] as const;
export const ddragonUrl = (version: string, file: (typeof ddragonFiles)[number]) =>
  `${DDRAGON}/cdn/${version}/data/en_US/tft-${file}.json`;

export type DdragonRaw = Record<(typeof ddragonFiles)[number], unknown>;
export type FetchJson = (url: string) => Promise<unknown>;

const Envelope = <T extends z.ZodType>(entry: T) =>
  z.object({
    version: z.string().min(1),
    data: z.record(z.string(), entry),
  });
const Image = z.object({ full: z.string().min(1), icon: z.string().min(1).optional() });
const Named = z.object({ id: z.string().min(1), name: z.string().min(1), image: Image });
const ChampionEnvelope = Envelope(Named.extend({ cost: z.number() }));
const NamedEnvelope = Envelope(Named);
const AugmentEnvelope = Envelope(Named.extend({ description: z.string() }));

function check<T>(schema: z.ZodType<T>, value: unknown, file: string): T {
  const r = schema.safeParse(value);
  if (!r.success) throw new ValidationError(file, r.error.issues);
  return r.data;
}

export type Category = "unit" | "item" | "augment" | "trait";
export type Summary = {
  added: { category: Category; id: string; name: string }[];
  removed: { category: Category; id: string; name: string }[];
  renamed: { category: Category; id: string; from: string; to: string }[];
  costChanges: { id: string; name: string; from: number; to: number }[];
  // Units the wiki did not match this time (new units have no traits until it does). They keep their last good traits.
  unmatchedUnits: string[];
  // Trait and recipe changes against the last good data, as display names.
  traitChanges: { id: string; name: string; from: string[]; to: string[] }[];
  recipeChanges: { id: string; name: string; from: [string, string]; to: [string, string] }[];
  // Completed items and emblems with no recipe after the refresh (radiants are skipped).
  itemsWithoutRecipe: string[];
  // Id habits that stopped holding, and Data Dragon items that were left out. Shown to the maintainer.
  habitWarnings: string[];
};
export type Proposal = {
  snapshot: Snapshot;
  summary: Summary;
  // The set number found in the unit ids, and whether it differs from the current snapshot's set.
  detectedSet: number | null;
  newSet: boolean;
};

// wiki is absent only in tests of the Data Dragon stage; the editor always supplies it.
export type RefreshInput = { snapshot: Snapshot; aliases: Aliases; ddragon: DdragonRaw; wiki?: WikiData };

export async function fetchDdragon(fetchJson: FetchJson, version: string): Promise<DdragonRaw> {
  const [champion, item, augments, trait] = await Promise.all(ddragonFiles.map((f) => fetchJson(ddragonUrl(version, f))));
  return { champion, item, augments, trait };
}

export async function latestVersion(fetchJson: FetchJson): Promise<string> {
  const versions = check(z.array(z.string().min(1)).min(1), await fetchJson(versionsUrl), "Data Dragon version list");
  return versions[0]!;
}

// The newer Data Dragon version, or null when the snapshot is already on the latest.
export const newerVersion = (latest: string, snapshot: Snapshot) => (latest !== snapshot.ddragonVersion ? latest : null);

// Item kinds come from id habits; when a habit stops holding, buildProposal says so.
const isArtifact = (id: string) => id.startsWith("DA_Artifact");
const isHeroAugment = (id: string) => id.endsWith("_HeroAugment");
const itemKind = (id: string): Snapshot["items"][string]["kind"] =>
  isArtifact(id) ? "artifact" : id.startsWith("DA_Component_") ? "component" : id.endsWith("_Emblem") ? "emblem" : "completed";

// DA_Gnar19 and DA_Seraphine19_Indie give 19; DA_19_Ahri gives 19.
const setOf = (unitId: string): number | null => {
  const m = /^DA_(\d+)_/.exec(unitId) ?? /(\d+)(?:_[A-Za-z]+)?$/.exec(unitId);
  return m ? Number(m[1]) : null;
};

// Wiki markup and Data Dragon tags are not text: strip them from anything kept for display.
const cleanText = (s: string) =>
  s.replace(/<[^>]*>/g, "").replace(/[\s\u00a0]+/g, " ").trim();

// Finds the Data Dragon id for a wiki display name: the alias list first, then an exact name, then
// a name that differs only in case. A name that several Data Dragon entries share is not guessed.
function nameLookup(aliases: Aliases, entries: [id: string, name: string][]) {
  const exact = new Map<string, string[]>();
  const lower = new Map<string, string[]>();
  for (const [id, name] of entries) {
    exact.set(name, [...(exact.get(name) ?? []), id]);
    lower.set(name.toLowerCase(), [...(lower.get(name.toLowerCase()) ?? []), id]);
  }
  const ids = new Set(entries.map(([id]) => id));
  const only = (l: string[] | undefined) => (l?.length === 1 ? l[0] : undefined);
  return {
    idFor: (wikiName: string) => {
      const a = aliases.aliases[wikiName];
      if (a !== undefined && ids.has(a)) return a;
      return only(exact.get(wikiName)) ?? only(lower.get(wikiName.toLowerCase()));
    },
    // Wiki names to try for a Data Dragon entry: its aliases, then its own name when that name is unique.
    wikiNamesFor: (id: string, name: string) => [
      ...Object.entries(aliases.aliases).filter(([, v]) => v === id).map(([k]) => k),
      ...(exact.get(name)?.length === 1 ? [name] : []),
    ],
  };
}

export function buildProposal({ snapshot: old, ddragon, aliases, wiki }: RefreshInput): Proposal {
  const champion = check(ChampionEnvelope, ddragon.champion, "tft-champion.json");
  const item = check(NamedEnvelope, ddragon.item, "tft-item.json");
  const augments = check(AugmentEnvelope, ddragon.augments, "tft-augments.json");
  const trait = check(NamedEnvelope, ddragon.trait, "tft-trait.json");
  const version = champion.version;
  for (const [name, env] of [["tft-item", item], ["tft-augments", augments], ["tft-trait", trait]] as const) {
    if (env.version !== version) throw new Error(`${name} is version ${env.version} but tft-champion is ${version}`);
  }

  const habitWarnings: string[] = [];
  const sets = new Map<number, number>();
  const unnumbered: string[] = [];
  const unmatchedUnits: string[] = [];

  for (const id of Object.keys(champion.data)) {
    const n = setOf(id);
    if (n === null) unnumbered.push(id);
    else sets.set(n, (sets.get(n) ?? 0) + 1);
  }
  const detectedSet = [...sets].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  // seam (#22): wiki unit traits. A unit the wiki does not match keeps its last good traits.
  const traitLookup = nameLookup(aliases, Object.entries(trait.data).map(([id, t]) => [id, t.name]));
  const unitLookup = nameLookup(aliases, Object.entries(champion.data).map(([id, c]) => [id, c.name]));
  const wikiTraitKinds = new Map<string, "origin" | "class">();
  const wikiTraitsFor = (id: string, name: string): string[] | null => {
    if (!wiki) return null;
    const set = String(setOf(id) ?? detectedSet);
    for (const wikiName of unitLookup.wikiNamesFor(id, name)) {
      const entry = wiki.units[wikiName]?.[set];
      if (!entry) continue;
      const found: string[] = [];
      for (const [kind, names] of [["origin", entry.origin], ["class", entry.class]] as const) {
        for (const traitName of names) {
          const traitId = traitLookup.idFor(traitName);
          if (!traitId) {
            habitWarnings.push(`Wiki trait "${traitName}" on ${name} (${id}) matches no Data Dragon trait; add an alias`);
            return null;
          }
          found.push(traitId);
          if (!wikiTraitKinds.has(traitId)) wikiTraitKinds.set(traitId, kind);
        }
      }
      return found;
    }
    return null;
  };

  const units: Snapshot["units"] = {};
  for (const [id, c] of Object.entries(champion.data)) {
    const was = old.units[id];
    const fromWiki = wikiTraitsFor(id, c.name);
    const unmatched = wiki ? fromWiki === null : !was || was.unmatched === true;
    if (unmatched && (wiki || !was)) unmatchedUnits.push(id);
    units[id] = {
      name: c.name,
      cost: c.cost,
      icon: c.image.icon ?? c.image.full,
      traits: fromWiki ?? was?.traits ?? [],
      ...(unmatched ? { unmatched: true } : {}),
    };
  }
  if (unnumbered.length) habitWarnings.push(`Unit ids with no set number: ${unnumbered.join(", ")}`);
  if (sets.size > 1) habitWarnings.push(`Unit ids carry more than one set number: ${[...sets.keys()].join(", ")}`);

  const ignored = Object.keys(item.data).filter((id) => !id.startsWith("DA_"));
  if (ignored.length) habitWarnings.push(`Items left out because their id does not start with DA_: ${ignored.join(", ")}`);
  const items: Snapshot["items"] = {};
  const daItems = Object.entries(item.data).filter(([id]) => id.startsWith("DA_"));
  const componentLookup = nameLookup(aliases, daItems.filter(([id]) => itemKind(id) === "component").map(([id, i]) => [id, i.name]));
  const itemLookup = nameLookup(aliases, daItems.map(([id, i]) => [id, i.name]));
  // seam (#22): wiki recipes. Only completed items and emblems have one; no wiki recipe keeps the last good one.
  const wikiRecipeFor = (id: string, name: string): [string, string] | undefined => {
    if (!wiki) return undefined;
    for (const wikiName of itemLookup.wikiNamesFor(id, name)) {
      const names = wiki.items[wikiName];
      if (!names) continue;
      const ids = names.map((n) => componentLookup.idFor(n));
      const missing = names.filter((_, k) => !ids[k]);
      if (missing.length) {
        habitWarnings.push(`Wiki recipe for ${name} (${id}) uses ${missing.map((m) => `"${m}"`).join(", ")}, which matches no Data Dragon component; add an alias`);
        return undefined;
      }
      return ids as [string, string];
    }
    return undefined;
  };
  const itemsWithoutRecipe: string[] = [];
  for (const [id, i] of daItems) {
    const kind = itemKind(id);
    const hasRecipe = kind === "completed" || kind === "emblem";
    const recipe = hasRecipe ? (wikiRecipeFor(id, i.name) ?? old.items[id]?.recipe) : undefined;
    if (wiki && hasRecipe && !recipe && !/radiant/i.test(id + i.name)) itemsWithoutRecipe.push(id);
    items[id] = { name: i.name, icon: i.image.full, kind, ...(recipe ? { recipe } : {}) };
  }
  const kinds = Object.values(items).map((i) => i.kind);
  if (!kinds.includes("artifact")) habitWarnings.push("No item id starts with DA_Artifact any more, so no artifacts were found");
  if (!kinds.includes("component")) habitWarnings.push("No item id starts with DA_Component_ any more, so no components were found");
  if (!kinds.includes("emblem")) habitWarnings.push("No item id ends with _Emblem any more, so no emblems were found");
  if (!Object.keys(augments.data).some(isHeroAugment)) {
    habitWarnings.push("No augment id ends with _HeroAugment any more, so no hero augments were found");
  }

  const newAugments: Snapshot["augments"] = {};
  for (const [id, a] of Object.entries(augments.data)) {
    newAugments[id] = { name: a.name, icon: a.image.full, description: cleanText(a.description), kind: isHeroAugment(id) ? "hero" : "augment" };
  }

  const traits: Snapshot["traits"] = {};
  for (const [id, t] of Object.entries(trait.data)) {
    // shortcut: a new trait is called an origin until the wiki unit data (#22) says which it is.
    traits[id] = { name: t.name, icon: t.image.full, kind: old.traits[id]?.kind ?? wikiTraitKinds.get(id) ?? "origin" };
  }

  const proposed = parseSnapshot({ ...old, ddragonVersion: version, units, items, augments: newAugments, traits }, "proposed snapshot");

  const summary: Summary = { ...diff(old, proposed), unmatchedUnits, itemsWithoutRecipe, habitWarnings };
  return { snapshot: proposed, summary, detectedSet, newSet: detectedSet !== null && detectedSet !== old.set };
}

const groups = [
  ["unit", "units"],
  ["item", "items"],
  ["augment", "augments"],
  ["trait", "traits"],
] as const;

function diff(a: Snapshot, b: Snapshot): Pick<Summary, "added" | "removed" | "renamed" | "costChanges" | "traitChanges" | "recipeChanges"> {
  const out: ReturnType<typeof diff> = { added: [], removed: [], renamed: [], costChanges: [], traitChanges: [], recipeChanges: [] };
  const traitName = (id: string) => b.traits[id]?.name ?? a.traits[id]?.name ?? id;
  const itemName = (id: string) => b.items[id]?.name ?? a.items[id]?.name ?? id;
  for (const [category, key] of groups) {
    const before: Record<string, { name: string }> = a[key];
    const after: Record<string, { name: string }> = b[key];
    for (const id of Object.keys(after).sort()) {
      const was = before[id];
      if (!was) out.added.push({ category, id, name: after[id]!.name });
      else if (was.name !== after[id]!.name) out.renamed.push({ category, id, from: was.name, to: after[id]!.name });
    }
    for (const id of Object.keys(before).sort()) {
      if (!after[id]) out.removed.push({ category, id, name: before[id]!.name });
    }
  }
  for (const id of Object.keys(b.units).sort()) {
    const was = a.units[id];
    if (was && was.cost !== b.units[id]!.cost) out.costChanges.push({ id, name: b.units[id]!.name, from: was.cost, to: b.units[id]!.cost });
    // A unit that had no traits yet is being filled in, not changed.
    const now = b.units[id]!.traits;
    if (was && was.traits.length > 0 && [...was.traits].sort().join() !== [...now].sort().join()) {
      out.traitChanges.push({ id, name: b.units[id]!.name, from: was.traits.map(traitName), to: now.map(traitName) });
    }
  }
  for (const id of Object.keys(b.items).sort()) {
    const was = a.items[id]?.recipe;
    const now = b.items[id]!.recipe;
    if (was && now && [...was].sort().join() !== [...now].sort().join()) {
      out.recipeChanges.push({ id, name: b.items[id]!.name, from: [itemName(was[0]), itemName(was[1])], to: [itemName(now[0]), itemName(now[1])] });
    }
  }
  return out;
}

// Accepting stamps the patch label (such as 19.2) on the proposal. The label is typed by the maintainer.
export function accept(proposal: Proposal, patch: string): Snapshot {
  const label = patch.trim();
  if (!/^\d+\.\d+$/.test(label)) throw new Error(`"${patch}" is not a patch label like 19.2`);
  // A new set's snapshot is for the set the unit ids moved to.
  const set = proposal.newSet && proposal.detectedSet !== null ? proposal.detectedSet : proposal.snapshot.set;
  return parseSnapshot({ ...proposal.snapshot, set, patch: label }, "accepted snapshot");
}

// A starting condition carries into a new set only when it is a plain item whose id still exists there.
const carries = (c: Playbook["startingConditions"][number], next: Snapshot) => c.kind === "item" && next.items[c.ref] !== undefined;

// What a new set would keep from the old one, shown before the maintainer starts it.
export type CarryOver = {
  /** Completed items in the old set whose id is still a completed item in the new one: "did item ids survive". */
  completedItems: { kept: number; total: number };
  kept: string[];
  dropped: { name: string; why: string }[];
  /** Boards are never copied; this is how many are left behind in the old set. */
  boardsLeftBehind: number;
};

export function carryOver(old: Playbook, oldSnapshot: Snapshot, next: Snapshot): CarryOver {
  const completed = Object.entries(oldSnapshot.items).filter(([, i]) => i.kind === "completed");
  const out: CarryOver = {
    completedItems: { kept: completed.filter(([id]) => next.items[id]?.kind === "completed").length, total: completed.length },
    kept: [],
    dropped: [],
    boardsLeftBehind: old.boards.length,
  };
  for (const c of old.startingConditions) {
    const name = resolve(conditionKind(c), c.ref, old, oldSnapshot).name;
    if (carries(c, next)) out.kept.push(name);
    else out.dropped.push({ name, why: c.kind === "item" ? "this item's id is not in the new set" : `only plain items carry over, and this is ${c.kind === "heroAugment" ? "a hero augment" : `an ${c.kind}`}` });
  }
  return out;
}

// The playbook a new set starts with: no boards or links, and only the starting conditions that are
// plain items whose ids still exist in the new set. Emblems, augments and artifacts are left behind.
export function freshPlaybook(old: Playbook, next: Snapshot): Playbook {
  return parsePlaybook({
    set: next.set,
    boards: [],
    startingConditions: old.startingConditions.filter((c) => carries(c, next)),
    links: [],
    skippedSuggestions: [],
    lastKnown: {},
    reviewed: {},
  }, "fresh playbook");
}
