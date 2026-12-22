import { useId, useState } from "react";
import { search } from "../core/search";
import type { CatalogTab } from "../core/catalog";
import "./picker.css";

// The editor's S key: choose a starting condition to add.
export function Picker({
  tabs,
  onToggle,
}: {
  tabs: CatalogTab[];
  onToggle: (id: string) => void;
}) {
  const [tab, setTab] = useState(0);
  const [query, setQuery] = useState("");
  const base = useId();
  const shown = search(query, tabs[tab]!.entries);
  return (
    <section className="picker" aria-label="Pick a starting condition">
      <div className="picker-tabs" role="tablist" aria-label="Category">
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
          return (
            <li key={e.id}>
              <button type="button" className="tile" onClick={() => onToggle(e.id)}>
                {e.iconUrl ? <img className="icon" src={e.iconUrl} width={60} height={60} alt="" loading="lazy" decoding="async" /> : <span className="icon" style={{ width: 60, height: 60 }} />}
                <span className="tile-name">{e.name}</span>
              </button>
            </li>
          );
        })}
        {shown.length === 0 && <li className="empty">Nothing matches "{query}".</li>}
      </ul>
    </section>
  );
}
