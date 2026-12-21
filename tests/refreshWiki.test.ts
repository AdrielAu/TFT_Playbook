import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { buildProposal, type DdragonRaw } from "../src/core/refresh";
import { parseAliases, parseSnapshot, type Aliases, type Snapshot } from "../src/core/schema";
import { parseWiki, type WikiData } from "../src/core/wiki";

const fixture = (name: string): any => JSON.parse(readFileSync(`tests/fixtures/ddragon/${name}.json`, "utf8"));
const raw = (): any => ({
  champion: fixture("16.24.1-tft-champion"),
  item: fixture("16.24.1-tft-item"),
  augments: fixture("16.24.1-tft-augments"),
  trait: fixture("16.24.1-tft-trait"),
});
const seed = () => parseSnapshot(JSON.parse(readFileSync("tests/fixtures/data/sets/19/snapshot.json", "utf8")));
const realAliases = (): Aliases => parseAliases(JSON.parse(readFileSync("tests/fixtures/data/aliases.json", "utf8")));

let wikiData: WikiData;
beforeAll(async () => {
  wikiData = await parseWiki({
    units: readFileSync("tests/fixtures/wiki/TFTUnitData.lua", "utf8"),
    items: readFileSync("tests/fixtures/wiki/TFTItemData.lua", "utf8"),
  });
});
const wiki = () => structuredClone(wikiData);

// A snapshot that knows nothing from the wiki yet: no traits, no recipes.
const bare = (): Snapshot => {
  const s = seed();
  for (const u of Object.values(s.units)) u.traits = [];
  for (const i of Object.values(s.items)) delete i.recipe;
  return s;
};
const run = (o: { snapshot?: Snapshot; ddragon?: DdragonRaw; wiki?: WikiData; aliases?: Aliases } = {}) =>
  buildProposal({ snapshot: o.snapshot ?? bare(), aliases: o.aliases ?? realAliases(), ddragon: o.ddragon ?? raw(), wiki: o.wiki ?? wiki() });

describe("unit traits from the wiki", () => {
  it("fills traits from the wiki entry for the set in the unit ids, origin first", () => {
    const p = run();
    expect(p.snapshot.units["DA_Kayle19"]!.traits).toEqual(["DA_Pentakill19", "DA_Swiftstriker19"]);
    expect(p.snapshot.units["DA_Vayne19"]!.traits).toEqual(["DA_DemonVision19", "DA_Trickshot19"]);
  });
  it("matches wiki names to trait ids through the alias list", () => {
    const w = wiki();
    w.units["Kayle"]!["19"]!.origin = ["The Pentakill Band"]; // a name Data Dragon does not use
    const without = run({ wiki: w });
    expect(without.snapshot.units["DA_Kayle19"]).toMatchObject({ unmatched: true, traits: [] });
    const aliases = { aliases: { ...realAliases().aliases, "The Pentakill Band": "DA_Pentakill19" } };
    expect(run({ wiki: w, aliases }).snapshot.units["DA_Kayle19"]!.traits).toEqual(["DA_Pentakill19", "DA_Swiftstriker19"]);
  });
  it("matches the wiki's HEARTSTEEL and ILLBEATS to Data Dragon's names", () => {
    const p = run();
    expect(p.snapshot.units["DA_Draven19"]!.traits).toEqual(["DA_Illbeats19", "DA_Trickshot19"]);
    expect(p.snapshot.units["DA_Sett19"]!.traits).toEqual(["DA_Heartsteel19", "DA_Frontman19"]);
  });
  it("clears the unmatched mark of a unit the wiki now matches", () => {
    const old = bare();
    old.units["DA_Kayle19"]!.unmatched = true;
    expect(run({ snapshot: old }).snapshot.units["DA_Kayle19"]!.unmatched).toBeUndefined();
  });
  it("reports trait changes against the last good traits", () => {
    const old = seed();
    old.units["DA_Kayle19"]!.traits = ["DA_Pentakill19"];
    const p = run({ snapshot: old });
    expect(p.summary.traitChanges).toEqual([
      { id: "DA_Kayle19", name: "Kayle", from: ["Pentakill"], to: ["Pentakill", "Swiftstriker"] },
    ]);
  });
  it("reports no trait change when nothing moved", () => {
    expect(run({ snapshot: seed() }).summary.traitChanges).toEqual([]);
  });
});

describe("a unit the wiki does not match", () => {
  it("keeps its last good traits and is listed as unmatched", () => {
    const old = seed();
    const w = wiki();
    delete w.units["Kayle"];
    const p = run({ snapshot: old, wiki: w });
    expect(p.snapshot.units["DA_Kayle19"]).toMatchObject({ traits: old.units["DA_Kayle19"]!.traits, unmatched: true });
    expect(p.summary.unmatchedUnits).toContain("DA_Kayle19");
  });
  it("is unmatched when the wiki has no entry for this set", () => {
    const w = wiki();
    delete w.units["Kayle"]!["19"];
    expect(run({ wiki: w }).summary.unmatchedUnits).toContain("DA_Kayle19");
  });
  it("is unmatched, with a warning, when a wiki trait name matches no trait", () => {
    const p = run();
    // the real wiki says Seraphine is "Indie", which the trimmed Data Dragon trait list does not have
    expect(p.summary.unmatchedUnits).toContain("DA_Seraphine19_Indie");
    expect(p.summary.habitWarnings.join("\n")).toMatch(/Seraphine.*Indie/);
  });
  it("is unmatched when two units share a name and no alias says which is which", () => {
    const d = raw();
    d.champion.data["DA_AkaliKDA19"] = { id: "DA_AkaliKDA19", name: "Akali", cost: 5, image: { full: "a.png", icon: "a.png" } };
    d.champion.data["DA_Akali_TrueDamage19"] = { id: "DA_Akali_TrueDamage19", name: "Akali", cost: 5, image: { full: "b.png", icon: "b.png" } };
    d.trait.data["DA_Akali_TrueDamage19_UniqueTrait"] = { id: "x", name: "Freestyle", image: { full: "f.png" } };
    const none = run({ ddragon: d, aliases: { aliases: {} } });
    expect(none.summary.unmatchedUnits).toEqual(expect.arrayContaining(["DA_AkaliKDA19", "DA_Akali_TrueDamage19"]));
    const p = run({ ddragon: d }); // the maintainer's real alias list names both Akalis
    expect(p.snapshot.units["DA_AkaliKDA19"]!.traits).toEqual(["DA_KDA19"]);
    expect(p.snapshot.units["DA_Akali_TrueDamage19"]!.traits).toEqual(["DA_TrueDamage19", "DA_Akali_TrueDamage19_UniqueTrait"]);
  });
});

describe("Nunu, Wukong and Renata", () => {
  const d = raw();
  const unit = (id: string, name: string, cost: number) =>
    (d.champion.data[id] = { id, name, cost, image: { full: `${id}_Splash.png`, icon: `${id}.png` } });
  unit("DA_Nunu19", "Nunu & Willump", 5);
  unit("DA_Wukong19", "Wukong", 4);
  unit("DA_RenataGlasc19", "Renata Glasc", 2);
  for (const [id, name] of [["DA_Nunu19_UniqueTrait", "Disco"], ["DA_Heavenscale19", "Gu Feng"], ["DA_Virtuosos19", "Classical"], ["DA_Choreographer19", "Choreographer"]]) {
    d.trait.data[id!] = { id, name, image: { full: `${id}.png` } };
  }
  it("match by display name with no alias, and a blank class is ignored", () => {
    const p = run({ ddragon: d, aliases: { aliases: {} } });
    expect(p.snapshot.units["DA_Nunu19"]!.traits).toEqual(["DA_Nunu19_UniqueTrait", "DA_Frontman19"]);
    expect(p.snapshot.units["DA_Wukong19"]!.traits).toEqual(["DA_Heavenscale19"]);
    expect(p.snapshot.units["DA_RenataGlasc19"]!.traits).toEqual(["DA_Virtuosos19", "DA_Choreographer19"]);
  });
});

describe("item recipes from the wiki", () => {
  it("fills completed item recipes from component names, through the alias list for odd names", () => {
    const p = run();
    expect(p.snapshot.items["DA_InfinityEdge"]!.recipe).toEqual(["DA_Component_BFSword", "DA_Component_SparringGloves"]);
    // wiki "Spear of Shojin" recipe uses "B. F. Sword" and "Tear of the Goddess"; Data Dragon spells them differently
    expect(p.snapshot.items["DA_SpearOfShojin"]!.recipe).toEqual(["DA_Component_BFSword", "DA_Component_TearOfTheGoddess"]);
  });
  it("fills an emblem recipe when the wiki has one", () => {
    const d = raw();
    d.item.data["DA_Component_Spatula"] = { id: "DA_Component_Spatula", name: "Spatula", image: { full: "s.png" } };
    expect(run({ ddragon: d }).snapshot.items["DA_Pentakill19_Emblem"]!.recipe).toEqual(["DA_Component_BFSword", "DA_Component_Spatula"]);
  });
  it("reports recipe changes against the last good recipe", () => {
    const old = seed();
    old.items["DA_InfinityEdge"]!.recipe = ["DA_Component_BFSword", "DA_Component_BFSword"];
    expect(run({ snapshot: old }).summary.recipeChanges).toEqual([
      {
        id: "DA_InfinityEdge",
        name: "Infinity Edge",
        from: ["B.F. Sword", "B.F. Sword"],
        to: ["B.F. Sword", "Sparring Gloves"],
      },
    ]);
  });
  it("lists completed items and emblems the wiki gives no current recipe", () => {
    const d = raw();
    d.item.data["DA_Jazz19_Emblem"] = { id: "DA_Jazz19_Emblem", name: "Jazz Emblem", image: { full: "j.png" } };
    const p = run({ ddragon: d });
    // Jazz Emblem is on the wiki with no recipe; Rock Emblem and Frontman Emblem are there too, also without one
    expect(p.summary.itemsWithoutRecipe).toContain("DA_Jazz19_Emblem");
    expect(p.summary.itemsWithoutRecipe).not.toContain("DA_InfinityEdge");
    expect(p.summary.itemsWithoutRecipe).not.toContain("DA_Component_BFSword");
    expect(p.summary.itemsWithoutRecipe).not.toContain("DA_Artifact_Fishbones");
    expect(p.summary.itemsWithoutRecipe).not.toContain("DA_CrownguardRadiant");
  });
  it("keeps the last good recipe, and warns, when a component name matches nothing", () => {
    const old = seed(); // its Pentakill emblem has no recipe; give it one to keep
    old.items["DA_Pentakill19_Emblem"]!.recipe = ["DA_Component_BFSword", "DA_Component_ChainVest"];
    const p = run({ snapshot: old }); // Data Dragon fixture has no Spatula
    expect(p.snapshot.items["DA_Pentakill19_Emblem"]!.recipe).toEqual(["DA_Component_BFSword", "DA_Component_ChainVest"]);
    expect(p.summary.habitWarnings.join("\n")).toMatch(/Pentakill Emblem.*Spatula/);
  });
});

describe("the snapshot and the pipeline", () => {
  it("keeps marking the wiki-derived parts as CC BY-SA", () => {
    expect(run().snapshot.license).toMatch(/League of Legends Wiki, CC BY-SA/);
  });
  it("a proposal still validates as a snapshot", () => {
    expect(() => parseSnapshot(run().snapshot)).not.toThrow();
  });
  it("without wiki data nothing is learned and old traits stay (the pre-wiki behaviour)", () => {
    const old = seed();
    const p = buildProposal({ snapshot: old, aliases: realAliases(), ddragon: raw() });
    expect(p.snapshot.units["DA_Kayle19"]!.traits).toEqual(old.units["DA_Kayle19"]!.traits);
  });
});
