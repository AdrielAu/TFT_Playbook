// Small hand-made data for tests. Not the committed seed set.
export const playbookFixture = {
  set: 19,
  boards: [
    {
      id: "opener-a",
      kind: "opener",
      name: "Opener A",
      tier: "A",
      units: ["DA_Sett19"],
      carries: [{ unit: "DA_Sett19", items: [] }],
      tanks: [{ unit: "DA_Sett19", items: [] }],
    },
    {
      id: "comp-a",
      kind: "comp",
      name: "Comp A",
      tier: "S",
      units: ["DA_Yone19"],
      carries: [{ unit: "DA_Yone19", items: ["DA_InfinityEdge"] }],
      tanks: [{ unit: "DA_Yone19", items: [] }],
    },
  ],
  startingConditions: [{ id: "sc-ie", kind: "item", ref: "DA_InfinityEdge" }],
  links: [{ from: "opener-a", to: "comp-a", note: "scale up" }],
  skippedSuggestions: [],
  dismissedFlags: [],
  lastKnown: { DA_Sett19: { name: "Sett", icon: "DA_Sett19.png" } },
};

export const snapshotFixture = {
  set: 19,
  ddragonVersion: "16.24.1",
  patch: "16.24",
  license: "Wiki-derived parts (unit traits, item recipes): CC BY-SA 3.0",
  units: {
    DA_Sett19: { name: "Sett", cost: 1, icon: "DA_Sett19.png", traits: ["DA_Heartsteel19"] },
  },
  traits: { DA_Heartsteel19: { name: "Heartsteel", icon: "DA_Heartsteel19.png", kind: "origin" } },
  items: {
    DA_InfinityEdge: {
      name: "Infinity Edge",
      icon: "DA_InfinityEdge.png",
      kind: "completed",
      recipe: ["DA_Component_BFSword", "DA_Component_SparringGloves"],
    },
    DA_Component_BFSword: { name: "B.F. Sword", icon: "DA_Component_BFSword.png", kind: "component" },
    DA_Component_SparringGloves: { name: "Sparring Gloves", icon: "DA_Component_SparringGloves.png", kind: "component" },
  },
  augments: {
    DA_19_AimHigh: { name: "Aim High", icon: "DA_19_AimHigh.png", description: "text", kind: "augment" },
  },
};
