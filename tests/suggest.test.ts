import { describe, expect, it } from "vitest";
import { parsePlaybook, parseSnapshot } from "../src/core/schema";
import { isTraitAugment, keepSkips, pendingSuggestions, skipSuggestion, suggestLinks } from "../src/core/suggest";
import { snapshotFixture } from "./fixtures";

const snapshot = parseSnapshot({
  ...snapshotFixture,
  units: {
    A: { name: "A", cost: 1, icon: "a", traits: ["DA_Rock19"] },
    B: { name: "B", cost: 1, icon: "b", traits: ["DA_Rock19"] },
    C: { name: "C", cost: 1, icon: "c", traits: ["DA_Rock19"] },
    D: { name: "D", cost: 1, icon: "d", traits: ["DA_Other19"] },
    DA_Olaf19: { name: "Olaf", cost: 1, icon: "o", traits: ["DA_Other19"] },
  },
  traits: {
    DA_Rock19: { name: "Rock", icon: "r", kind: "origin" },
    DA_Other19: { name: "Other", icon: "x", kind: "class" },
  },
  items: {
    ...snapshotFixture.items,
    DA_Rock19_Emblem: { name: "Rock Emblem", icon: "e", kind: "emblem" },
    DA_Artifact_Fishbones: { name: "Fishbones", icon: "f", kind: "artifact" },
  },
  augments: {
    DA_19_RockCrown: { name: "Rock Crown", icon: "c", description: "", kind: "augment" },
    DA_Olaf19_HeroAugment: { name: "Axe", icon: "a", description: "", kind: "hero" },
  },
});

const board = (id: string, units: string[], items: string[] = [], over: object = {}) => ({
  id,
  kind: "comp",
  name: id,
  tier: "A",
  units,
  carries: [{ unit: units[0]!, items }],
  tanks: [],
  ...over,
});
const make = (conditions: object[], extra: object = {}) =>
  parsePlaybook({
    set: 19,
    boards: [
      board("ie", ["D"], ["DA_InfinityEdge"]),
      board("rock3", ["A", "B", "C"]),
      board("rock2", ["A", "B", "D"]),
      board("olaf", ["DA_Olaf19"]),
    ],
    startingConditions: conditions,
    links: [],
    skippedSuggestions: [],
    lastKnown: {},
    ...extra,
  });
const sc = (id: string, kind: string, ref: string) => ({ id, kind, ref });

describe("suggestLinks", () => {
  it("an item suggests boards that list it on a carry or tank", () => {
    const pb = make([sc("c", "item", "DA_InfinityEdge")]);
    expect(suggestLinks(pb.startingConditions[0]!, pb, snapshot)).toEqual(["ie"]);
    const tank = make([sc("c", "item", "DA_InfinityEdge")]);
    tank.boards[3]!.tanks = [{ unit: "DA_Olaf19", items: ["DA_InfinityEdge"] }];
    expect(suggestLinks(tank.startingConditions[0]!, tank, snapshot)).toEqual(["ie", "olaf"]);
  });
  it("an emblem or trait augment suggests boards with 3 or more units of the trait", () => {
    const pb = make([sc("e", "emblem", "DA_Rock19_Emblem"), sc("a", "augment", "DA_19_RockCrown")]);
    expect(suggestLinks(pb.startingConditions[0]!, pb, snapshot)).toEqual(["rock3"]);
    expect(suggestLinks(pb.startingConditions[1]!, pb, snapshot)).toEqual(["rock3"]);
  });
  it("a hero augment suggests boards with its unit", () => {
    const pb = make([sc("h", "heroAugment", "DA_Olaf19_HeroAugment")]);
    expect(suggestLinks(pb.startingConditions[0]!, pb, snapshot)).toEqual(["olaf"]);
  });
  it("an artifact suggests nothing", () => {
    const pb = make([sc("f", "artifact", "DA_Artifact_Fishbones")]);
    expect(suggestLinks(pb.startingConditions[0]!, pb, snapshot)).toEqual([]);
  });
  it("leaves out existing links and skipped suggestions", () => {
    const pb = make([sc("h", "heroAugment", "DA_Olaf19_HeroAugment"), sc("c", "item", "DA_InfinityEdge")], {
      links: [{ from: "h", to: "olaf" }],
      skippedSuggestions: [{ condition: "c", board: "ie" }],
    });
    expect(pendingSuggestions(pb, snapshot)).toEqual([]);
  });
  it("skipping saves the pair once", () => {
    const pb = make([sc("c", "item", "DA_InfinityEdge")]);
    expect(pendingSuggestions(pb, snapshot)).toEqual([{ condition: "c", board: "ie" }]);
    const skipped = skipSuggestion(skipSuggestion(pb, "c", "ie"), "c", "ie");
    expect(skipped.skippedSuggestions).toEqual([{ condition: "c", board: "ie" }]);
  });
});

describe("keepSkips (a cancelled inbox keeps its skips)", () => {
  it("adds skips for saved conditions and boards, and nothing else", () => {
    const saved = make([sc("c", "item", "DA_InfinityEdge")]);
    const kept = keepSkips(saved, [{ condition: "c", board: "ie" }, { condition: "new-in-sheet", board: "ie" }, { condition: "c", board: "nope" }]);
    expect(kept.skippedSuggestions).toEqual([{ condition: "c", board: "ie" }]);
    expect(pendingSuggestions(kept, snapshot)).toEqual([]);
    expect(kept.links).toBe(saved.links); // nothing else from the sheet is kept
  });
  it("returns the saved playbook itself when there is nothing new to keep", () => {
    const saved = make([sc("c", "item", "DA_InfinityEdge")], { skippedSuggestions: [{ condition: "c", board: "ie" }] });
    expect(keepSkips(saved, [{ condition: "c", board: "ie" }])).toBe(saved);
  });
});

describe("isTraitAugment", () => {
  // Real 16.24.1 ids: Circlet and Crown, Prismatic Tour, trait-specific augments, in two spellings of case.
  it.each([
    ["DA_19_HeartsteelCirclet", "DA_Heartsteel19"],
    ["DA_19_IllBeatsCrown", "DA_Illbeats19"],
    ["DA_19_KDAPrismaticTourPlus", "DA_KDA19"],
    ["DA_Jazz19_DigOnThis", "DA_Jazz19"],
    ["DA_Oceansong19_EconAugment", "DA_OceanSong19"],
    ["DA_Augment19_Manager_ManagementTrack", "DA_Manager19"],
    ["DA_20_FooCrown", "DA_Foo20"], // any set number
  ])("%s belongs to %s", (augment, trait) => expect(isTraitAugment(augment, trait)).toBe(true));
  it.each([
    ["DA_19_RockCrown", "DA_Roc19"], // a shorter key is not a substring match
    ["DA_Rocket19_Boom", "DA_Rock19"],
    ["DA_19_AimHigh", "DA_Rock19"],
    ["DA_18_RockCrown", "DA_Rock19"], // another set
    ["DA_BodyguardTraining", "DA_Bodyguard19"], // mentions the trait but is not tied to it by id
    ["DA_19_RockCrown", "DA_Seraphine19_IndieTrait"], // a trait id with no trailing set number
  ])("%s does not belong to %s", (augment, trait) => expect(isTraitAugment(augment, trait)).toBe(false));
});
