import { useEffect, useState } from "react";

// The ids of the chart's columns (`h-<key>` in Chart.tsx), with names short enough for a phone.
const COLUMNS = [
  { id: "h-startingConditions", label: "Start" },
  { id: "h-openers", label: "Openers" },
  { id: "h-transitions", label: "Transitions" },
  { id: "h-comps", label: "Comps" },
];

const columnOf = (id: string) => document.getElementById(id)?.closest<HTMLElement>(".col");

// On a small screen the chart is several screens wide: one tap goes to a column, and the bar says which one is showing.
export function JumpNav() {
  const [current, setCurrent] = useState(COLUMNS[0]!.id);
  useEffect(() => {
    const scroller = document.querySelector<HTMLElement>(".scroller");
    if (!scroller) return;
    const update = () => {
      const middle = scroller.getBoundingClientRect().left + scroller.clientWidth / 2;
      const started = COLUMNS.filter((c) => (columnOf(c.id)?.getBoundingClientRect().left ?? Infinity) <= middle);
      setCurrent((started.at(-1) ?? COLUMNS[0]!).id);
    };
    update();
    scroller.addEventListener("scroll", update, { passive: true });
    return () => scroller.removeEventListener("scroll", update);
  }, []);
  const go = (id: string) => {
    const scroller = document.querySelector<HTMLElement>(".scroller");
    const col = columnOf(id);
    if (!scroller || !col) return;
    const left = col.getBoundingClientRect().left - scroller.getBoundingClientRect().left - parseFloat(getComputedStyle(scroller).paddingLeft);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    scroller.scrollBy({ left, behavior: reduce ? "auto" : "smooth" });
  };
  return (
    <nav className="jump" aria-label="Chart columns">
      {COLUMNS.map((c) => (
        <button key={c.id} type="button" aria-current={c.id === current ? "true" : undefined} onClick={() => go(c.id)}>
          {c.label}
        </button>
      ))}
    </nav>
  );
}
