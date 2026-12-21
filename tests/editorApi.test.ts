import { cpSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isLocalRequest, savePlaybook } from "../src/editor/api";
import { serializePlaybook } from "../src/core/serialize";
import { parsePlaybook } from "../src/core/schema";

const copy = () => {
  const dir = mkdtempSync(join(tmpdir(), "tft-"));
  cpSync("data", dir, { recursive: true });
  return dir;
};
const file = (dir: string) => join(dir, "sets/19/playbook.json");

describe("savePlaybook", () => {
  it("writes a valid playbook in the stable format", () => {
    const dir = copy();
    const p = parsePlaybook(JSON.parse(readFileSync(file(dir), "utf8")));
    p.boards[0]!.name = "Renamed";
    savePlaybook(dir, JSON.stringify(p));
    expect(readFileSync(file(dir), "utf8")).toBe(serializePlaybook(p));
  });
  it("rejects an invalid playbook and leaves the file alone", () => {
    const dir = copy();
    const before = readFileSync(file(dir), "utf8");
    expect(() => savePlaybook(dir, JSON.stringify({ set: 19, boards: "no" }))).toThrow();
    expect(() => savePlaybook(dir, "not json")).toThrow();
    expect(readFileSync(file(dir), "utf8")).toBe(before);
  });
  it("rejects a playbook for another set", () => {
    const dir = copy();
    const p = parsePlaybook(JSON.parse(readFileSync(file(dir), "utf8")));
    expect(() => savePlaybook(dir, JSON.stringify({ ...p, set: 20 }))).toThrow(/set 20/);
  });
  it("rejects an oversized body", () => {
    expect(() => savePlaybook(copy(), " ".repeat(1_000_001))).toThrow(/too large/);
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
