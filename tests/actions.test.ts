import { describe, expect, it } from "vitest";
import { commandFor, shortcutFor } from "../src/editor/actions";

const key = (k: string, target: unknown = null, mods = {}) =>
  ({ key: k, ctrlKey: false, metaKey: false, altKey: false, target, ...mods }) as Parameters<typeof shortcutFor>[0];
const field = (match: boolean) => ({ closest: () => (match ? {} : null) });

describe("shortcuts", () => {
  it("O, T and C start a board", () => {
    expect(shortcutFor(key("o"), false)?.command).toBe("opener");
    expect(shortcutFor(key("C"), false)?.command).toBe("comp");
  });
  it("stay off while a sheet is open, while typing, and with a modifier", () => {
    expect(shortcutFor(key("o"), true)).toBeUndefined();
    expect(shortcutFor(key("o", field(true)), false)).toBeUndefined();
    expect(shortcutFor(key("o", null, { ctrlKey: true }), false)).toBeUndefined();
  });
  it("the command bar matches a prefix", () => {
    expect(commandFor("tran")?.key).toBe("t");
    expect(commandFor("zzz")).toBeUndefined();
    expect(commandFor("")).toBeUndefined();
  });
});

describe("starting condition shortcuts", () => {
  it("S adds a condition and I opens the inbox", () => {
    expect(shortcutFor(key("s"), false)?.command).toBe("starting");
    expect(shortcutFor(key("i"), false)?.command).toBe("inbox");
  });
});
