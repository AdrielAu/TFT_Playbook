import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { accept, buildProposal, carryOver, freshPlaybook, fetchDdragon, latestVersion, newerVersion, type DdragonRaw } from "../src/core/refresh";
import { parseAliases, parsePlaybook, parseSnapshot, type Snapshot } from "../src/core/schema";

const fixture = (name: string): unknown => JSON.parse(readFileSync(`tests/fixtures/ddragon/${name}.json`, "utf8"));
const raw = (v: string): DdragonRaw => ({
  champion: fixture(`${v}-tft-champion`),
  item: fixture(`${v}-tft-item`),
  augments: fixture(`${v}-tft-augments`),
  trait: fixture(`${v}-tft-trait`),
});
const seed = () => parseSnapshot(JSON.parse(readFileSync("tests/fixtures/data/sets/19/snapshot.json", "utf8")));
const aliases = () => parseAliases(JSON.parse(readFileSync("tests/fixtures/data/aliases.json", "utf8")));

// The snapshot as it stood after refreshing on 16.23.1.
const on2323 = (): Snapshot => buildProposal({ snapshot: seed(), aliases: aliases(), ddragon: raw("16.23.1") }).snapshot;

describe("refresh from 16.23.1 to 16.24.1", () => {
  const p = buildProposal({ snapshot: on2323(), aliases: aliases(), ddragon: raw("16.24.1") });

  it("reports what was removed, renamed and added", () => {
    expect(p.summary.removed).toEqual([{ category: "item", id: "DA_Manager19_Emblem", name: "Manager Emblem" }]);
    expect(p.summary.renamed).toEqual([
      { category: "item", id: "DA_CrownguardRadiant", from: "Prismatic Crownguard", to: "Radiant Crownguard" },
      { category: "augment", id: "DA_PandorasBox", from: "Pandora's Box", to: "Supercombobulator" },
    ]);
    expect(p.summary.added).toEqual([
      { category: "augment", id: "DA_19_HundredPercentChanceOfSlay", name: expect.any(String) },
    ]);
  });
  it("stamps the new Data Dragon version", () => {
    expect(p.snapshot.ddragonVersion).toBe("16.24.1");
    expect(p.snapshot.items["DA_CrownguardRadiant"]!.name).toBe("Radiant Crownguard");
    expect(p.snapshot.items["DA_Manager19_Emblem"]).toBeUndefined();
  });
});

const edit = (v: string, fn: (r: any) => void): DdragonRaw => {
  const r = structuredClone(raw(v)) as any;
  fn(r);
  return r;
};
const run = (ddragon: DdragonRaw, snapshot = on2323()) => buildProposal({ snapshot, aliases: aliases(), ddragon });

describe("what carries over", () => {
  it("keeps unit traits, item recipes and everything else already known", () => {
    const old = on2323();
    const p = run(raw("16.24.1"), old);
    expect(p.snapshot.units["DA_Ashe19"]!.traits).toEqual(old.units["DA_Ashe19"]!.traits);
    expect(p.snapshot.items["DA_GuinsoosRageblade"]!.recipe).toEqual(old.items["DA_GuinsoosRageblade"]!.recipe);
    expect(p.snapshot.traits["DA_Bodyguard19"]!.kind).toBe(old.traits["DA_Bodyguard19"]!.kind);
    expect(p.summary.unmatchedUnits).toEqual([]);
  });
  it("adds a new unit with no traits and marks it unmatched", () => {
    const old = on2323();
    delete old.units["DA_Ashe19"];
    const p = run(raw("16.24.1"), old);
    expect(p.summary.added).toContainEqual({ category: "unit", id: "DA_Ashe19", name: "Ashe" });
    expect(p.summary.unmatchedUnits).toEqual(["DA_Ashe19"]);
    expect(p.snapshot.units["DA_Ashe19"]).toMatchObject({ traits: [], unmatched: true });
  });
  it("keeps the unmatched mark on a unit that was already unmatched", () => {
    const old = on2323();
    old.units["DA_Ashe19"]!.unmatched = true;
    expect(run(raw("16.24.1"), old).snapshot.units["DA_Ashe19"]!.unmatched).toBe(true);
  });
});

describe("unit cost changes", () => {
  it("reports a cost change and applies it", () => {
    const d = edit("16.24.1", (r) => (r.champion.data["DA_Ashe19"].cost = 4));
    const p = run(d);
    expect(p.summary.costChanges).toEqual([{ id: "DA_Ashe19", name: "Ashe", from: 2, to: 4 }]);
    expect(p.snapshot.units["DA_Ashe19"]!.cost).toBe(4);
  });
  it("reports a removed unit", () => {
    const d = edit("16.24.1", (r) => delete r.champion.data["DA_Ashe19"]);
    expect(run(d).summary.removed).toContainEqual({ category: "unit", id: "DA_Ashe19", name: "Ashe" });
  });
});

describe("id habits", () => {
  it("sorts items and hero augments by id habit", () => {
    const s = run(raw("16.24.1")).snapshot;
    expect(s.items["DA_Artifact_LichBane"]!.kind).toBe("artifact");
    expect(s.items["DA_Component_BFSword"]!.kind).toBe("component");
    expect(s.items["DA_Pentakill19_Emblem"]!.kind).toBe("emblem");
    expect(s.augments["DA_Olaf19_HeroAugment"]!.kind).toBe("hero");
    expect(s.augments["DA_PandorasBox"]!.kind).toBe("augment");
  });
  it("is quiet while the habits hold, and leaves out items outside the DA_ habit", () => {
    const p = run(raw("16.24.1"));
    expect(p.summary.habitWarnings).toEqual([expect.stringContaining("TFT_Emblem_CHANGEME")]);
    expect(p.snapshot.items["TFT_Emblem_CHANGEME"]).toBeUndefined();
  });
  it("warns when artifacts or hero augments can no longer be found", () => {
    const d = edit("16.24.1", (r) => {
      for (const k of Object.keys(r.item.data)) if (k.startsWith("DA_Artifact")) delete r.item.data[k];
      for (const k of Object.keys(r.augments.data)) if (k.endsWith("_HeroAugment")) delete r.augments.data[k];
    });
    const w = run(d).summary.habitWarnings.join("\n");
    expect(w).toMatch(/DA_Artifact/);
    expect(w).toMatch(/_HeroAugment/);
  });
  it("warns when a unit id has no set number or the set numbers differ", () => {
    const d = edit("16.24.1", (r) => {
      r.champion.data["DA_Ashe"] = { ...r.champion.data["DA_Ashe19"], id: "DA_Ashe" };
      r.champion.data["DA_Zed20"] = { ...r.champion.data["DA_Ashe19"], id: "DA_Zed20" };
    });
    const w = run(d).summary.habitWarnings.join("\n");
    expect(w).toMatch(/no set number: DA_Ashe/);
    expect(w).toMatch(/more than one set number: 19, 20/);
  });
});

describe("set number", () => {
  it("finds the set in the unit ids, including DA_19_Ahri", () => {
    const p = run(raw("16.24.1"));
    expect(p.detectedSet).toBe(19);
    expect(p.newSet).toBe(false);
  });
  it("says a new set was detected when the unit ids move on", () => {
    const d = edit("16.24.1", (r) => {
      for (const [k, v] of Object.entries<any>(r.champion.data)) {
        delete r.champion.data[k];
        r.champion.data[k.replace("19", "20")] = { ...v, id: k.replace("19", "20") };
      }
    });
    const p = run(d);
    expect(p.detectedSet).toBe(20);
    expect(p.newSet).toBe(true);
  });
});

describe("text kept for display", () => {
  it("strips tags and odd whitespace from augment text", () => {
    const d = edit("16.24.1", (r) => (r.augments.data["DA_PandorasBox"].description = "Gain <rules>a\u00a0free</rules>\r\nitem.  "));
    expect(run(d).snapshot.augments["DA_PandorasBox"]!.description).toBe("Gain a free item.");
  });
});

describe("bad input and bad output", () => {
  it("rejects a malformed Data Dragon file and names it", () => {
    const d = edit("16.24.1", (r) => (r.item.data = "nope"));
    expect(() => run(d)).toThrow(/tft-item\.json is invalid/);
  });
  it("rejects files of different versions", () => {
    const d = edit("16.24.1", (r) => (r.trait.version = "16.23.1"));
    expect(() => run(d)).toThrow(/version 16\.23\.1/);
  });
  it("rejects a snapshot the schema would not accept, such as a zero cost", () => {
    const d = edit("16.24.1", (r) => (r.champion.data["DA_Ashe19"].cost = 0));
    expect(() => run(d)).toThrow(/proposed snapshot is invalid/);
  });
});

describe("accepting", () => {
  it("stamps the patch label and keeps the Data Dragon version", () => {
    const s = accept(run(raw("16.24.1")), " 19.3 ");
    expect(s).toMatchObject({ patch: "19.3", ddragonVersion: "16.24.1" });
  });
  it("rejects a label that is not like 19.2", () => {
    for (const bad of ["", "19", "patch 19.2", "19.2.1"]) expect(() => accept(run(raw("16.24.1")), bad)).toThrow(/patch label/);
  });
});

describe("fetching is passed in", () => {
  const files = (url: string): unknown => {
    const m = /cdn\/([\d.]+)\/data\/en_US\/tft-(\w+)\.json$/.exec(url);
    return m ? fixture(`${m[1]}-tft-${m[2]}`) : url.endsWith("/api/versions.json") ? fixture("versions") : undefined;
  };
  it("pulls the four files for a version", async () => {
    const urls: string[] = [];
    const d = await fetchDdragon(async (u) => (urls.push(u), files(u)), "16.24.1");
    expect(urls.sort()).toEqual(
      ["champion", "item", "augments", "trait"]
        .map((f) => `https://ddragon.leagueoflegends.com/cdn/16.24.1/data/en_US/tft-${f}.json`)
        .sort(),
    );
    expect(run(d).snapshot.ddragonVersion).toBe("16.24.1");
  });
  it("finds the latest version and tells if the snapshot is behind", async () => {
    const latest = await latestVersion(async (u) => files(u));
    expect(latest).toBe("16.24.1");
    expect(newerVersion(latest, { ...seed(), ddragonVersion: "16.23.1" })).toBe("16.24.1");
    expect(newerVersion(latest, seed())).toBeNull();
  });
  it("rejects a malformed version list", async () => {
    await expect(latestVersion(async () => ({ oops: 1 }))).rejects.toThrow(/version list/);
  });
});

describe("fresh playbook for a new set", () => {
  const cond = (id: string, kind: string, ref: string) => ({ id, kind, ref });
  const old = parsePlaybook({
    set: 19,
    boards: [{ id: "b1", kind: "opener", name: "B", tier: "S", units: ["DA_Ashe19"], carries: [], tanks: [] }],
    startingConditions: [
      cond("c-kept", "item", "DA_Item_Kept"),
      cond("c-gone", "item", "DA_Item_Gone"),
      cond("c-emblem", "emblem", "DA_Item_Kept"),
      cond("c-aug", "augment", "DA_Aug"),
    ],
    links: [{ from: "c-kept", to: "b1" }],
    skippedSuggestions: [{ condition: "c-kept", board: "b1" }],
    lastKnown: { DA_Ashe19: { name: "Ashe", icon: "a.png" } },
    reviewed: { x: "y" },
  });
  const next = { ...seed(), set: 20, items: { DA_Item_Kept: { name: "K", icon: "k.png", kind: "completed" as const, recipe: undefined } } };

  it("keeps only item starting conditions whose ids still exist, and nothing else", () => {
    const fresh = freshPlaybook(old, next);
    expect(fresh.set).toBe(20);
    expect(fresh.startingConditions).toEqual([cond("c-kept", "item", "DA_Item_Kept")]);
    expect(fresh).toMatchObject({ boards: [], links: [], skippedSuggestions: [], lastKnown: {}, reviewed: {} });
  });
  it("reports before the start what carries over, what does not and why, and whether item ids survived", () => {
    const oldSnap = { ...seed(), items: {
      DA_Item_Kept: { name: "Kept Blade", icon: "k.png", kind: "completed" as const },
      DA_Item_Gone: { name: "Gone Blade", icon: "g.png", kind: "completed" as const },
      DA_Comp: { name: "Comp", icon: "c.png", kind: "component" as const },
    }, augments: { DA_Aug: { name: "Big Aug", icon: "a.png", description: "", kind: "augment" as const } } };
    const r = carryOver(old, oldSnap, next);
    expect(r.completedItems).toEqual({ kept: 1, total: 2 });
    expect(r.kept).toEqual(["Kept Blade"]);
    expect(r.dropped.map((d) => d.name)).toEqual(["Gone Blade", "Kept Blade", "Big Aug"]);
    expect(r.dropped[0]!.why).toMatch(/id is not in the new set/);
    expect(r.dropped[1]!.why).toMatch(/only plain items/);
    expect(r.boardsLeftBehind).toBe(1);
  });
  it("does not change the old playbook", () => {
    const before = JSON.stringify(old);
    freshPlaybook(old, next);
    expect(JSON.stringify(old)).toBe(before);
  });
});
