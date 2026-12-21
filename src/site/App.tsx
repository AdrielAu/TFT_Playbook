import { buildColumns } from "../core/columns";
import { dataset } from "./data";

// Plain skeleton: ticket #13 does the design.
export function App() {
  const { playbook, snapshot } = dataset;
  const columns = Object.values(buildColumns(playbook, snapshot));
  return (
    <main>
      <h1>TFT Playbook</h1>
      <p>
        Set {snapshot.set}, patch {snapshot.patch}
      </p>
      <div style={{ display: "flex", gap: "1rem", overflowX: "auto" }}>
        {columns.map((col) => (
          <section key={col.title} style={{ minWidth: "12rem" }}>
            <h2>
              {col.title} ({col.cards.length})
            </h2>
            <ul>
              {col.cards.map((card) => (
                <li key={card.id}>
                  {card.tier ? `${card.tier} ` : ""}
                  {card.name}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
