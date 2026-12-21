import { useId, useState } from "react";
import { search } from "../core/search";
import type { CatalogTab } from "../core/catalog";
import "./picker.css";

// Shared by the public site and the editor (S key). `reachOf` gives the "N comps" line; omit it to hide that line.
export function Picker({
  tabs,
  picks,
  onToggle,
  onClear,
  reachOf,
  names,
}: {
  tabs: CatalogTab[];
  picks: string[];
  onToggle: (id: string) => void;
  onClear?: () => void;
  reachOf?: (id: string) => number;
  /** Name and icon of a pick, for its chip. */
  names: (id: string) => { name: string; iconUrl?: string };
}) {
  const [tab, setTab] = useState(0);
  const [query, setQuery] = useState("");
  const base = useId();
  const shown = search(query, tabs[tab]!.entries);
  return (
    <section className="picker" aria-label="Pick what you have">
      <div className="picker-tabs" role="tablist" aria-label="What you have">
        {tabs.map((t, i) => (
          <button
            key={t.label}
            type="button"
            role="tab"
            id={`${base}-t${i}`}
            aria-selected={i === tab}
            aria-controls={`${base}-panel`}
            onClick={() => setTab(i)}
          >
            {t.label}
          </button>
        ))}
        <input
          type="search"
          className="picker-search"
          placeholder={`Search ${tabs[tab]!.label.toLowerCase()}`}
          aria-label={`Search ${tabs[tab]!.label}`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <ul className="tiles" role="tabpanel" id={`${base}-panel`} aria-labelledby={`${base}-t${tab}`}>
        {shown.map((e) => {
          const on = picks.includes(e.id);
          const n = reachOf?.(e.id);
          return (
            <li key={e.id}>
              <button type="button" className="tile" aria-pressed={on} onClick={() => onToggle(e.id)}>
                {e.iconUrl ? <img className="icon" src={e.iconUrl} width={60} height={60} alt="" loading="lazy" decoding="async" /> : <span className="icon" style={{ width: 60, height: 60 }} />}
                <span className="tile-name">{e.name}</span>
                {n !== undefined && <span className="tile-reach">{n === 1 ? "1 comp" : `${n} comps`}</span>}
              </button>
            </li>
          );
        })}
        {shown.length === 0 && <li className="empty">Nothing matches "{query}".</li>}
      </ul>
      <div className="you-have">
        <span className="you-have-label">You have</span>
        {picks.length === 0 && <span className="empty">nothing picked yet</span>}
        <ul className="chips">
          {picks.map((id) => {
            const r = names(id);
            return (
              <li key={id}>
                <button type="button" className="chip" onClick={() => onToggle(id)} aria-label={`Remove ${r.name}`}>
                  {r.iconUrl && <img className="icon" src={r.iconUrl} width={24} height={24} alt="" />}
                  {r.name}
                  <span aria-hidden="true">×</span>
                </button>
              </li>
            );
          })}
        </ul>
        {picks.length > 0 && onClear && (
          <button type="button" className="chip-clear" onClick={onClear}>
            Clear
          </button>
        )}
      </div>
    </section>
  );
}
