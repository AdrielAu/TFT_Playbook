import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { publishedDataModule } from "../scripts/published-data";

// A frozen copy of the seed data, so these tests don't depend on what is committed in data/.
const seedData = "tests/fixtures/data";

// Guards the build: only the published set's files may reach the site bundle (a draft of a new set must not).
describe("the site's data module", () => {
  const copy = () => {
    const dir = mkdtempSync(join(tmpdir(), "tft-site-"));
    cpSync(seedData, dir, { recursive: true });
    return dir;
  };
  it("holds the published set and leaves out every other set, whatever is in it", () => {
    const dir = copy();
    const draft = JSON.parse(readFileSync(join(dir, "sets/19/playbook.json"), "utf8"));
    cpSync(join(dir, "sets/19"), join(dir, "sets/20"), { recursive: true });
    writeFileSync(join(dir, "sets/20/playbook.json"), JSON.stringify({ ...draft, set: 20, boards: [{ ...draft.boards[0], name: "DRAFT-MARKER" }] }));
    const { code, files } = publishedDataModule(dir);
    expect(code).not.toContain("DRAFT-MARKER");
    expect(files.some((f) => f.replaceAll("\\", "/").includes("sets/20"))).toBe(false);
    const raw = JSON.parse(JSON.parse(/JSON\.parse\((".*")\);/s.exec(code)![1]!));
    expect(Object.keys(raw.files).sort()).toEqual(["sets/19/playbook.json", "sets/19/snapshot.json"]);
    expect(raw.setting).toEqual({ publishedSet: 19 });
  });
  it("follows the setting when the published set changes", () => {
    const dir = copy();
    cpSync(join(dir, "sets/19"), join(dir, "sets/20"), { recursive: true });
    writeFileSync(join(dir, "setting.json"), JSON.stringify({ publishedSet: 20 }));
    expect(publishedDataModule(dir).files.map((f) => f.replaceAll("\\", "/")).filter((f) => f.includes("/sets/")).every((f) => f.includes("sets/20"))).toBe(true);
  });
});
