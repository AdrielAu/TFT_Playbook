import { execFileSync } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { serializePlaybook } from "../src/core/serialize";
import { parsePlaybook } from "../src/core/schema";
import { dataFiles } from "../src/editor/publishApi";
import { editedSet, revisionOf } from "../src/editor/api";
import { checkData, publish as publishWith, previewPublish } from "../src/editor/publishApi";

// A frozen copy of the seed data, so these tests don't depend on what is committed in data/.
const seedData = "tests/fixtures/data";

const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", args, { cwd, encoding: "utf8", env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } }).trimEnd();

// A throwaway clone whose origin is a local bare repo in the temp folder. Nothing here can reach GitHub.
function setup() {
  const root = mkdtempSync(join(tmpdir(), "tft-pub-"));
  const origin = join(root, "origin.git");
  const repo = join(root, "work");
  git(root, "init", "--bare", "-b", "main", origin);
  mkdirSync(repo);
  git(repo, "init", "-b", "main");
  git(repo, "config", "user.email", "t@example.com");
  git(repo, "config", "user.name", "Test");
  git(repo, "config", "commit.gpgsign", "false");
  cpSync(seedData, join(repo, "data"), { recursive: true });
  writeFileSync(join(repo, "notes.txt"), "one\n");
  writeFileSync(join(repo, "other.txt"), "one\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-m", "start");
  git(repo, "remote", "add", "origin", origin);
  git(repo, "push", "-u", "origin", "main");
  expect(git(repo, "remote", "get-url", "origin").startsWith(root)).toBe(true);
  return { root, origin, repo, data: join(repo, "data") };
}
// What the page would send: the set it is viewing (the highest by default) and the revision it loaded.
const publish = (data: string, extra: { set?: number; switchTo?: unknown } = {}) =>
  publishWith(data, { revision: revisionOf(data, extra.set ?? editedSet(data)), ...extra });
const playbookFile = (data: string) => join(data, "sets/19/playbook.json");
const edit = (data: string, f: (p: any) => void) => {
  const p = parsePlaybook(JSON.parse(readFileSync(playbookFile(data), "utf8")));
  f(p);
  writeFileSync(playbookFile(data), serializePlaybook(p));
};
const rename = (data: string) => edit(data, (p) => (p.boards[0].name = "Renamed"));

describe("publish", () => {
  it("commits only the data files and pushes to main, leaving other work alone", async () => {
    const { repo, origin, data } = setup();
    rename(data);
    writeFileSync(join(repo, "notes.txt"), "two\n"); // modified
    writeFileSync(join(repo, "other.txt"), "two\n"); // staged
    git(repo, "add", "other.txt");
    writeFileSync(join(repo, "new.txt"), "x\n"); // untracked

    const r = await publish(data);
    expect(r).toMatchObject({ ok: true });
    expect(git(origin, "show", "--name-only", "--format=", "main")).toBe("data/sets/19/playbook.json");
    expect(git(origin, "rev-parse", "main")).toBe(git(repo, "rev-parse", "HEAD"));
    expect(readFileSync(join(repo, "notes.txt"), "utf8")).toBe("two\n");
    expect(git(repo, "status", "--porcelain")).toBe(" M notes.txt\nM  other.txt\n?? new.txt");
  });

  it("commits only the known data files, not a leftover .tmp or a stray file beside them", async () => {
    const { origin, data } = setup();
    rename(data);
    writeFileSync(join(data, "sets/19/playbook.json.tmp"), "half written");
    writeFileSync(join(data, "sets/19/notes.txt"), "mine");
    writeFileSync(join(data, "scratch.json"), "{}");
    expect(await publish(data)).toMatchObject({ ok: true });
    expect(git(origin, "show", "--name-only", "--format=", "main")).toBe("data/sets/19/playbook.json");
    expect(dataFiles(data)).toEqual(["setting.json", "aliases.json", "sets/19/playbook.json", "sets/19/snapshot.json"]);
  });

  it("refuses a page that is out of date, committing nothing", async () => {
    const { repo, origin, data } = setup();
    const stale = revisionOf(data, 19);
    rename(data); // saved by another tab since the page loaded
    const before = git(origin, "rev-parse", "main");
    expect(() => publishWith(data, { revision: stale })).toThrow(/changed on disk/);
    expect(git(origin, "rev-parse", "main")).toBe(before);
    expect(git(repo, "rev-parse", "HEAD")).toBe(before);
  });

  it("refuses with the blockers, committing nothing", async () => {
    const { repo, origin, data } = setup();
    const snapFile = join(data, "sets/19/snapshot.json");
    const snap = JSON.parse(readFileSync(snapFile, "utf8"));
    delete snap.units[parsePlaybook(JSON.parse(readFileSync(playbookFile(data), "utf8"))).boards[0]!.units[0]!];
    writeFileSync(snapFile, JSON.stringify(snap));
    const before = git(origin, "rev-parse", "main");
    const r = await publish(data);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.blockers?.length).toBeGreaterThan(0);
    expect(git(repo, "rev-parse", "HEAD")).toBe(before);
    expect(git(origin, "rev-parse", "main")).toBe(before);
  });

  it("says so when the checkout is not on main", async () => {
    const { repo, data } = setup();
    git(repo, "checkout", "-b", "feature");
    rename(data);
    const r = await publish(data);
    expect(r).toMatchObject({ ok: false, message: expect.stringMatching(/not on main.*feature/i) });
    expect(git(repo, "log", "--format=%s")).toBe("start");
  });

  it("says so when there is nothing to publish", async () => {
    const { data } = setup();
    expect(await publish(data)).toMatchObject({ ok: false, message: expect.stringMatching(/nothing to publish/i) });
  });

  it("refuses to push other unpushed commits along with the data", async () => {
    const { repo, data } = setup();
    writeFileSync(join(repo, "notes.txt"), "two\n");
    git(repo, "commit", "-am", "my other work");
    rename(data);
    const r = await publish(data);
    expect(r).toMatchObject({ ok: false, message: expect.stringMatching(/not pushed/i) });
    expect(git(repo, "log", "--format=%s")).toBe("my other work\nstart");
  });

  it("says so when main is behind origin", async () => {
    const { root, origin, repo, data } = setup();
    const other = join(root, "other");
    git(root, "clone", origin, other);
    git(other, "config", "user.email", "t@example.com");
    git(other, "config", "user.name", "Test");
    writeFileSync(join(other, "z.txt"), "z");
    git(other, "add", "-A");
    git(other, "commit", "-m", "elsewhere");
    git(other, "push", "origin", "main");
    rename(data);
    const r = await publish(data);
    expect(r).toMatchObject({ ok: false, message: expect.stringMatching(/behind|pull/i) });
    expect(git(repo, "log", "--format=%s")).toBe("start");
  });

  it("when the push is rejected, says so, never forces, and gives the edits back uncommitted", async () => {
    const { repo, origin, data } = setup();
    writeFileSync(join(origin, "hooks/pre-receive"), "#!/bin/sh\necho 'no pushes today' >&2\nexit 1\n");
    chmodSync(join(origin, "hooks/pre-receive"), 0o755);
    rename(data);
    const r = await publish(data);
    expect(r).toMatchObject({ ok: false, message: expect.stringMatching(/push was rejected.*no pushes today/is) });
    expect(git(repo, "log", "--format=%s")).toBe("start");
    expect(readFileSync(playbookFile(data), "utf8")).toContain("Renamed");
    expect(git(repo, "status", "--porcelain")).toBe(" M data/sets/19/playbook.json");
  });
});

describe("publishing a new set", () => {
  // Set 20 sits beside set 19 as an unpublished draft: the same data, renumbered.
  const draft = (data: string, tweak?: (snap: any) => void) => {
    mkdirSync(join(data, "sets/20"));
    for (const f of ["playbook", "snapshot"]) {
      const j = JSON.parse(readFileSync(join(data, `sets/19/${f}.json`), "utf8"));
      j.set = 20;
      if (f === "snapshot") tweak?.(j);
      writeFileSync(join(data, `sets/20/${f}.json`), JSON.stringify(j, null, 2) + "\n");
    }
  };
  const settingIn = (data: string) => JSON.parse(readFileSync(join(data, "setting.json"), "utf8")).publishedSet;
  const broken = (snap: any) => { for (const u of Object.values<any>(snap.units)) u.traits = []; };

  it("commits the new set without switching the published set unless asked", async () => {
    const { origin, data } = setup();
    draft(data);
    expect(await publish(data)).toMatchObject({ ok: true });
    expect(git(origin, "show", "--name-only", "--format=", "main").split("\n").sort()).toEqual(["data/sets/20/playbook.json", "data/sets/20/snapshot.json"]);
    expect(settingIn(data)).toBe(19);
  });
  it("a draft with blockers can still be committed, but not switched to", async () => {
    const { origin, data } = setup();
    draft(data, broken);
    expect(checkData(data).blockers).toEqual([]);
    expect(checkData(data, 20).blockers.length).toBeGreaterThan(0);
    const r = await publish(data, { switchTo: 20 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.blockers?.length).toBeGreaterThan(0);
    expect(settingIn(data)).toBe(19);
    expect(await publish(data)).toMatchObject({ ok: true });
    expect(git(origin, "show", "--name-only", "--format=", "main")).not.toMatch(/setting/);
  });
  it("switches only when asked for the set being edited, in the same commit", async () => {
    const { origin, data } = setup();
    draft(data);
    expect(await publish(data, { switchTo: 20 })).toMatchObject({ ok: true });
    expect(settingIn(data)).toBe(20);
    expect(git(origin, "show", "--name-only", "--format=", "main")).toMatch(/data\/setting\.json/);
    expect(JSON.parse(git(origin, "show", "main:data/setting.json"))).toEqual({ publishedSet: 20 });
  });
  it("refuses a switch to any other set and changes nothing", async () => {
    const { repo, origin, data } = setup();
    draft(data);
    const before = git(origin, "rev-parse", "main");
    for (const switchTo of [19, 21, 0, "20" as unknown as number]) {
      expect(await publish(data, { switchTo })).toMatchObject({ ok: false });
    }
    expect(settingIn(data)).toBe(19);
    expect(git(repo, "rev-parse", "HEAD")).toBe(before);
  });
  it("can switch back to an older set that is being viewed, only when asked", async () => {
    const { origin, data } = setup();
    draft(data);
    expect(await publish(data, { switchTo: 20 })).toMatchObject({ ok: true, publishedSet: 20 });
    expect(await publish(data, { set: 19 })).toMatchObject({ ok: false }); // nothing changed, not switched
    expect(settingIn(data)).toBe(20);
    expect(previewPublish(data, 19, true)).toMatchObject({ publishedSet: 20, editedSet: 19 });
    expect(await publish(data, { set: 19, switchTo: 19 })).toMatchObject({ ok: true, publishedSet: 19 });
    expect(JSON.parse(git(origin, "show", "main:data/setting.json"))).toEqual({ publishedSet: 19 });
  });
  it("refuses to switch to a set the page is not viewing", async () => {
    const { data } = setup();
    draft(data);
    expect(await publish(data, { set: 19, switchTo: 20 })).toMatchObject({ ok: false });
    expect(settingIn(data)).toBe(19);
  });
  it("puts the setting back when the push is rejected", async () => {
    const { origin, data } = setup();
    draft(data);
    writeFileSync(join(origin, "hooks/pre-receive"), "#!/bin/sh\nexit 1\n");
    chmodSync(join(origin, "hooks/pre-receive"), 0o755);
    expect(await publish(data, { switchTo: 20 })).toMatchObject({ ok: false });
    expect(settingIn(data)).toBe(19);
  });
});
