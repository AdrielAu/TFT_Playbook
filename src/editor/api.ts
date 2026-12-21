import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { errorMessage } from "../core/message";
import { loadSet, type Dataset } from "../core/dataset";
import { parsePlaybook, parseSetting } from "../core/schema";
import { serializePlaybook } from "../core/serialize";

// Server side of the editor. Runs only in the local editor server (editor/server.mjs).

export { errorMessage };
export const MAX_BODY = 1_000_000;

/** An error the server answers with a specific status (413 too large, 409 stale); anything else is a 400. */
export class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** Reads a request body as text, stopping with a 413 once it is longer than `limit`. */
export async function readBody(req: AsyncIterable<string | Uint8Array>, limit: number): Promise<string> {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > limit) throw new HttpError(413, "body too large");
  }
  return body;
}

const read = (path: string): unknown => JSON.parse(readFileSync(path, "utf8"));

// The set the site and CI show.
export const publishedSet = (dataDir: string): number => parseSetting(read(join(dataDir, "setting.json")), "setting.json").publishedSet;

/** Every set folder holding a playbook and a snapshot, lowest first. */
export function listSets(dataDir: string): number[] {
  return readdirSync(join(dataDir, "sets"))
    .filter((n) => /^\d+$/.test(n) && existsSync(join(dataDir, "sets", n, "playbook.json")) && existsSync(join(dataDir, "sets", n, "snapshot.json")))
    .map(Number)
    .sort((a, b) => a - b);
}

// The set the editor opens on: the highest one. That is the published set unless a newer one has been
// started (it stays unpublished until Publish is told to switch).
export const editedSet = (dataDir: string): number => Math.max(publishedSet(dataDir), ...listSets(dataDir));

/** The set a request asks for (a number or numeric text), or the default. Only existing set folders are accepted, so a path is never built from raw input. */
export function resolveSet(dataDir: string, requested?: unknown): number {
  if (requested === undefined || requested === null || requested === "") return editedSet(dataDir);
  const n = Number(requested);
  if (!listSets(dataDir).includes(n)) throw new Error(`there is no set ${String(requested)}`);
  return n;
}

export function loadData(dataDir: string, set: number = editedSet(dataDir)): Dataset {
  const setting = parseSetting(read(join(dataDir, "setting.json")), "setting.json");
  const dir = `sets/${set}`;
  return loadSet({
    setting,
    aliases: read(join(dataDir, "aliases.json")),
    files: {
      [`${dir}/playbook.json`]: read(join(dataDir, dir, "playbook.json")),
      [`${dir}/snapshot.json`]: read(join(dataDir, dir, "snapshot.json")),
      ...(existsSync(join(dataDir, dir, "previous.json")) ? { [`${dir}/previous.json`]: read(join(dataDir, dir, "previous.json")) } : {}),
    },
  }, set);
}

/** What the page was built from: a hash of the set's files on disk. Any write to them (another tab, a refresh, a hand edit) changes it. */
export function revisionOf(dataDir: string, set: number): string {
  const hash = createHash("sha1");
  for (const name of ["playbook.json", "snapshot.json", "previous.json"]) {
    const path = join(dataDir, "sets", String(set), name);
    hash.update(`${name}\n`).update(existsSync(path) ? readFileSync(path) : "");
  }
  return hash.digest("hex");
}

/** Throws a 409 when the files changed since the page loaded them. Every write that starts from what the page shows goes through here. */
export function checkRevision(dataDir: string, set: number, revision: unknown): void {
  if (typeof revision !== "string" || revision === "") throw new HttpError(400, "the request has no revision of the data it was based on");
  if (revision !== revisionOf(dataDir, set)) {
    throw new HttpError(409, `The data files changed on disk since this page loaded (another tab, a refresh, or an edit by hand), so nothing was written. Your unsaved work is still on screen; copy what you need, then reload the page.`);
  }
}

// Trust boundary: the body comes from a browser page. It is parsed with the shared schema,
// must be for the chosen set, must be based on the files as they are now, and is written with the
// stable serializer. The path is built from a set number found in the data folder, never from
// anything the client sent. Returns the new revision.
export function savePlaybook(dataDir: string, body: string, request: { set?: unknown; revision: unknown }): string {
  if (body.length > MAX_BODY) throw new HttpError(413, "body too large");
  const set = resolveSet(dataDir, request.set);
  checkRevision(dataDir, set, request.revision);
  const playbook = parsePlaybook(JSON.parse(body));
  if (playbook.set !== set) {
    throw new Error(`playbook is for set ${playbook.set}, the set being edited is ${set}`);
  }
  const dir = join(dataDir, "sets", String(set));
  mkdirSync(dir, { recursive: true });
  const tmp = join(dir, "playbook.json.tmp");
  writeFileSync(tmp, serializePlaybook(playbook));
  renameSync(tmp, join(dir, "playbook.json"));
  return revisionOf(dataDir, set);
}

// DNS-rebinding and cross-site guard: the Host must be this machine at this port, and a write
// must come from the editor page itself (same Origin) as JSON.
export function isLocalRequest(
  req: { method?: string; headers: Record<string, string | string[] | undefined> },
  port: number,
): boolean {
  const host = req.headers.host;
  if (host !== `localhost:${port}` && host !== `127.0.0.1:${port}`) return false;
  if (req.method === "GET" || req.method === "HEAD") return true;
  const type = String(req.headers["content-type"] ?? "");
  return req.headers.origin === `http://${host}` && type.startsWith("application/json");
}
