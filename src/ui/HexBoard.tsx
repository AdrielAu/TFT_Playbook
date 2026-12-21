import type { Resolved } from "../core/resolve";

export type HexPlacement = { unit: Resolved; row: number; col: number };

export const HEX_ROWS = 4;
export const HEX_COLS = 7;

// The 4-by-7 positioning board. Shared: the editor's positioning step reuses it.
export function HexBoard({ placements }: { placements: HexPlacement[] }) {
  const at = (row: number, col: number) => placements.find((p) => p.row === row && p.col === col);
  return (
    <div className="hex-board" role="group" aria-label="Positioning board, 4 rows of 7">
      {Array.from({ length: HEX_ROWS }, (_, row) => (
        <div key={row} className="hex-row" data-odd={row % 2 === 1 || undefined}>
          {Array.from({ length: HEX_COLS }, (_, col) => {
            const p = at(row, col);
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
