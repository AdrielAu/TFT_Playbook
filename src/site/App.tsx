import { useRef, useState } from "react";
import { buildColumns } from "../core/columns";
import { buildDetails } from "../core/details";
import { useCardView, ViewSwitch } from "../ui/cardView";
import { Chart } from "./Chart";
import { dataset } from "./data";
import { DetailsSheet } from "./DetailsSheet";
import { Footer } from "./Footer";

export function App() {
  const { playbook, snapshot } = dataset;
  const columns = buildColumns(playbook, snapshot);
  const [view, setView] = useCardView();
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const details = detailsId ? buildDetails(playbook, snapshot, detailsId) : undefined;
  const closeDetails = () => {
    setDetailsId(null);
    opener.current?.focus();
  };
  const openDetails = (id: string, el: HTMLElement) => {
    opener.current = el;
    setDetailsId(id);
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
        <ViewSwitch view={view} onChange={setView} />
        <p className="tagline">Hand-drawn routes from your starting board to a late-game comp.</p>
      </header>
      <main className="scroller" tabIndex={0} aria-label="Playbook chart, scrolls sideways">
        <Chart view={view} columns={columns} playbook={playbook} onDetails={openDetails} />
      </main>
      {details && <DetailsSheet details={details} onClose={closeDetails} onOpenCard={setDetailsId} />}
      <Footer />
    </>
  );
}
