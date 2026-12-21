import type { Board } from "./schema";

const ROWS = 4;
const COLS = 7;

export type Position = NonNullable<Board["positioning"]>[number];

// Columns centre-out, so a short row sits in the middle: 3, 2, 4, 1, 5, 0, 6.
const centreOut = Array.from({ length: COLS }, (_, i) => i).sort((a, b) => Math.abs(a - 3) - Math.abs(b - 3) || a - b);
const cells = (rows: number[]) => rows.flatMap((row) => centreOut.map((col) => ({ row, col })));

// Tanks fill the front row (row 0) and spill backwards; everyone else fills from the back row
// forwards. A unit listed as a tank counts as a tank even if it also carries. Units already placed
// in `board.positioning` keep their hex; only units without one are placed.
export function autoPosition(board: Board): Position[] {
  const kept = (board.positioning ?? []).filter((p) => board.units.includes(p.unit));
  const needing = (units: string[]) => units.filter((u) => !kept.some((p) => p.unit === u));
  const tanks = needing(board.units.filter((u) => board.tanks.some((t) => t.unit === u)));
  const others = needing(board.units).filter((u) => !tanks.includes(u));
  const rows = Array.from({ length: ROWS }, (_, i) => i);
  const front = cells(rows);
  const back = cells([...rows].reverse());
  const taken = new Set(kept.map((p) => `${p.row},${p.col}`));
  const place = (units: string[], order: typeof front): Position[] =>
    units.flatMap((unit) => {
      const c = order.find((x) => !taken.has(`${x.row},${x.col}`));
      if (!c) return []; // more units than hexes: the board holds 28, a comp has at most ~10
      taken.add(`${c.row},${c.col}`);
      return [{ unit, ...c }];
    });
  const placedTanks = place(tanks, front);
  return [...kept, ...placedTanks, ...place(others, back)];
}

// Move a unit to a hex. If another unit stands there the two swap. Off-board hexes do nothing.
export function moveUnit(pos: Position[], unit: string, row: number, col: number): Position[] {
  const me = pos.find((p) => p.unit === unit);
  if (!me || row < 0 || row >= ROWS || col < 0 || col >= COLS) return pos;
  return pos.map((p) =>
    p.unit === unit ? { ...p, row, col } : p.row === row && p.col === col ? { ...p, row: me.row, col: me.col } : p,
  );
}
