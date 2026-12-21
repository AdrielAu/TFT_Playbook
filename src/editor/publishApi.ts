import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { publishCheck, type PublishCheck } from "../core/publishCheck";
import { checkRevision, listSets, loadData, publishedSet, resolveSet } from "./api";

// Server side of Publish, and the one place CI and the editor both get their answer from
// (scripts/publish-check.mjs runs checkData). Runs only in the local editor server and CI.

// Checks the set that would be live after this publish: the published set, or, when switching,
// the set being switched to. CI passes nothing and so checks the published set of the committed files.
export const checkData = (dataDir: string, switchTo?: number): PublishCheck => {
  const { playbook, snapshot, previous } = loadData(dataDir, switchTo ?? publishedSet(dataDir));
  return publishCheck(playbook, snapshot, previous);
};

// What the Publish dialog shows: the check for the chosen outcome, and the two sets involved
// (`editedSet` is the one the page is working on, the one a switch would make live).
export const previewPublish = (dataDir: string, set: unknown, switching: boolean) => {
  const edited = resolveSet(dataDir, set);
  return { ...checkData(dataDir, switching ? edited : undefined), publishedSet: publishedSet(dataDir), editedSet: edited };
};

export type PublishResult =
  | { ok: true; commit: string; message: string; publishedSet: number }
  | { ok: false; message: string; blockers?: PublishCheck["blockers"] };

const BRANCH = "main";
const fail = (message: string): PublishResult => ({ ok: false, message });

// shortcut: synchronous git calls block the local server for a moment; fine for one maintainer.
const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } }).trim();
// The files a publish may commit: the two top-level files and, per set, the playbook, snapshot and
// previous snapshot. Anything else under data/ (a leftover .tmp, notes) is never committed.
export function dataFiles(dataDir: string): string[] {
  const files = ["setting.json", "aliases.json"];
  for (const n of listSets(dataDir)) for (const f of ["playbook.json", "snapshot.json", "previous.json"]) files.push(`sets/${n}/${f}`);
  return files.filter((f) => existsSync(join(dataDir, f)));
}
const gitError = (e: unknown) => {
  const err = e as { stderr?: string; message?: string };
  return (err.stderr || err.message || String(e)).trim();
};

/**
 * Checks again on this machine (the browser's answer is never trusted, and it must have been looking at
 * the files as they are now), then commits the known data files and nothing else, and pushes to main. Never forces. Everything it can't do safely comes
 * back as a message instead.
 */
export function publish(dataDir: string, options: { set?: unknown; revision: unknown; switchTo?: unknown }): PublishResult {
  const edited = resolveSet(dataDir, options.set);
  checkRevision(dataDir, edited, options.revision);
  // The published set changes only on an explicit request naming the set being edited (the
  // browser's yes is not enough on its own: this check is the enforcement).
  const switching = options.switchTo !== undefined;
  if (switching && (options.switchTo !== edited || options.switchTo === publishedSet(dataDir))) {
    return fail(`Not switching: ${String(options.switchTo)} is not a set that is being edited and is not live.`);
  }
  const check = checkData(dataDir, switching ? edited : undefined);
  if (check.blockers.length > 0) return { ok: false, message: "Publish is blocked", blockers: check.blockers };

  const settingFile = join(dataDir, "setting.json");
  const settingBefore = readFileSync(settingFile, "utf8");
  const restoreSetting = () => writeFileSync(settingFile, settingBefore);
  try {
    const branch = git(dataDir, "branch", "--show-current");
    if (branch !== BRANCH) return fail(`This checkout is not on ${BRANCH} (it is on ${branch || "no branch"}). Switch to ${BRANCH} to publish.`);
    try {
      git(dataDir, "fetch", "origin", BRANCH);
    } catch (e) {
      return fail(`Could not reach origin to check ${BRANCH}: ${gitError(e)}`);
    }
    const remote = `origin/${BRANCH}`;
    try {
      git(dataDir, "merge-base", "--is-ancestor", remote, "HEAD");
    } catch {
      return fail(`${BRANCH} is behind or has diverged from ${remote}. Pull first, then publish.`);
    }
    // Pushing would carry any other local commits along, which is not the maintainer's call here.
    const ahead = Number(git(dataDir, "rev-list", "--count", `${remote}..HEAD`));
    if (ahead > 0) return fail(`${BRANCH} has ${ahead} commit(s) that are not pushed yet. Push or move them first, so publishing sends only the data.`);

    // The switch is written here, after every check that can refuse, and put back on any failure.
    if (switching) writeFileSync(settingFile, JSON.stringify({ publishedSet: options.switchTo }, null, 2) + "\n");
    const files = dataFiles(dataDir);
    if (git(dataDir, "status", "--porcelain", "--", ...files) === "") {
      restoreSetting();
      return fail("Nothing to publish: the data files have no changes.");
    }

    const message = switching ? `data: publish playbook and switch to set ${String(options.switchTo)}` : "data: publish playbook";
    git(dataDir, "add", "--", ...files);
    // --only commits just these paths, whatever else is modified or staged.
    git(dataDir, "commit", "--only", "-m", message, "--", ...files);
    const commit = git(dataDir, "rev-parse", "HEAD");
    try {
      git(dataDir, "push", "origin", `HEAD:${BRANCH}`);
    } catch (e) {
      restoreSetting();
      // Take the commit back so the edits are as they were, and nothing is half published.
      git(dataDir, "reset", "--soft", "HEAD~1");
      git(dataDir, "reset", "-q", "--", ...files);
      return fail(`The push was rejected, so nothing was published (your edits are still here, uncommitted): ${gitError(e)}`);
    }
    return { ok: true, commit, message, publishedSet: switching ? edited : publishedSet(dataDir) };
  } catch (e) {
    restoreSetting();
    return fail(`Git failed: ${gitError(e)}`);
  }
}
