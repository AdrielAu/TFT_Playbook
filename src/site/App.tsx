import { useRef, useState } from "react";
import { buildColumns } from "../core/columns";
import { buildDetails } from "../core/details";
import { PlaybookCard } from "../ui/Parts";
import { dataset } from "./data";
import { DetailsSheet } from "./DetailsSheet";
import { Footer } from "./Footer";

export function App() {
  const { playbook, snapshot } = dataset;
  const columns = Object.values(buildColumns(playbook, snapshot));
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const details = detailsId ? buildDetails(playbook, snapshot, detailsId) : undefined;
  const closeDetails = () => {
    setDetailsId(null);
    opener.current?.focus();
  };
  return (
    <>
      <header className="site-head">
        <h1>
          TFT <span>Playbook</span>
        </h1>
        <span className="patch">
          Set {snapshot.set} · Patch {snapshot.patch}
        </span>
        <p className="tagline">Hand-drawn routes from your starting board to a late-game comp.</p>
      </header>
      <main className="scroller" tabIndex={0} aria-label="Playbook chart, scrolls sideways">
        <div className="chart">
          {columns.map((col) => (
            <section key={col.title} className="col" aria-labelledby={`h-${col.title}`}>
              <h2 id={`h-${col.title}`}>
                {col.title} <small>{col.cards.length}</small>
              </h2>
              {col.cards.length === 0 ? (
                <p className="empty">Nothing here yet.</p>
              ) : (
                <ul>
                  {col.cards.map((card) => (
                    <li key={card.id}>
                      <PlaybookCard
                        card={card}
                        {...(card.condition
                          ? {}
                          : {
                              onDetails: (id: string, el: HTMLElement) => {
                                opener.current = el;
                                setDetailsId(id);
                              },
                            })}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </main>
      {details && <DetailsSheet details={details} onClose={closeDetails} onOpenCard={setDetailsId} />}
      <Footer />
    </>
  );
}
