import { useRef, useState } from "react";
import { buildColumns } from "../core/columns";
import { buildDetails } from "../core/details";
import { useCardView, ViewSwitch } from "../ui/cardView";
import { Chart } from "./Chart";
import { dataset } from "./data";
import { DetailsSheet } from "./DetailsSheet";
import { Footer } from "./Footer";
import { JumpNav } from "./JumpNav";
import { readout } from "./readout";

export function App() {
  const { playbook, snapshot } = dataset;
  const columns = buildColumns(playbook, snapshot);
  const [view, setView] = useCardView();
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [traced, setTraced] = useState<string | null>(null);
  const route = traced ? readout(columns, playbook, traced) : null;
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
    <div className="frame" data-details={details ? "" : undefined}>
      <header className="site-head">
        <h1>TFT Playbook</h1>
        <span className="patch">
          Set {snapshot.set} · Patch {snapshot.patch}
        </span>
        <p className="readout" role="status" data-lit={route ? "" : undefined}>
          {route ? (
            <>
              <b>{route.name}</b> <span>{route.reach}</span>
            </>
          ) : (
            "Follow the flowchart from your early game to a top 4."
          )}
        </p>
        <ViewSwitch view={view} onChange={setView} />
      </header>
      <JumpNav />
      <div className="scroller" data-view={view} tabIndex={0} role="region" aria-label="Playbook chart, scrolls both ways">
        <main>
          <Chart view={view} columns={columns} playbook={playbook} onDetails={openDetails} onTrace={setTraced} />
        </main>
        <Footer />
      </div>
      {details && <DetailsSheet details={details} onClose={closeDetails} onOpenCard={setDetailsId} />}
    </div>
  );
}
