// Search that ignores case and punctuation: "ksante" finds K'Sante, "guinsoo" finds Guinsoo's Rageblade.
export const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export type Entry = { id: string; name: string };

// Names starting with the query come first, then names containing it, then
// aliases (name -> id, from aliases.json). Empty query returns everything by name.
export function search<T extends Entry>(query: string, entries: T[], aliases: Record<string, string> = {}): T[] {
  const q = norm(query);
  const byName = [...entries].sort((a, b) => a.name.localeCompare(b.name));
  if (!q) return byName;
  const starts = byName.filter((e) => norm(e.name).startsWith(q));
  const has = byName.filter((e) => !norm(e.name).startsWith(q) && norm(e.name).includes(q));
  const found = new Set([...starts, ...has].map((e) => e.id));
  const viaAlias = byName.filter(
    (e) => !found.has(e.id) && Object.entries(aliases).some(([alias, id]) => id === e.id && norm(alias).includes(q)),
  );
  return [...starts, ...has, ...viaAlias];
}
