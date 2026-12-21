import { useMemo, useState } from "react";
import { buildCatalog } from "../core/catalog";
import { buildColumns } from "../core/columns";
import { reach } from "../core/pick";
import { resolve } from "../core/resolve";
import { Picker } from "../ui/Picker";
import { Chart } from "./Chart";
import { dataset } from "./data";
import { Footer } from "./Footer";

export function App() {
  const { playbook, snapshot } = dataset;
  const columns = buildColumns(playbook, snapshot);
  const tabs = useMemo(() => buildCatalog(playbook, snapshot), [playbook, snapshot]);
  const [picks, setPicks] = useState<string[]>([]);
  const toggle = (id: string) => setPicks((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const pickAdd = (id: string) => setPicks((p) => (p.includes(id) ? p : [...p, id]));
  const names = (id: string) => {
    const e = tabs.flatMap((t) => t.entries).find((x) => x.id === id);
    return e ?? resolve("item", id, playbook, snapshot);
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
      <div className="picker-wrap">
        <Picker
          tabs={tabs}
          picks={picks}
          onToggle={toggle}
          onClear={() => setPicks([])}
          reachOf={(id) => reach(playbook, id)}
          names={names}
        />
      </div>
      <main className="scroller" tabIndex={0} aria-label="Playbook chart, scrolls sideways">
        <Chart columns={columns} playbook={playbook} picks={picks} onPick={pickAdd} />
      </main>
      <Footer />
    </>
  );
}
