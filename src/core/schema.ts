import { z } from "zod";
import { canLink, type CardKind } from "./link";

// One schema for the playbook, the game-data snapshot, the alias list and the
// published-set setting. Every load goes through a parse function below.

const id = z.string().min(1);

export const tiers = ["S", "A", "B", "C"] as const;
export const TierSchema = z.enum(tiers);
export type Tier = z.infer<typeof TierSchema>;

const HolderSchema = z.object({
  unit: id,
  items: z.array(id).max(3),
});

const PositionSchema = z.object({
  unit: id,
  row: z.number().int().min(0).max(3),
  col: z.number().int().min(0).max(6),
});

const BoardSchema = z
  .object({
    id,
    kind: z.enum(["opener", "transition", "comp"]),
    name: z.string().min(1),
    tier: TierSchema.optional(),
    units: z.array(id),
    carries: z.array(HolderSchema),
    tanks: z.array(HolderSchema),
    notes: z.string().optional(),
    positioning: z.array(PositionSchema).optional(),
  })
  .superRefine((b, ctx) => {
    if (b.kind === "transition" && b.tier !== undefined) {
      ctx.addIssue({ code: "custom", path: ["tier"], message: "a transition has no tier" });
    }
    if (b.kind !== "transition" && b.tier === undefined) {
      ctx.addIssue({ code: "custom", path: ["tier"], message: `tier is required on a ${b.kind}` });
    }
    for (const list of ["carries", "tanks"] as const) {
      b[list].forEach((h, i) => {
        if (!b.units.includes(h.unit)) {
          ctx.addIssue({ code: "custom", path: [list, i, "unit"], message: `"${h.unit}" is not in the board's units` });
        }
      });
    }
    if (b.kind !== "comp" && b.positioning !== undefined) {
      ctx.addIssue({ code: "custom", path: ["positioning"], message: "only a comp has positioning" });
    }
  });
export type Board = z.infer<typeof BoardSchema>;

const StartingConditionSchema = z.object({
  id,
  kind: z.enum(["item", "emblem", "augment", "heroAugment", "artifact"]),
  ref: id,
});
export type StartingCondition = z.infer<typeof StartingConditionSchema>;

const LinkSchema = z.object({ from: id, to: id, note: z.string().optional() });

export const PlaybookSchema = z
  .object({
    set: z.number().int().positive(),
    boards: z.array(BoardSchema),
    startingConditions: z.array(StartingConditionSchema),
    links: z.array(LinkSchema),
    skippedSuggestions: z.array(z.object({ condition: id, board: id })),
    // `version` is the Data Dragon version the icon was last seen in; older files lack it.
    lastKnown: z.record(id, z.object({ name: z.string(), icon: z.string(), version: z.string().optional() })),
    // What the maintainer last reviewed, per Worth a look flag key (see flags.ts). A flag is raised
    // while the current data differs from this, so it survives refreshes until handled.
    // Older files may still carry a `dismissedFlags` list; it is unused and dropped on parse.
    reviewed: z.record(id, z.string()).default({}),
  })
  .superRefine((p, ctx) => {
    const seen = new Set<string>();
    const kinds = new Map<string, CardKind>();
    for (const [list, items] of [["boards", p.boards], ["startingConditions", p.startingConditions]] as const) {
      items.forEach((item, i) => {
        if (seen.has(item.id)) {
          ctx.addIssue({ code: "custom", path: [list, i, "id"], message: `duplicate id "${item.id}"` });
        }
        seen.add(item.id);
        kinds.set(item.id, "kind" in item && list === "boards" ? (item.kind as CardKind) : "starting");
      });
    }
    p.links.forEach((l, i) => {
      for (const end of ["from", "to"] as const) {
        if (!seen.has(l[end])) {
          ctx.addIssue({ code: "custom", path: ["links", i, end], message: `no card with id "${l[end]}"` });
        }
      }
      const from = kinds.get(l.from);
      const to = kinds.get(l.to);
      if (from && to && !canLink(from, to)) {
        ctx.addIssue({ code: "custom", path: ["links", i], message: `a link must run rightwards, but ${from} "${l.from}" to ${to} "${l.to}" does not` });
      }
    });
  });
export type Playbook = z.infer<typeof PlaybookSchema>;

export const SnapshotSchema = z.object({
  set: z.number().int().positive(),
  ddragonVersion: z.string().min(1),
  patch: z.string().min(1),
  license: z.string().min(1),
  units: z.record(
    id,
    z.object({
      name: z.string(),
      cost: z.number().int().min(1),
      icon: z.string(),
      traits: z.array(id),
      unmatched: z.boolean().optional(),
    }),
  ),
  traits: z.record(id, z.object({ name: z.string(), icon: z.string(), kind: z.enum(["origin", "class"]) })),
  items: z.record(
    id,
    z.object({
      name: z.string(),
      icon: z.string(),
      kind: z.enum(["component", "completed", "emblem", "artifact"]),
      recipe: z.tuple([id, id]).optional(),
    }),
  ),
  augments: z.record(
    id,
    z.object({ name: z.string(), icon: z.string(), description: z.string(), kind: z.enum(["augment", "hero"]) }),
  ),
});
export type Snapshot = z.infer<typeof SnapshotSchema>;

export const AliasesSchema = z.object({ aliases: z.record(z.string().min(1), id) });
export type Aliases = z.infer<typeof AliasesSchema>;

export const SettingSchema = z.object({ publishedSet: z.number().int().positive() });
export type Setting = z.infer<typeof SettingSchema>;

export class ValidationError extends Error {
  constructor(file: string, issues: z.core.$ZodIssue[]) {
    super(`${file} is invalid:\n` + issues.map((i) => `  ${i.path.join(".") || "(file)"}: ${i.message}`).join("\n"));
    this.name = "ValidationError";
  }
}

function parser<T>(schema: z.ZodType<T>, defaultFile: string) {
  return (raw: unknown, file: string = defaultFile): T => {
    const result = schema.safeParse(raw);
    if (!result.success) throw new ValidationError(file, result.error.issues);
    return result.data;
  };
}

export const parsePlaybook = parser(PlaybookSchema, "playbook");
export const parseSnapshot = parser(SnapshotSchema, "snapshot");
export const parseAliases = parser(AliasesSchema, "aliases");
export const parseSetting = parser(SettingSchema, "setting");
