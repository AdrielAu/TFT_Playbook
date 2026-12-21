import type { Board } from "../core/schema";

// Pure edits of one board. Carries and tanks always stay inside `units`.
export const MAX_ITEMS = 3;
export type Role = "carries" | "tanks";
export type Row = { role: Role; unit: string; items: string[] };

export const rowsOf = (b: Board): Row[] => [
  ...b.carries.map((h) => ({ role: "carries" as const, ...h })),
  ...b.tanks.map((h) => ({ role: "tanks" as const, ...h })),
];

export const addUnit = (b: Board, unit: string): Board =>
  b.units.includes(unit) ? b : { ...b, units: [...b.units, unit] };

export const removeUnit = (b: Board, unit: string): Board => ({
  ...b,
  units: b.units.filter((u) => u !== unit),
  carries: b.carries.filter((h) => h.unit !== unit),
  tanks: b.tanks.filter((h) => h.unit !== unit),
  ...(b.positioning ? { positioning: b.positioning.filter((p) => p.unit !== unit) } : {}),
});

export const toggleRole = (b: Board, role: Role, unit: string): Board =>
  b[role].some((h) => h.unit === unit)
    ? { ...b, [role]: b[role].filter((h) => h.unit !== unit) }
    : { ...b, [role]: [...b[role], { unit, items: [] }] };

const setItems = (b: Board, row: number, f: (items: string[]) => string[]): Board => {
  const { role, unit } = rowsOf(b)[row] ?? {};
  if (!role) return b;
  return { ...b, [role]: b[role].map((h) => (h.unit === unit ? { ...h, items: f(h.items) } : h)) };
};

export const addItem = (b: Board, row: number, item: string): Board =>
  setItems(b, row, (items) => (items.length >= MAX_ITEMS ? items : [...items, item]));

export const removeItem = (b: Board, row: number, index: number): Board =>
  setItems(b, row, (items) => items.filter((_, i) => i !== index));

// Where typed items go next: `from` while it has room, else the next row with room.
export function openRow(b: Board, from: number): number {
  const rows = rowsOf(b);
  const room = (i: number) => (rows[i]?.items.length ?? MAX_ITEMS) < MAX_ITEMS;
  for (let k = 0; k < rows.length; k++) {
    const i = (from + k) % rows.length;
    if (room(i)) return i;
  }
  return Math.min(from, Math.max(rows.length - 1, 0));
}
