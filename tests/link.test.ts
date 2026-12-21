import { describe, expect, it } from "vitest";
import { canLink, likelyLinks, type CardKind } from "../src/core/link";
import type { Board } from "../src/core/schema";

const kinds: CardKind[] = ["starting", "opener", "transition", "comp"];
const allowed = new Set(["starting>opener", "starting>transition", "starting>comp", "opener>transition", "opener>comp", "transition>comp"]);

describe("canLink", () => {
  for (const from of kinds)
    for (const to of kinds)
      it(`${from} to ${to}`, () => {
        expect(canLink(from, to)).toBe(allowed.has(`${from}>${to}`));
      });
});

const board = (id: string, units: string[], kind: Board["kind"] = "comp"): Board => ({
  id, kind, name: id, units, carries: [], tanks: [],
});

describe("likelyLinks", () => {
  const from = board("o", ["a", "b", "c", "d"], "opener");
  it("offers boards sharing 3 or more units, most shared first, and not 2", () => {
    const boards = [
      from,
      board("two", ["a", "b", "x"]),
      board("three", ["a", "b", "c"]),
      board("four", ["a", "b", "c", "d"]),
    ];
    expect(likelyLinks(from, boards)).toEqual(["four", "three"]);
  });
  it("skips boards that cannot be linked to (wrong direction, itself)", () => {
    const boards = [from, board("t", ["a", "b", "c"], "opener"), board("early", ["a", "b", "c", "d"], "opener")];
    expect(likelyLinks(from, boards)).toEqual([]);
    const comp = board("comp", ["a", "b", "c"]);
    expect(likelyLinks(comp, [from, comp])).toEqual([]);
  });
});
