import { execFileSync } from "node:child_process";
import { publishCheck, type PublishCheck } from "../core/publishCheck";
import { loadData } from "./api";

// Server side of Publish, and the one place CI and the editor both get their answer from
// (scripts/publish-check.mjs runs checkData). Runs only in the local editor server and CI.

export const checkData = (dataDir: string): PublishCheck => {
  const { playbook, snapshot, previous } = loadData(dataDir);
  return publishCheck(playbook, snapshot, previous);
};

export type PublishResult =
  | { ok: true; commit: string; message: string }
  | { ok: false; message: string; blockers?: PublishCheck["blockers"] };

const BRANCH = "main";
const fail = (message: string): PublishResult => ({ ok: false, message });

// shortcut: synchronous git calls block the local server for a moment; fine for one maintainer.
const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } }).trim();
const gitError = (e: unknown) => {
  const err = e as { stderr?: string; message?: string };
  return (err.stderr || err.message || String(e)).trim();
};

/**
 * Checks again on this machine (the browser's answer is never trusted), then commits the data
 * folder and nothing else, and pushes to main. Never forces. Everything it can't do safely comes
 * back as a message instead.
 */
export function publish(dataDir: string): PublishResult {
  const check = checkData(dataDir);
  if (check.blockers.length > 0) return { ok: false, message: "Publish is blocked", blockers: check.blockers };

  try {
    const branch = git(dataDir, "branch", "--show-current");
    if (branch !== BRANCH) return fail(`This checkout is not on ${BRANCH} (it is on ${branch || "no branch"}). Switch to ${BRANCH} to publish.`);
    if (git(dataDir, "status", "--porcelain", "--", ".") === "") return fail("Nothing to publish: the data files have no changes.");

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

    // Question for #25 goes here: if the published set is about to change, ask before committing.

    const message = "data: publish playbook";
    git(dataDir, "add", "--", ".");
    // --only commits just these paths, whatever else is modified or staged.
    git(dataDir, "commit", "--only", "-m", message, "--", ".");
    const commit = git(dataDir, "rev-parse", "HEAD");
    try {
      git(dataDir, "push", "origin", `HEAD:${BRANCH}`);
    } catch (e) {
      // Take the commit back so the edits are as they were, and nothing is half published.
      git(dataDir, "reset", "--soft", "HEAD~1");
      git(dataDir, "reset", "-q", "--", ".");
      return fail(`The push was rejected, so nothing was published (your edits are still here, uncommitted): ${gitError(e)}`);
    }
    return { ok: true, commit, message };
  } catch (e) {
    return fail(`Git failed: ${gitError(e)}`);
  }
}
