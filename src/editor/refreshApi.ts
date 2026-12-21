import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { accept, buildProposal, carryOver, freshPlaybook, fetchDdragon, latestVersion, newerVersion, type CarryOver, type FetchJson, type Proposal, type Summary } from "../core/refresh";
import { rememberUsed } from "../core/flags";
import { errorMessage } from "../core/message";
import { serializePlaybook, serializeSnapshot } from "../core/serialize";
import { fetchWiki, type FetchText } from "../core/wiki";
import { checkRevision, loadData } from "./api";

// Server side of the refresh. The proposal lives in memory until the maintainer accepts or
// cancels; only accept and startNewSet write files.

export type RefreshStatus = { current: string; latest: string | null; newer: string | null; error?: string };
// `carryOver` is present for a new set only: what a fresh playbook would keep, shown before it is started.
export type RefreshSummary = { ddragonVersion: string; detectedSet: number | null; newSet: boolean; summary: Summary; carryOver?: CarryOver };

// Descriptive, with no personal details.
export const USER_AGENT = "tft-playbook-editor/1.0 (hobby project; local editor tool, refresh on demand)";
const MAX_RESPONSE = 5_000_000;
const MAX_WIKI_RESPONSE = 20_000_000; // the unit module is about 1.7 MB

export const fetchJson: FetchJson = async (url) => {
  const res = await fetch(url, { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  const text = await res.text();
  if (text.length > MAX_RESPONSE) throw new Error(`${url} is too large`);
  return JSON.parse(text);
};

export const fetchText: FetchText = async (url) => {
  const res = await fetch(url, { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  const text = await res.text();
  if (text.length > MAX_WIKI_RESPONSE) throw new Error(`${url} is too large`);
  return text;
};

function write(path: string, text: string): void {
  writeFileSync(`${path}.tmp`, text);
  renameSync(`${path}.tmp`, path);
}

export function createRefresh(dataDir: string, fetcher: FetchJson = fetchJson, wikiFetcher: FetchText = fetchText) {
  let proposal: Proposal | null = null;
  const current = () => loadData(dataDir);

  return {
    // Never throws: a failed check just means no notice.
    async status(): Promise<RefreshStatus> {
      const { snapshot } = current();
      try {
        const latest = await latestVersion(fetcher);
        return { current: snapshot.ddragonVersion, latest, newer: newerVersion(latest, snapshot) };
      } catch (e) {
        return { current: snapshot.ddragonVersion, latest: null, newer: null, error: errorMessage(e) };
      }
    },
    async start(): Promise<RefreshSummary> {
      const { snapshot, aliases, playbook } = current();
      const ddragon = await fetchDdragon(fetcher, await latestVersion(fetcher));
      // A blocked or broken wiki fails the whole refresh before anything is proposed; no file is touched.
      const wiki = await fetchWiki(wikiFetcher);
      proposal = buildProposal({ snapshot, aliases, ddragon, wiki });
      return {
        ddragonVersion: proposal.snapshot.ddragonVersion,
        detectedSet: proposal.detectedSet,
        newSet: proposal.newSet,
        summary: proposal.summary,
        ...(proposal.newSet ? { carryOver: carryOver(playbook, snapshot, proposal.snapshot) } : {}),
      };
    },
    cancel(): void {
      proposal = null;
    },
    // `revision` is what the page was built from; a page that is out of date cannot accept.
    accept(patch: string, revision: unknown): void {
      if (!proposal) throw new Error("no refresh is waiting");
      checkRevision(dataDir, current().snapshot.set, revision);
      if (proposal.newSet) throw new Error(`Data Dragon is on set ${proposal.detectedSet}, a new set: start a fresh playbook instead of accepting`);
      const { snapshot: old, playbook } = current();
      const snapshot = accept(proposal, patch);
      const dir = join(dataDir, "sets", String(snapshot.set));
      mkdirSync(dir, { recursive: true });
      // The old snapshot is kept as previous.json (flags compare against it), and the playbook
      // remembers the name and icon of what it uses, so things the patch removed show greyed out.
      // Order matters: the snapshot goes last, so a failure part way leaves the old one in place.
      write(join(dir, "previous.json"), serializeSnapshot(old));
      write(join(dir, "playbook.json"), serializePlaybook(rememberUsed(playbook, old)));
      write(join(dir, "snapshot.json"), serializeSnapshot(snapshot));
      proposal = null;
    },
    // A new set gets its own folder with a fresh playbook. Set files that already exist are never
    // touched, and the published-set setting is not changed (Publish does that, when asked).
    startNewSet(patch: string, revision: unknown): { set: number; carried: number } {
      if (!proposal?.newSet) throw new Error("the waiting refresh is not a new set");
      checkRevision(dataDir, current().snapshot.set, revision);
      const { playbook } = current();
      const snapshot = accept(proposal, patch);
      const fresh = freshPlaybook(playbook, snapshot);
      const dir = join(dataDir, "sets", String(snapshot.set));
      mkdirSync(join(dataDir, "sets"), { recursive: true });
      try {
        mkdirSync(dir); // fails if the folder is already there: an existing set is never overwritten
      } catch {
        throw new Error(`set ${snapshot.set} already has a folder; it was not touched`);
      }
      try {
        write(join(dir, "playbook.json"), serializePlaybook(fresh));
        write(join(dir, "snapshot.json"), serializeSnapshot(snapshot));
      } catch (e) {
        rmSync(dir, { recursive: true, force: true }); // the folder was created just above
        throw e;
      }
      proposal = null;
      return { set: snapshot.set, carried: fresh.startingConditions.length };
    },
  };
}
