import { cpSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseSnapshot } from "../src/core/schema";
import { createRefresh } from "../src/editor/refreshApi";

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
  cpSync("data", dir, { recursive: true });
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
    expect(() => r.accept("19.3")).toThrow(/no refresh/);
  });
  it("starting changes nothing, and accept writes a valid snapshot with the label", async () => {
    const { dir, file } = setup();
    const before = readFileSync(file, "utf8");
    const r = createRefresh(dir, ahead, wikiFiles);
    await r.start();
    expect(readFileSync(file, "utf8")).toBe(before);
    r.accept("19.3");
    const s = parseSnapshot(JSON.parse(readFileSync(file, "utf8")));
    expect(s).toMatchObject({ patch: "19.3", ddragonVersion: "16.25.1" });
  });
  it("a bad label writes nothing", async () => {
    const { dir, file } = setup();
    const before = readFileSync(file, "utf8");
    const r = createRefresh(dir, ahead, wikiFiles);
    await r.start();
    expect(() => r.accept("nope")).toThrow();
    expect(readFileSync(file, "utf8")).toBe(before);
  });
  it("a blocked wiki fails the refresh clearly and loses nothing", async () => {
    const { dir, file } = setup();
    const before = readFileSync(file, "utf8");
    const blocked = async (url: string): Promise<string> => { throw new Error(`${url} answered 403`); };
    const r = createRefresh(dir, ahead, blocked);
    await expect(r.start()).rejects.toThrow(/League wiki.*403.*nothing was changed/s);
    expect(readFileSync(file, "utf8")).toBe(before);
    expect(() => r.accept("19.3")).toThrow(/no refresh/);
  });
  it("fills traits and recipes from the wiki when accepted", async () => {
    const { dir, file } = setup();
    const r = createRefresh(dir, ahead, wikiFiles);
    const summary = await r.start();
    expect(summary.summary.unmatchedUnits).toContain("DA_Seraphine19_Indie");
    r.accept("19.3");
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
    r.accept("19.3");
    expect(JSON.parse(readFileSync(join(dir, "sets/19/previous.json"), "utf8"))).toEqual(JSON.parse(before));
    const pb = JSON.parse(readFileSync(join(dir, "sets/19/playbook.json"), "utf8"));
    const used = pb.boards.flatMap((b: any) => b.units);
    if (used.length) expect(pb.lastKnown[used[0]]).toBeTruthy();
  });
});
