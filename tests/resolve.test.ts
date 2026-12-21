import { describe, expect, it } from "vitest";
import { resolve } from "../src/core/resolve";
import { parsePlaybook, parseSnapshot } from "../src/core/schema";
import { playbookFixture, snapshotFixture } from "./fixtures";

const snapshot = parseSnapshot(snapshotFixture);
const playbook = parsePlaybook(playbookFixture);

describe("resolve", () => {
  it("returns current game data for a unit, with cost and a versioned CDN icon", () => {
    expect(resolve("unit", "DA_Sett19", playbook, snapshot)).toEqual({
      id: "DA_Sett19",
      name: "Sett",
      cost: 1,
      gone: false,
      iconUrl: "https://ddragon.leagueoflegends.com/cdn/16.24.1/img/tft-champion/DA_Sett19.png",
    });
  });

  it("returns an item from the item folder", () => {
    const r = resolve("item", "DA_InfinityEdge", playbook, snapshot);
    expect(r).toMatchObject({ name: "Infinity Edge", gone: false });
    expect(r.iconUrl).toBe("https://ddragon.leagueoflegends.com/cdn/16.24.1/img/tft-item/DA_InfinityEdge.png");
  });

  it("reads augments and traits from their own folders", () => {
    expect(resolve("augment", "DA_19_AimHigh", playbook, snapshot).iconUrl).toContain("/img/tft-augment/");
    expect(resolve("trait", "DA_Heartsteel19", playbook, snapshot).iconUrl).toContain("/img/tft-trait/");
  });

  it("falls back to the last known name and icon for an id that left the game", () => {
    const p = parsePlaybook({
      ...playbookFixture,
      lastKnown: { DA_Old: { name: "Old Unit", icon: "DA_Old.png" } },
    });
    expect(resolve("unit", "DA_Old", p, snapshot)).toEqual({
      id: "DA_Old",
      name: "Old Unit",
      gone: true,
      iconUrl: "https://ddragon.leagueoflegends.com/cdn/16.24.1/img/tft-champion/DA_Old.png",
    });
  });

  it("builds a gone thing's icon from the version it was last seen in, when stored", () => {
    const p = parsePlaybook({ ...playbookFixture, lastKnown: { DA_Old: { name: "Old Unit", icon: "DA_Old.png", version: "16.20.1" } } });
    expect(resolve("unit", "DA_Old", p, snapshot).iconUrl).toBe("https://ddragon.leagueoflegends.com/cdn/16.20.1/img/tft-champion/DA_Old.png");
  });

  it("prefers current data over the stored last known entry", () => {
    const r = resolve("unit", "DA_Sett19", playbook, snapshot);
    expect(r.gone).toBe(false);
  });

  it("shows the raw id and no icon when nothing is known", () => {
    expect(resolve("item", "DA_Nope", playbook, snapshot)).toEqual({ id: "DA_Nope", name: "DA_Nope", gone: true });
  });
});
