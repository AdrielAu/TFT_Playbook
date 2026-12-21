import { buildColumns } from "../core/columns";
import { Chart } from "./Chart";
import { dataset } from "./data";
import { Footer } from "./Footer";

export function App() {
  const { playbook, snapshot } = dataset;
  const columns = buildColumns(playbook, snapshot);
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
        <Chart columns={columns} playbook={playbook} />
      </main>
      <Footer />
    </>
  );
}
