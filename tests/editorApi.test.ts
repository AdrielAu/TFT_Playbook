import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { editedSet, HttpError, isLocalRequest, listSets, loadData, readBody, resolveSet, revisionOf, savePlaybook } from "../src/editor/api";
import { serializePlaybook } from "../src/core/serialize";
import { parsePlaybook } from "../src/core/schema";

// A frozen copy of the seed data, so these tests don't depend on what is committed in data/.
const seedData = "tests/fixtures/data";

const copy = () => {
  const dir = mkdtempSync(join(tmpdir(), "tft-"));
  cpSync(seedData, dir, { recursive: true });
  return dir;
};
const file = (dir: string) => join(dir, "sets/19/playbook.json");

describe("savePlaybook", () => {
  it("writes a valid playbook in the stable format", () => {
    const dir = copy();
    const p = parsePlaybook(JSON.parse(readFileSync(file(dir), "utf8")));
    p.boards[0]!.name = "Renamed";
    savePlaybook(dir, JSON.stringify(p), { revision: revisionOf(dir, 19) });
    expect(readFileSync(file(dir), "utf8")).toBe(serializePlaybook(p));
  });
  it("rejects an invalid playbook and leaves the file alone", () => {
    const dir = copy();
    const before = readFileSync(file(dir), "utf8");
    expect(() => savePlaybook(dir, JSON.stringify({ set: 19, boards: "no" }), { revision: revisionOf(dir, 19) })).toThrow();
    expect(() => savePlaybook(dir, "not json", { revision: revisionOf(dir, 19) })).toThrow();
    expect(readFileSync(file(dir), "utf8")).toBe(before);
  });
  it("rejects a playbook for another set", () => {
    const dir = copy();
    const p = parsePlaybook(JSON.parse(readFileSync(file(dir), "utf8")));
    expect(() => savePlaybook(dir, JSON.stringify({ ...p, set: 20 }), { revision: revisionOf(dir, 19) })).toThrow(/set 20/);
  });
  it("rejects an oversized body", () => {
    expect(() => savePlaybook(copy(), " ".repeat(1_000_001), { revision: "x" })).toThrow(/too large/);
  });
});

describe("a stale page", () => {
  const load = (dir: string) => parsePlaybook(JSON.parse(readFileSync(file(dir), "utf8")));
  it("cannot overwrite what another save wrote since it loaded, and says so", () => {
    const dir = copy();
    const mine = revisionOf(dir, 19);
    const other = load(dir);
    other.boards[0]!.name = "From another tab";
    savePlaybook(dir, JSON.stringify(other), { revision: mine }); // the other tab saves first
    const stale = load(dir);
    stale.boards[0]!.name = "From the stale tab";
    const before = readFileSync(file(dir), "utf8");
    let error: unknown;
    try {
      savePlaybook(dir, JSON.stringify(stale), { revision: mine });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(HttpError);
    expect((error as HttpError).status).toBe(409);
    expect((error as Error).message).toMatch(/changed on disk.*reload/is);
    expect(readFileSync(file(dir), "utf8")).toBe(before);
  });
  it("a save returns the revision the next save must send", () => {
    const dir = copy();
    const next = savePlaybook(dir, JSON.stringify(load(dir)), { revision: revisionOf(dir, 19) });
    expect(next).toBe(revisionOf(dir, 19));
    expect(() => savePlaybook(dir, JSON.stringify(load(dir)), { revision: next })).not.toThrow();
  });
  it("must send a revision at all", () => {
    expect(() => savePlaybook(copy(), "{}", { revision: undefined })).toThrow(/revision/);
  });
});

describe("choosing the set to edit", () => {
  // Set 20 beside set 19: the same data, renumbered.
  const withDraft = () => {
    const dir = copy();
    mkdirSync(join(dir, "sets/20"));
    for (const f of ["playbook", "snapshot"]) {
      const j = JSON.parse(readFileSync(join(dir, `sets/19/${f}.json`), "utf8"));
      j.set = 20;
      writeFileSync(join(dir, `sets/20/${f}.json`), JSON.stringify(j));
    }
    return dir;
  };
  it("opens on the highest set but can load and save an older one", () => {
    const dir = withDraft();
    expect(listSets(dir)).toEqual([19, 20]);
    expect(editedSet(dir)).toBe(20);
    expect(loadData(dir, resolveSet(dir, "19")).snapshot.set).toBe(19);
    const p = parsePlaybook(JSON.parse(readFileSync(file(dir), "utf8")));
    p.boards[0]!.name = "Older set edit";
    savePlaybook(dir, JSON.stringify(p), { set: 19, revision: revisionOf(dir, 19) });
    expect(readFileSync(file(dir), "utf8")).toContain("Older set edit");
    expect(() => savePlaybook(dir, JSON.stringify(p), { revision: revisionOf(dir, 20) })).toThrow(/set 19, the set being edited is 20/);
  });
  it("only accepts sets that exist, so a path is never built from raw input", () => {
    const dir = withDraft();
    for (const bad of ["21", "../../x", "abc", "19.5", -1]) expect(() => resolveSet(dir, bad)).toThrow(/no set/);
  });
});

describe("readBody", () => {
  const chunks = (...parts: string[]) => (async function* () { yield* parts; })();
  it("joins chunks, and stops with a 413 past the limit", async () => {
    expect(await readBody(chunks("ab", "cd"), 10)).toBe("abcd");
    await expect(readBody(chunks("abcdef"), 5)).rejects.toMatchObject({ status: 413 });
  });
});

describe("isLocalRequest", () => {
  const ok = { host: "localhost:5190", origin: "http://localhost:5190", "content-type": "application/json" };
  it("allows reads and same-origin JSON writes on this host and port", () => {
    expect(isLocalRequest({ method: "GET", headers: { host: "127.0.0.1:5190" } }, 5190)).toBe(true);
    expect(isLocalRequest({ method: "PUT", headers: ok }, 5190)).toBe(true);
  });
  it("blocks other hosts, other origins and non-JSON writes", () => {
    expect(isLocalRequest({ method: "GET", headers: { host: "evil.com:5190" } }, 5190)).toBe(false);
    expect(isLocalRequest({ method: "PUT", headers: { ...ok, origin: "http://evil.com" } }, 5190)).toBe(false);
    expect(isLocalRequest({ method: "PUT", headers: { ...ok, origin: undefined } }, 5190)).toBe(false);
    expect(isLocalRequest({ method: "PUT", headers: { ...ok, "content-type": "text/plain" } }, 5190)).toBe(false);
  });
});
