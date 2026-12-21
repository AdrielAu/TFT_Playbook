import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { accept, buildProposal, fetchDdragon, latestVersion, newerVersion, type FetchJson, type Proposal, type Summary } from "../core/refresh";
import { serializeSnapshot } from "../core/serialize";
import { fetchWiki, type FetchText } from "../core/wiki";
import { loadData } from "./api";

// Server side of the refresh. The proposal lives in memory until the maintainer accepts or
// cancels; only accept writes a file (the published set's snapshot).

export type RefreshStatus = { current: string; latest: string | null; newer: string | null; error?: string };
export type RefreshSummary = { ddragonVersion: string; detectedSet: number | null; newSet: boolean; summary: Summary };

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
        return { current: snapshot.ddragonVersion, latest: null, newer: null, error: e instanceof Error ? e.message : String(e) };
      }
    },
    async start(): Promise<RefreshSummary> {
      const { snapshot, aliases } = current();
      const ddragon = await fetchDdragon(fetcher, await latestVersion(fetcher));
      // A blocked or broken wiki fails the whole refresh before anything is proposed; no file is touched.
      const wiki = await fetchWiki(wikiFetcher);
      proposal = buildProposal({ snapshot, aliases, ddragon, wiki });
      return { ddragonVersion: proposal.snapshot.ddragonVersion, detectedSet: proposal.detectedSet, newSet: proposal.newSet, summary: proposal.summary };
    },
    cancel(): void {
      proposal = null;
    },
    accept(patch: string): void {
      if (!proposal) throw new Error("no refresh is waiting");
      if (proposal.newSet) throw new Error(`Data Dragon is on set ${proposal.detectedSet}; starting a new set is not built yet`);
      const snapshot = accept(proposal, patch);
      const dir = join(dataDir, "sets", String(snapshot.set));
      mkdirSync(dir, { recursive: true });
      const tmp = join(dir, "snapshot.json.tmp");
      writeFileSync(tmp, serializeSnapshot(snapshot));
      renameSync(tmp, join(dir, "snapshot.json"));
      proposal = null;
    },
  };
}
