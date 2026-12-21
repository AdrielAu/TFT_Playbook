import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadPublished, type Dataset } from "../core/dataset";
import { parsePlaybook, parseSetting } from "../core/schema";
import { serializePlaybook } from "../core/serialize";

// Server side of the editor. Runs only in the local editor server (editor/server.mjs).

export const MAX_BODY = 1_000_000;

const read = (path: string): unknown => JSON.parse(readFileSync(path, "utf8"));

// The set the editor works on: the highest numbered set folder holding a playbook and a snapshot.
// That is the published set unless a newer one has been started (it stays unpublished until Publish
// is told to switch). The site and CI always use the published set.
export const publishedSet = (dataDir: string): number => parseSetting(read(join(dataDir, "setting.json")), "setting.json").publishedSet;

export function editedSet(dataDir: string): number {
  const published = publishedSet(dataDir);
  const sets = readdirSync(join(dataDir, "sets"))
    .filter((n) => /^\d+$/.test(n) && existsSync(join(dataDir, "sets", n, "playbook.json")) && existsSync(join(dataDir, "sets", n, "snapshot.json")))
    .map(Number);
  return Math.max(published, ...sets);
}

export function loadData(dataDir: string, set: number = editedSet(dataDir)): Dataset {
  const setting = parseSetting(read(join(dataDir, "setting.json")), "setting.json");
  const dir = `sets/${set}`;
  return loadPublished({
    setting,
    aliases: read(join(dataDir, "aliases.json")),
    files: {
      [`${dir}/playbook.json`]: read(join(dataDir, dir, "playbook.json")),
      [`${dir}/snapshot.json`]: read(join(dataDir, dir, "snapshot.json")),
      ...(existsSync(join(dataDir, dir, "previous.json")) ? { [`${dir}/previous.json`]: read(join(dataDir, dir, "previous.json")) } : {}),
    },
  }, set);
}

// Trust boundary: the body comes from a browser page. It is parsed with the shared schema,
// must be for the published set, and is written with the stable serializer. The path is
// built from the edited set number, never from anything the client sent.
export function savePlaybook(dataDir: string, body: string): void {
  if (body.length > MAX_BODY) throw new Error("body too large");
  const set = editedSet(dataDir);
  const playbook = parsePlaybook(JSON.parse(body));
  if (playbook.set !== set) {
    throw new Error(`playbook is for set ${playbook.set}, the set being edited is ${set}`);
  }
  const dir = join(dataDir, "sets", String(set));
  mkdirSync(dir, { recursive: true });
  const tmp = join(dir, "playbook.json.tmp");
  writeFileSync(tmp, serializePlaybook(playbook));
  renameSync(tmp, join(dir, "playbook.json"));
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
