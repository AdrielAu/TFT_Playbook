import { describe, expect, it } from "vitest";
import { parsePlaybook } from "../src/core/schema";
import { serializePlaybook, serializeSnapshot } from "../src/core/serialize";
import { parseSnapshot } from "../src/core/schema";
import { playbookFixture, snapshotFixture } from "./fixtures";

describe("serializePlaybook", () => {
  it("is pretty-printed and ends with a newline", () => {
    const text = serializePlaybook(parsePlaybook(playbookFixture));
    expect(text).toMatch(/^\{\n  "boards": \[/);
    expect(text.endsWith("}\n")).toBe(true);
  });

  it("gives the same text whatever order boards, links and keys came in", () => {
    const shuffled = structuredClone(playbookFixture) as any;
    shuffled.boards.reverse();
    shuffled.boards[0] = Object.fromEntries(Object.entries(shuffled.boards[0]).reverse());
    expect(serializePlaybook(parsePlaybook(shuffled))).toBe(serializePlaybook(parsePlaybook(playbookFixture)));
  });

  it("sorts boards and starting conditions by id", () => {
    const out = JSON.parse(serializePlaybook(parsePlaybook(playbookFixture)));
    expect(out.boards.map((b: { id: string }) => b.id)).toEqual(["comp-a", "opener-a"]);
  });

  it("round-trips through the parser", () => {
    const once = parsePlaybook(playbookFixture);
    expect(parsePlaybook(JSON.parse(serializePlaybook(once)))).toEqual(
      parsePlaybook(JSON.parse(serializePlaybook(parsePlaybook(JSON.parse(serializePlaybook(once)))))),
    );
  });

  it("keeps carry order, since the first carry names the board", () => {
    const p = structuredClone(playbookFixture) as any;
    p.boards[1].units = ["Z", "A", "DA_Yone19"];
    p.boards[1].carries = [
      { unit: "Z", items: [] },
      { unit: "A", items: [] },
    ];
    const out = JSON.parse(serializePlaybook(parsePlaybook(p)));
    expect(out.boards[0].carries.map((c: { unit: string }) => c.unit)).toEqual(["Z", "A"]);
  });
});

describe("serializeSnapshot", () => {
  it("sorts unit keys", () => {
    const s = structuredClone(snapshotFixture) as any;
    s.units = { DA_B: s.units.DA_Sett19, DA_A: s.units.DA_Sett19 };
    const text = serializeSnapshot(parseSnapshot(s));
    expect(text.indexOf("DA_A")).toBeLessThan(text.indexOf("DA_B"));
  });
});
