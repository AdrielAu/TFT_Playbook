import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fetchWiki, LUA_LIMITS, parseWiki, runLua, stripMarkup, wikiItemsUrl, wikiUnitsUrl } from "../src/core/wiki";

const lua = (n: string) => readFileSync(`tests/fixtures/wiki/${n}.lua`, "utf8");

describe("the Lua sandbox", () => {
  it("returns a plain table", async () => {
    expect(await runLua('return { a = { "x", "y" }, b = 2 }')).toEqual({ a: ["x", "y"], b: 2 });
  });
  it.each([
    ["reading a file", 'return io.open("/etc/passwd")'],
    ["running a command", 'return os.execute("echo hi")'],
    ["reading the environment", 'return os.getenv("PATH")'],
    ["loading a module (network or file)", 'return require("socket")'],
    ["loading more code", 'return load("return 1")()'],
    ["running a file", 'return dofile("x.lua")'],
    ["loading a file", 'return loadfile("x.lua")'],
  ])("rejects %s", async (_what, code) => {
    await expect(runLua(code)).rejects.toThrow(/nil value|attempt to/);
  });
});

describe("the Lua limits", () => {
  it("stops an endless loop quickly and says why", async () => {
    const t0 = Date.now();
    await expect(runLua("while true do end", { ms: 300, bytes: LUA_LIMITS.bytes })).rejects.toThrow(/longer than 0\.3s/);
    expect(Date.now() - t0).toBeLessThan(3000);
  });
  it("stops a script that grows without end", async () => {
    await expect(runLua("local s = 'x' local t = {} while true do s = s .. s t[#t + 1] = s end", { ms: 5000, bytes: 16 * 1024 * 1024 })).rejects.toThrow(/more than 16 MB/);
  });
  it("still reads the real modules inside the default limits", async () => {
    await expect(runLua(lua("TFTItemData"))).resolves.toBeTypeOf("object");
  });
});

describe("stripMarkup", () => {
  it("removes wiki markup from kept text", () => {
    expect(stripMarkup("'''Pentakill'''")).toBe("Pentakill");
    expect(stripMarkup("{{tiptft|AP|{{as|AP}}}} power")).toBe("AP power");
    expect(stripMarkup("[[Guinsoo's Rageblade|the blade]] and [[Spatula]]")).toBe("the blade and Spatula");
    expect(stripMarkup("<b>Bold</b>  text")).toBe("Bold text");
  });
});

describe("parseWiki on the saved real wiki modules", () => {
  it("reads unit origins and classes by name and set, dropping blank entries", async () => {
    const w = await parseWiki({ units: lua("TFTUnitData"), items: lua("TFTItemData") });
    expect(w.units["Kayle"]!["19"]).toEqual({ origin: ["Pentakill"], class: ["Swiftstriker"] });
    expect(w.units["Wukong"]!["19"]).toEqual({ origin: ["Gu Feng"], class: [] });
    expect(w.units["Nunu & Willump"]!["19"]).toEqual({ origin: ["Disco"], class: ["Frontman"] });
  });
  it("reads current recipes, and null where the wiki has none", async () => {
    const w = await parseWiki({ units: lua("TFTUnitData"), items: lua("TFTItemData") });
    expect(w.items["Guinsoo's Rageblade"]).toEqual(["Recurve Bow", "Needlessly Large Rod"]);
    expect(w.items["Pentakill Emblem"]).toEqual(["B. F. Sword", "Spatula"]);
    expect(w.items["Jazz Emblem"]).toBeNull();
  });
  it("fails clearly when the data is not what the wiki used to serve", async () => {
    await expect(parseWiki({ units: "return { Kayle = 5 }", items: lua("TFTItemData") })).rejects.toThrow(/TFTUnitData/);
    await expect(parseWiki({ units: "return {", items: lua("TFTItemData") })).rejects.toThrow(/TFTUnitData/);
  });
});

describe("fetchWiki", () => {
  const ok = async (url: string) => lua(url === wikiUnitsUrl ? "TFTUnitData" : "TFTItemData");
  it("asks for the raw modules", async () => {
    const urls: string[] = [];
    await fetchWiki(async (u) => (urls.push(u), ok(u)));
    expect(urls.sort()).toEqual([wikiItemsUrl, wikiUnitsUrl].sort());
    expect(wikiUnitsUrl).toMatch(/Module:TFTUnitData\/data\?action=raw$/);
  });
  it("turns a blocked fetch into a clear message", async () => {
    await expect(fetchWiki(async () => { throw new Error("https://wiki.leagueoflegends.com/x answered 403"); })).rejects.toThrow(
      /League wiki .*403.*nothing was changed/s,
    );
  });
});
