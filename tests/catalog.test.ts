import { describe, expect, it } from "vitest";
import { buildCatalog } from "../src/core/catalog";
import { parsePlaybook, parseSnapshot } from "../src/core/schema";
import { playbookFixture, snapshotFixture } from "./fixtures";

describe("buildCatalog", () => {
  it("sorts snapshot entries into the five tabs", () => {
    const tabs = buildCatalog(parsePlaybook(playbookFixture), parseSnapshot(snapshotFixture));
    expect(tabs.map((t) => t.label)).toEqual(["Items", "Emblems", "Augments", "Hero augments", "Artifacts"]);
    expect(tabs[0]!.entries.map((e) => e.name)).toEqual(["Infinity Edge"]);
    expect(tabs[2]!.entries.map((e) => e.name)).toEqual(["Aim High"]);
  });
});
