import { describe, expect, it } from "vitest";
import { parseAliases, parsePlaybook, parseSetting, parseSnapshot } from "../src/core/schema";
import { playbookFixture, snapshotFixture } from "./fixtures";

const clone = <T>(x: T): T => structuredClone(x);

describe("parsePlaybook", () => {
  it("accepts a valid playbook", () => {
    expect(parsePlaybook(playbookFixture).boards).toHaveLength(2);
  });

  it("rejects a non-object file and names the file", () => {
    expect(() => parsePlaybook("nope", "sets/19/playbook.json")).toThrow(/sets\/19\/playbook\.json/);
  });

  it("reports the path of a wrong field", () => {
    const bad = clone(playbookFixture) as any;
    bad.boards[1].kind = "finale";
    expect(() => parsePlaybook(bad)).toThrow(/boards\.1\.kind/);
  });

  it("requires a tier on openers and comps", () => {
    const bad = clone(playbookFixture) as any;
    delete bad.boards[1].tier;
    expect(() => parsePlaybook(bad)).toThrow(/boards\.1\.tier.*required/i);
  });

  it("refuses a tier on a transition", () => {
    const bad = clone(playbookFixture) as any;
    bad.boards.push({ id: "t", kind: "transition", name: "T", tier: "S", units: [], carries: [], tanks: [] });
    expect(() => parsePlaybook(bad)).toThrow(/boards\.2\.tier.*transition/i);
  });

  it("refuses more than 3 items on a holder", () => {
    const bad = clone(playbookFixture) as any;
    bad.boards[1].carries[0].items = ["a", "b", "c", "d"];
    expect(() => parsePlaybook(bad)).toThrow(/carries\.0\.items/);
  });

  it("refuses duplicate ids", () => {
    const bad = clone(playbookFixture) as any;
    bad.boards[1].id = "opener-a";
    expect(() => parsePlaybook(bad)).toThrow(/duplicate id "opener-a"/);
  });

  it("refuses a link to a card that does not exist", () => {
    const bad = clone(playbookFixture) as any;
    bad.links[0].to = "ghost";
    expect(() => parsePlaybook(bad)).toThrow(/links\.0\.to.*"ghost"/);
  });

  it("refuses a link that does not run rightwards", () => {
    const back = clone(playbookFixture) as any;
    back.links = [{ from: "comp-a", to: "opener-a" }];
    expect(() => parsePlaybook(back)).toThrow(/links\.0.*rightwards/);
    const same = clone(playbookFixture) as any;
    same.boards.push({ ...same.boards[0], id: "opener-b" });
    same.links = [{ from: "opener-a", to: "opener-b" }];
    expect(() => parsePlaybook(same)).toThrow(/links\.0.*rightwards/);
    const toCondition = clone(playbookFixture) as any;
    toCondition.links = [{ from: "comp-a", to: "sc-ie" }];
    expect(() => parsePlaybook(toCondition)).toThrow(/rightwards/);
  });

  it("accepts rightward links that skip columns, and an opener of any cost", () => {
    const ok = clone(playbookFixture) as any;
    ok.links = [{ from: "sc-ie", to: "comp-a" }, { from: "sc-ie", to: "opener-a" }];
    expect(parsePlaybook(ok).links).toHaveLength(2);
  });

  it("still reads an old file that carries the removed dismissedFlags list", () => {
    const old = { ...clone(playbookFixture), dismissedFlags: [{ flagKey: "x", snapshotVersion: "1" }] };
    expect(parsePlaybook(old)).not.toHaveProperty("dismissedFlags");
  });

  it("refuses positioning outside the 4 by 7 board", () => {
    const bad = clone(playbookFixture) as any;
    bad.boards[1].positioning = [{ unit: "DA_Yone19", row: 4, col: 0 }];
    expect(() => parsePlaybook(bad)).toThrow(/positioning\.0\.row/);
  });
});

describe("parseSnapshot", () => {
  it("accepts a valid snapshot", () => {
    expect(parseSnapshot(snapshotFixture).patch).toBe("16.24");
  });

  it("refuses a unit with a negative cost", () => {
    const bad = clone(snapshotFixture) as any;
    bad.units.DA_Sett19.cost = -1;
    expect(() => parseSnapshot(bad)).toThrow(/units\.DA_Sett19\.cost/);
  });

  it("refuses a missing Data Dragon version", () => {
    const bad = clone(snapshotFixture) as any;
    delete bad.ddragonVersion;
    expect(() => parseSnapshot(bad)).toThrow(/ddragonVersion/);
  });

  it("refuses a recipe that is not two components", () => {
    const bad = clone(snapshotFixture) as any;
    bad.items.DA_InfinityEdge.recipe = ["DA_Component_BFSword"];
    expect(() => parseSnapshot(bad)).toThrow(/recipe/);
  });
});

describe("parseAliases and parseSetting", () => {
  it("accepts an alias map", () => {
    expect(parseAliases({ aliases: { HEARTSTEEL: "DA_Heartsteel19" } }).aliases.HEARTSTEEL).toBe("DA_Heartsteel19");
  });
  it("refuses an alias that points at nothing", () => {
    expect(() => parseAliases({ aliases: { HEARTSTEEL: "" } })).toThrow(/aliases\.HEARTSTEEL/);
  });
  it("accepts a published set", () => {
    expect(parseSetting({ publishedSet: 19 }).publishedSet).toBe(19);
  });
  it("refuses a non-integer published set", () => {
    expect(() => parseSetting({ publishedSet: "19" })).toThrow(/publishedSet/);
  });
});

describe("parsePlaybook holders", () => {
  it("refuses a carry that is not among the board's units", () => {
    const bad = clone(playbookFixture) as any;
    bad.boards[1].carries[0].unit = "DA_Stranger";
    expect(() => parsePlaybook(bad)).toThrow(/carries\.0\.unit.*"DA_Stranger"/);
  });
});
