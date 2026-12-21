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
    const r = createRefresh(dir, ahead);
    expect((await r.start()).ddragonVersion).toBe("16.25.1");
    r.cancel();
    expect(readFileSync(file, "utf8")).toBe(before);
    expect(() => r.accept("19.3")).toThrow(/no refresh/);
  });
  it("starting changes nothing, and accept writes a valid snapshot with the label", async () => {
    const { dir, file } = setup();
    const before = readFileSync(file, "utf8");
    const r = createRefresh(dir, ahead);
    await r.start();
    expect(readFileSync(file, "utf8")).toBe(before);
    r.accept("19.3");
    const s = parseSnapshot(JSON.parse(readFileSync(file, "utf8")));
    expect(s).toMatchObject({ patch: "19.3", ddragonVersion: "16.25.1" });
  });
  it("a bad label writes nothing", async () => {
    const { dir, file } = setup();
    const before = readFileSync(file, "utf8");
    const r = createRefresh(dir, ahead);
    await r.start();
    expect(() => r.accept("nope")).toThrow();
    expect(readFileSync(file, "utf8")).toBe(before);
  });
});
