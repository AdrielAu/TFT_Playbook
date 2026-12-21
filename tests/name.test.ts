import { describe, expect, it } from "vitest";
import { defaultName } from "../src/core/name";
import { parseSnapshot } from "../src/core/schema";
import { snapshotFixture } from "./fixtures";

const snap = parseSnapshot({
  ...snapshotFixture,
  units: {
    kayle: { name: "Kayle", cost: 4, icon: "k.png", traits: ["jazz", "bruiser"] },
    ashe: { name: "Ashe", cost: 2, icon: "a.png", traits: ["bruiser", "jazz"] },
    taric: { name: "Taric", cost: 3, icon: "t.png", traits: ["bruiser"] },
    plain: { name: "Plain", cost: 1, icon: "p.png", traits: [] },
  },
  traits: {
    jazz: { name: "Jazz", icon: "j.png", kind: "origin" },
    bruiser: { name: "Bruiser", icon: "b.png", kind: "class" },
  },
});

describe("defaultName", () => {
  it("is the carry's most shared trait then the carry", () => {
    expect(defaultName(["kayle", "ashe", "taric"], "kayle", snap)).toBe("Bruiser Kayle");
  });
  it("breaks a tie by the carry's own trait order", () => {
    expect(defaultName(["kayle", "ashe"], "kayle", snap)).toBe("Jazz Kayle");
  });
  it("is just the carry when it has no trait", () => {
    expect(defaultName(["plain"], "plain", snap)).toBe("Plain");
  });
  it("is empty with no carry, and uses the id for an unknown unit", () => {
    expect(defaultName([], undefined, snap)).toBe("");
    expect(defaultName(["zz"], "zz", snap)).toBe("zz");
  });
});

import { guessRoles } from "../src/core/name";
describe("guessRoles", () => {
  it("costliest unit carries, next costliest tanks", () => {
    expect(guessRoles(["ashe", "kayle", "taric"], snap)).toEqual({ carry: "kayle", tank: "taric" });
  });
  it("a lone unit is both, and nothing is nothing", () => {
    expect(guessRoles(["ashe"], snap)).toEqual({ carry: "ashe", tank: "ashe" });
    expect(guessRoles([], snap)).toEqual({});
  });
});
