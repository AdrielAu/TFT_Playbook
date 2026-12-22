import type { ReactNode } from "react";
import type { Details, Holder } from "../core/details";
import { HexBoard } from "./HexBoard";
import { Icon, ItemRow, LEFT, TierBadge } from "./Parts";
import type { Tier } from "../core/schema";

function HolderRows({ holders, role }: { holders: Holder[]; role: string }) {
  if (holders.length === 0) return <p className="empty">No {role.toLowerCase()}s listed.</p>;
  return (
    <ul className="holders">
      {holders.map((h, i) => (
        <li key={`${h.unit.id}-${i}`} className={`holder${h.unit.gone ? " gone" : ""}`} data-cost={h.unit.cost}>
          <Icon r={h.unit} size={48} />
          <span className="holder-name">
            {h.unit.name}
            {h.unit.gone && <span className="sr-only"> ({LEFT})</span>}
          </span>
          {h.items.length === 0 ? <span className="empty">No items</span> : <ItemRow items={h.items} label={`${h.unit.name} items`} />}
        </li>
      ))}
    </ul>
  );
}

const kindLabel = { opener: "Opener", transition: "Transition", comp: "Late-game comp" };

export function DetailsView({ details: d, onOpenCard, close }: { details: Details; onOpenCard?: (id: string) => void; close?: ReactNode }) {
  const linkList = (links: Details["linksIn"], empty: string) =>
    links.length === 0 ? (
      <p className="empty">{empty}</p>
    ) : (
      <ul className="link-list">
        {links.map((l) => (
          <li key={l.id}>
            {onOpenCard && !l.condition ? (
              <button type="button" className="link-btn" onClick={() => onOpenCard(l.id)}>
                {l.name}
              </button>
            ) : (
              <strong>{l.name}</strong>
            )}
            {l.note && <span className="link-note">{l.note}</span>}
          </li>
        ))}
      </ul>
    );
  return (
    <div className="details">
      <header className="details-head">
        {d.tier && <TierBadge tier={d.tier as Tier} />}
        <div>
          <h2 className="details-title">{d.name}</h2>
          <span className="details-kind">{kindLabel[d.kind]}</span>
        </div>
        {close}
      </header>

      {d.notes && (
        <section aria-labelledby="d-notes">
          <h3 id="d-notes">Notes</h3>
          <p className="notes">{d.notes}</p>
        </section>
      )}

      <section aria-labelledby="d-carries">
        <h3 id="d-carries">Carries</h3>
        <HolderRows holders={d.carries} role="Carry" />
      </section>
      <section aria-labelledby="d-tanks">
        <h3 id="d-tanks">Tanks</h3>
        <HolderRows holders={d.tanks} role="Tank" />
      </section>

      {d.positioning && (
        <section aria-labelledby="d-pos">
          <h3 id="d-pos">Positioning</h3>
          <HexBoard placements={d.positioning} />
        </section>
      )}

      <section aria-labelledby="d-units">
        <h3 id="d-units">Units</h3>
        <ul className="holders board-units">
          {d.units.map((u, i) => (
            <li key={`${u.unit.id}-${i}`} className={`holder${u.unit.gone ? " gone" : ""}`} data-cost={u.unit.cost}>
              <Icon r={u.unit} size={48} />
              <span className="holder-name">
                {u.unit.name}
                {u.unit.gone && <span className="sr-only"> ({LEFT})</span>}
              </span>
              <ul className="trait-icons" aria-label={`${u.unit.name} traits`}>
                {u.traits.map((t) => (
                  <li key={t.id} title={t.name}>
                    <Icon r={t} size={30} />
                    <span className="sr-only">{t.name}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="d-traits">
        <h3 id="d-traits">Traits</h3>
        <ul className="trait-counts">
          {d.traits.map(({ trait, count }) => (
            <li key={trait.id}>
              <Icon r={trait} size={30} />
              <span>{trait.name}</span>
              <b>{count}</b>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="d-in">
        <h3 id="d-in">Comes from</h3>
        {linkList(d.linksIn, "Nothing links in.")}
      </section>
      <section aria-labelledby="d-out">
        <h3 id="d-out">Leads to</h3>
        {linkList(d.linksOut, "Nothing links out.")}
      </section>
    </div>
  );
}
