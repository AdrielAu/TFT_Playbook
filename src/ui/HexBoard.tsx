import { useState } from "react";
import type { Resolved } from "../core/resolve";

export type HexPlacement = { unit: Resolved; row: number; col: number };

export const HEX_ROWS = 4;
export const HEX_COLS = 7;

// The 4-by-7 positioning board. Shared: the editor's positioning step reuses it.
// With `onMove` every hex is a button: click (or Enter) a unit, then a hex; or drag a unit onto a hex.
export function HexBoard({ placements, onMove }: { placements: HexPlacement[]; onMove?: (unit: string, row: number, col: number) => void }) {
  const [picked, setPicked] = useState<string>();
  const at = (row: number, col: number) => placements.find((p) => p.row === row && p.col === col);
  return (
    <div className="hex-board" role="group" aria-label="Positioning board, 4 rows of 7">
      {Array.from({ length: HEX_ROWS }, (_, row) => (
        <div key={row} className="hex-row" data-odd={row % 2 === 1 || undefined}>
          {Array.from({ length: HEX_COLS }, (_, col) => {
            const p = at(row, col);
            if (onMove) {
              const drop = (unit: string | undefined) => {
                if (unit) onMove(unit, row, col);
                setPicked(undefined);
              };
              return (
                <button
                  key={col}
                  type="button"
                  className={`hex hex-edit${p?.unit.gone ? " gone" : ""}`}
                  data-cost={p?.unit.cost}
                  data-picked={(p && p.unit.id === picked) || undefined}
                  aria-pressed={p ? p.unit.id === picked : undefined}
                  aria-label={
                    p
                      ? `${p.unit.name}, row ${row + 1}, column ${col + 1}${picked ? ", move here" : ""}`
                      : `Empty, row ${row + 1}, column ${col + 1}${picked ? ", move here" : ""}`
                  }
                  title={p?.unit.name}
                  draggable={!!p}
                  onDragStart={(e) => p && e.dataTransfer.setData("text/plain", p.unit.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    drop(e.dataTransfer.getData("text/plain"));
                  }}
                  onClick={() => (picked ? drop(picked) : p && setPicked(p.unit.id))}
                >
                  {p?.unit.iconUrl && <img className="icon" src={p.unit.iconUrl} alt="" draggable={false} decoding="async" />}
                </button>
              );
            }
            if (!p) return <div key={col} className="hex" aria-hidden="true" />;
            return (
              <div
                key={col}
                className={`hex${p.unit.gone ? " gone" : ""}`}
                data-cost={p.unit.cost}
                role="img"
                aria-label={`${p.unit.name}, row ${row + 1}, column ${col + 1}`}
                title={p.unit.name}
              >
                {p.unit.iconUrl && <img className="icon" src={p.unit.iconUrl} alt="" loading="lazy" decoding="async" />}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
