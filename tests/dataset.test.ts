import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadPublished, type RawData } from "../src/core/dataset";
import { buildColumns } from "../src/core/columns";
import { playbookFixture, snapshotFixture } from "./fixtures";

const raw = (): RawData => ({
  setting: { publishedSet: 19 },
  aliases: { aliases: {} },
  files: {
    "sets/19/playbook.json": structuredClone(playbookFixture),
    "sets/19/snapshot.json": structuredClone(snapshotFixture),
  },
});

describe("loadPublished", () => {
  it("loads the set named by the setting", () => {
    const d = loadPublished(raw());
    expect(d.playbook.set).toBe(19);
    expect(d.snapshot.patch).toBe("16.24");
  });

  it("names the file when it is malformed", () => {
    const r = raw();
    (r.files["sets/19/snapshot.json"] as any).units.DA_Sett19.cost = "one";
    expect(() => loadPublished(r)).toThrow(/sets\/19\/snapshot\.json is invalid/);
  });

  it("fails when the published set has no files", () => {
    const r = raw();
    r.setting = { publishedSet: 20 };
    expect(() => loadPublished(r)).toThrow(/no playbook for published set 20/);
  });

  it("fails when a file's set differs from its folder", () => {
    const r = raw();
    (r.files["sets/19/playbook.json"] as any).set = 18;
    expect(() => loadPublished(r)).toThrow(/sets\/19\/playbook\.json.*set 18/);
  });

  it("ignores an unpublished set's files, even broken ones", () => {
    const r = raw();
    r.files["sets/20/playbook.json"] = { junk: true };
    expect(() => loadPublished(r)).not.toThrow();
  });
});

describe("committed data files", () => {
  const read = (f: string) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), "utf8"));
  const committed = (): RawData => ({
    setting: read("setting.json"),
    aliases: read("aliases.json"),
    files: { "sets/19/playbook.json": read("sets/19/playbook.json"), "sets/19/snapshot.json": read("sets/19/snapshot.json") },
  });

  it("validate against the schema", () => {
    expect(() => loadPublished(committed())).not.toThrow();
  });

  it("make four non-empty columns", () => {
    const { playbook, snapshot } = loadPublished(committed());
    const cols = buildColumns(playbook, snapshot);
    for (const c of Object.values(cols)) expect(c.cards.length).toBeGreaterThan(0);
  });
});
