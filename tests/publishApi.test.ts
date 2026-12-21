import { execFileSync } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { serializePlaybook } from "../src/core/serialize";
import { parsePlaybook } from "../src/core/schema";
import { publish } from "../src/editor/publishApi";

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
  cpSync("data", join(repo, "data"), { recursive: true });
  writeFileSync(join(repo, "notes.txt"), "one\n");
  writeFileSync(join(repo, "other.txt"), "one\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-m", "start");
  git(repo, "remote", "add", "origin", origin);
  git(repo, "push", "-u", "origin", "main");
  expect(git(repo, "remote", "get-url", "origin").startsWith(root)).toBe(true);
  return { root, origin, repo, data: join(repo, "data") };
}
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
