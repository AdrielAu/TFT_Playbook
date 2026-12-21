import { describe, expect, it } from "vitest";
import { search } from "../src/core/search";

const entries = [
  { id: "ks", name: "K'Sante" },
  { id: "gr", name: "Guinsoo's Rageblade" },
  { id: "ie", name: "Infinity Edge" },
  { id: "sw", name: "Statikk Shiv" },
];

describe("search", () => {
  it("ignores case and punctuation", () => {
    expect(search("ksante", entries).map((e) => e.id)).toEqual(["ks"]);
    expect(search("GUINSOO", entries).map((e) => e.id)).toEqual(["gr"]);
  });
  it("puts names that start with the query before names that contain it", () => {
    expect(search("s", entries).map((e) => e.id)).toEqual(["sw", "gr", "ks"]);
  });
  it("finds by alias and returns everything for an empty query", () => {
    expect(search("rageb", entries, { "Rage Blade": "gr" }).map((e) => e.id)).toEqual(["gr"]);
    expect(search("rage blade", [{ id: "x", name: "Other" }], { "Rage Blade": "x" }).map((e) => e.id)).toEqual(["x"]);
    expect(search("", entries)).toHaveLength(4);
  });
});
