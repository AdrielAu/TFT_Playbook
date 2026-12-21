import type { ReactNode } from "react";
import type { Resolved } from "../core/resolve";
import type { Card as CardData, CardUnit } from "../core/columns";
import type { Tier } from "../core/schema";
import "./ui.css";

const LEFT = "left the game";

function Icon({ r, size }: { r: Resolved; size: number }) {
  if (!r.iconUrl) return <span className="icon" style={{ width: size, height: size }} aria-hidden="true" />;
  // Name is shown (units, conditions) or given as the alt text (items), so screen readers get one label.
  return <img className="icon" src={r.iconUrl} width={size} height={size} alt="" loading="lazy" decoding="async" />;
}

export function UnitTile({ unit, items }: CardUnit) {
  return (
    <div className={`unit${unit.gone ? " gone" : ""}`} data-cost={unit.cost}>
      <Icon r={unit} size={60} />
      <span className="unit-name">{unit.name}</span>
      {unit.gone && <span className="sr-only">({LEFT})</span>}
      {items.length > 0 && (
        <ul className="item-row" aria-label={`${unit.name} items`}>
          {items.map((item, i) => (
            <li key={`${item.id}-${i}`} className={`item${item.gone ? " gone" : ""}`} title={item.name}>
              <Icon r={item} size={40} />
              <span className="sr-only">
                {item.name}
                {item.gone ? ` (${LEFT})` : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function TierBadge({ tier }: { tier: Tier }) {
  return (
    <span className="tier" data-tier={tier} role="img" aria-label={`Tier ${tier}`}>
      {tier}
    </span>
  );
}

export function PlaybookCard({ card, traced, action }: { card: CardData; traced?: boolean; action?: ReactNode }) {
  const { condition } = card;
  return (
    <article className="card">
      <div className="card-head">
        {card.tier && <TierBadge tier={card.tier} />}
        <h3 className="card-title">
          {traced === undefined ? (
            card.name
          ) : (
            <button type="button" className="card-trace" aria-pressed={traced}>
              {card.name}
            </button>
          )}
        </h3>
        {action}
      </div>
      {condition && (
        <div className={`card-condition${condition.gone ? " gone" : ""}`}>
          <Icon r={condition} size={60} />
          {condition.gone && <span className="gone-note">{LEFT}</span>}
        </div>
      )}
      {card.units.length > 0 && (
        <div className="card-units">
          {card.units.map((u, i) => (
            <UnitTile key={`${u.unit.id}-${i}`} {...u} />
          ))}
        </div>
      )}
    </article>
  );
}
