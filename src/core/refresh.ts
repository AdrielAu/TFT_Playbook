import { z } from "zod";
import { parseSnapshot, ValidationError, type Aliases, type Snapshot } from "./schema";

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
  // New units have no traits until the wiki fills them in (#22); they are flagged unmatched.
  unmatchedUnits: string[];
  // Id habits that stopped holding, and Data Dragon items that were left out. Shown to the maintainer.
  habitWarnings: string[];
};
export type Proposal = {
  snapshot: Snapshot;
  summary: Summary;
  // The set number found in the unit ids, and whether it differs from the current snapshot's set.
  // seam (#25): new-set handling builds on this.
  detectedSet: number | null;
  newSet: boolean;
};

export type RefreshInput = { snapshot: Snapshot; aliases: Aliases; ddragon: DdragonRaw };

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

export function buildProposal({ snapshot: old, ddragon }: RefreshInput): Proposal {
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

  const units: Snapshot["units"] = {};
  for (const [id, c] of Object.entries(champion.data)) {
    const n = setOf(id);
    if (n === null) unnumbered.push(id);
    else sets.set(n, (sets.get(n) ?? 0) + 1);
    const was = old.units[id];
    if (!was) unmatchedUnits.push(id);
    units[id] = {
      name: c.name,
      cost: c.cost,
      icon: c.image.icon ?? c.image.full,
      traits: was?.traits ?? [],
      ...(was ? (was.unmatched ? { unmatched: true } : {}) : { unmatched: true }),
    };
  }
  const detectedSet = [...sets].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  if (unnumbered.length) habitWarnings.push(`Unit ids with no set number: ${unnumbered.join(", ")}`);
  if (sets.size > 1) habitWarnings.push(`Unit ids carry more than one set number: ${[...sets.keys()].join(", ")}`);

  const ignored = Object.keys(item.data).filter((id) => !id.startsWith("DA_"));
  if (ignored.length) habitWarnings.push(`Items left out because their id does not start with DA_: ${ignored.join(", ")}`);
  const items: Snapshot["items"] = {};
  for (const [id, i] of Object.entries(item.data)) {
    if (!id.startsWith("DA_")) continue;
    const kind = itemKind(id);
    const recipe = kind === "completed" ? old.items[id]?.recipe : undefined; // seam (#22): wiki recipes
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
    traits[id] = { name: t.name, icon: t.image.full, kind: old.traits[id]?.kind ?? "origin" };
  }

  // seam (#22): wiki unit traits, item recipes and the alias list apply to units/items here.
  const proposed = parseSnapshot({ ...old, ddragonVersion: version, units, items, augments: newAugments, traits }, "proposed snapshot");

  const summary: Summary = { ...diff(old, proposed), unmatchedUnits, habitWarnings };
  return { snapshot: proposed, summary, detectedSet, newSet: detectedSet !== null && detectedSet !== old.set };
}

const groups = [
  ["unit", "units"],
  ["item", "items"],
  ["augment", "augments"],
  ["trait", "traits"],
] as const;

function diff(a: Snapshot, b: Snapshot): Pick<Summary, "added" | "removed" | "renamed" | "costChanges"> {
  const out: ReturnType<typeof diff> = { added: [], removed: [], renamed: [], costChanges: [] };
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
  }
  return out;
}

// Accepting stamps the patch label (such as 19.2) on the proposal. The label is typed by the maintainer.
export function accept(proposal: Proposal, patch: string): Snapshot {
  const label = patch.trim();
  if (!/^\d+\.\d+$/.test(label)) throw new Error(`"${patch}" is not a patch label like 19.2`);
  return parseSnapshot({ ...proposal.snapshot, patch: label }, "accepted snapshot");
}
