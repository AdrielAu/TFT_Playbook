import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { flags } from "../src/core/flags";
import { parseSnapshot } from "../src/core/schema";
import { loadData, revisionOf } from "../src/editor/api";
import { createRefresh } from "../src/editor/refreshApi";

// A frozen copy of the seed data, so these tests don't depend on what is committed in data/.
const seedData = "tests/fixtures/data";

const fixture = (n: string): unknown => JSON.parse(readFileSync(`tests/fixtures/ddragon/${n}.json`, "utf8"));
// A Data Dragon that is one version ahead of the seed data, using the saved real files.
const ahead = async (url: string): Promise<unknown> => {
  if (url.endsWith("versions.json")) return ["16.25.1", "16.24.1"];
  const f = /tft-(\w+)\.json$/.exec(url)![1];
  const j = fixture(`16.24.1-tft-${f}`) as any;
  j.version = "16.25.1";
  return j;
};
const wikiFiles = async (url: string): Promise<string> =>
  readFileSync(`tests/fixtures/wiki/${url.includes("TFTUnitData") ? "TFTUnitData" : "TFTItemData"}.lua`, "utf8");
const setup = () => {
  const dir = mkdtempSync(join(tmpdir(), "tft-"));
  cpSync(seedData, dir, { recursive: true });
  return { dir, file: join(dir, "sets/19/snapshot.json") };
};

describe("refresh flow", () => {
  it("tells when Data Dragon has newer data, and stays quiet if it can't be reached", async () => {
    const { dir } = setup();
    expect((await createRefresh(dir, ahead).status()).newer).toBe("16.25.1");
    const down = await createRefresh(dir, async () => { throw new Error("offline"); }).status();
    expect(down).toMatchObject({ newer: null, latest: null, error: "offline" });
  });
  it("cancel leaves the files untouched", async () => {
    const { dir, file } = setup();
    const before = readFileSync(file, "utf8");
    const r = createRefresh(dir, ahead, wikiFiles);
    expect((await r.start()).ddragonVersion).toBe("16.25.1");
    r.cancel();
    expect(readFileSync(file, "utf8")).toBe(before);
    expect(() => r.accept("19.3", revisionOf(dir, 19))).toThrow(/no refresh/);
  });
  it("starting changes nothing, and accept writes a valid snapshot with the label", async () => {
    const { dir, file } = setup();
    const before = readFileSync(file, "utf8");
    const r = createRefresh(dir, ahead, wikiFiles);
    await r.start();
    expect(readFileSync(file, "utf8")).toBe(before);
    r.accept("19.3", revisionOf(dir, 19));
    const s = parseSnapshot(JSON.parse(readFileSync(file, "utf8")));
    expect(s).toMatchObject({ patch: "19.3", ddragonVersion: "16.25.1" });
  });
  it("a bad label writes nothing", async () => {
    const { dir, file } = setup();
    const before = readFileSync(file, "utf8");
    const r = createRefresh(dir, ahead, wikiFiles);
    await r.start();
    expect(() => r.accept("nope", revisionOf(dir, 19))).toThrow();
    expect(readFileSync(file, "utf8")).toBe(before);
  });
  it("a blocked wiki fails the refresh clearly and loses nothing", async () => {
    const { dir, file } = setup();
    const before = readFileSync(file, "utf8");
    const blocked = async (url: string): Promise<string> => { throw new Error(`${url} answered 403`); };
    const r = createRefresh(dir, ahead, blocked);
    await expect(r.start()).rejects.toThrow(/League wiki.*403.*nothing was changed/s);
    expect(readFileSync(file, "utf8")).toBe(before);
    expect(() => r.accept("19.3", revisionOf(dir, 19))).toThrow(/no refresh/);
  });
  it("fills traits and recipes from the wiki when accepted", async () => {
    const { dir, file } = setup();
    const r = createRefresh(dir, ahead, wikiFiles);
    const summary = await r.start();
    expect(summary.summary.unmatchedUnits).toContain("DA_Seraphine19_Indie");
    r.accept("19.3", revisionOf(dir, 19));
    const s = parseSnapshot(JSON.parse(readFileSync(file, "utf8")));
    expect(s.units["DA_Kayle19"]!.traits).toEqual(["DA_Pentakill19", "DA_Swiftstriker19"]);
    expect(s.license).toMatch(/CC BY-SA/);
  });
});

describe("refresh accept keeps what flags need", () => {
  it("writes the old snapshot as previous.json and remembers used names in the playbook", async () => {
    const { dir, file } = setup();
    const before = readFileSync(file, "utf8");
    const r = createRefresh(dir, ahead, wikiFiles);
    await r.start();
    r.accept("19.3", revisionOf(dir, 19));
    expect(JSON.parse(readFileSync(join(dir, "sets/19/previous.json"), "utf8"))).toEqual(JSON.parse(before));
    const pb = JSON.parse(readFileSync(join(dir, "sets/19/playbook.json"), "utf8"));
    const used = pb.boards.flatMap((b: any) => b.units);
    if (used.length) expect(pb.lastKnown[used[0]]).toBeTruthy();
  });
});

describe("flags across refreshes", () => {
  const to = (version: string) => async (url: string): Promise<unknown> => {
    if (url.endsWith("versions.json")) return [version, "16.24.1"];
    const j = fixture(`16.24.1-tft-${/tft-(\w+)\.json$/.exec(url)![1]}`) as any;
    j.version = version;
    return j;
  };
  it("an unhandled Worth a look flag survives a later refresh until it is handled", async () => {
    const { dir, file } = setup();
    // Make the seed data disagree with the saved real data about one used unit, so refresh A changes it.
    const seed = JSON.parse(readFileSync(file, "utf8"));
    const unit = JSON.parse(readFileSync(join(dir, "sets/19/playbook.json"), "utf8")).boards[0].units[0] as string;
    seed.units[unit].cost += 1;
    writeFileSync(file, JSON.stringify(seed));
    const refresh = async (version: string) => {
      const r = createRefresh(dir, to(version), wikiFiles);
      await r.start();
      r.accept("19.3", revisionOf(dir, 19));
      const d = loadData(dir);
      return flags(d.playbook, d.snapshot, d.previous).filter((f) => f.level === "look" && f.key.startsWith(`look:unit:${unit}@`));
    };
    expect((await refresh("16.25.1")).length).toBeGreaterThan(0);
    const afterB = await refresh("16.26.1"); // nothing about this unit changes in B
    expect(afterB.length).toBeGreaterThan(0);
  });
});

describe("a page that is out of date", () => {
  it("cannot accept a refresh or start a new set, and nothing is written", async () => {
    const { dir } = setup();
    const before = readFileSync(join(dir, "sets/19/playbook.json"), "utf8");
    const stale = revisionOf(dir, 19);
    writeFileSync(join(dir, "sets/19/playbook.json"), before.replace("{", '{ "x": 1,')); // another tab saved
    const r = createRefresh(dir, ahead, wikiFiles);
    await r.start();
    expect(() => r.accept("19.3", stale)).toThrow(/changed on disk/);
    expect(() => r.accept("19.3", undefined)).toThrow(/revision/);
    expect(existsSync(join(dir, "sets/19/previous.json"))).toBe(false);
    expect(readFileSync(join(dir, "sets/19/playbook.json"), "utf8")).not.toBe(before);
  });
});

describe("a new set", () => {
  // Data Dragon where every unit id has moved from set 19 to set 20.
  const set20 = async (url: string): Promise<unknown> => {
    if (url.endsWith("versions.json")) return ["17.1.1", "16.24.1"];
    const j = fixture(`16.24.1-tft-${/tft-(\w+)\.json$/.exec(url)![1]}`) as any;
    j.version = "17.1.1";
    if (j.data && "DA_Ashe19" in j.data) {
      for (const [k, v] of Object.entries<any>(j.data)) {
        delete j.data[k];
        j.data[k.replace("19", "20")] = { ...v, id: k.replace("19", "20") };
      }
    }
    return j;
  };
  // Every file under dir with its bytes, to prove the old set was not touched.
  const tree = (dir: string, base = dir): Record<string, string> =>
    Object.fromEntries(readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? Object.entries(tree(join(dir, e.name), base)) : [[join(dir, e.name).slice(base.length).replaceAll("\\", "/"), readFileSync(join(dir, e.name), "utf8")]]));

  it("tells the maintainer, before starting, what would carry over and whether item ids survived", async () => {
    const { dir } = setup();
    const r = createRefresh(dir, set20, wikiFiles);
    const s = await r.start();
    expect(s.carryOver).toBeDefined();
    const total = Object.values(loadData(dir).snapshot.items).filter((i) => i.kind === "completed").length;
    expect(s.carryOver!.completedItems).toEqual({ kept: total, total }); // the fake set 20 keeps every item id
    expect(s.carryOver!.kept.length + s.carryOver!.dropped.length).toBe(loadData(dir).playbook.startingConditions.length);
    expect(s.carryOver!.boardsLeftBehind).toBe(loadData(dir).playbook.boards.length);
    expect((await createRefresh(dir, ahead, wikiFiles).start()).carryOver).toBeUndefined();
  });
  it("refuses to accept it as an ordinary refresh", async () => {
    const { dir } = setup();
    const r = createRefresh(dir, set20, wikiFiles);
    expect((await r.start()).newSet).toBe(true);
    expect(() => r.accept("20.1", revisionOf(dir, 19))).toThrow(/new set/i);
  });
  it("starts a fresh playbook in its own folder and leaves set 19 byte for byte as it was", async () => {
    const { dir } = setup();
    const before = tree(dir);
    const r = createRefresh(dir, set20, wikiFiles);
    await r.start();
    r.startNewSet("20.1", revisionOf(dir, 19));
    const after = tree(dir);
    for (const [path, text] of Object.entries(before)) expect(after[path]).toBe(text);
    expect(Object.keys(after).filter((p) => p.includes("sets/20")).sort()).toEqual(["/sets/20/playbook.json", "/sets/20/snapshot.json"]);
    expect(JSON.parse(after["/sets/20/snapshot.json"]!)).toMatchObject({ set: 20, patch: "20.1" });
    expect(JSON.parse(after["/sets/20/playbook.json"]!)).toMatchObject({ set: 20, boards: [], links: [] });
    expect(JSON.parse(after["/setting.json"]!)).toEqual({ publishedSet: 19 });
  });
  it("the editor then works on the new set while the old one stays published", async () => {
    const { dir } = setup();
    const r = createRefresh(dir, set20, wikiFiles);
    await r.start();
    r.startNewSet("20.1", revisionOf(dir, 19));
    expect(loadData(dir).snapshot.set).toBe(20);
    expect(loadData(dir, 19).snapshot.set).toBe(19);
    expect(loadData(dir).setting.publishedSet).toBe(19);
  });
  it("never overwrites a folder that already exists for that set", async () => {
    const { dir } = setup();
    mkdirSync(join(dir, "sets/20"));
    writeFileSync(join(dir, "sets/20/notes.txt"), "mine");
    const before = tree(dir);
    const r = createRefresh(dir, set20, wikiFiles);
    await r.start();
    expect(() => r.startNewSet("20.1", revisionOf(dir, 19))).toThrow(/already/i);
    expect(tree(dir)).toEqual(before);
  });
  it("a bad label or a refresh that is not a new set writes nothing", async () => {
    const { dir } = setup();
    const before = tree(dir);
    const r = createRefresh(dir, set20, wikiFiles);
    await r.start();
    expect(() => r.startNewSet("nope", revisionOf(dir, 19))).toThrow();
    expect(existsSync(join(dir, "sets/20"))).toBe(false);
    const same = createRefresh(dir, ahead, wikiFiles);
    await same.start();
    expect(() => same.startNewSet("19.3", revisionOf(dir, 19))).toThrow(/not a new set/i);
    expect(tree(dir)).toEqual(before);
  });
});
