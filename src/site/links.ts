// Geometry for the patch cables: a cubic curve from a card's right edge to the next card's left edge,
// hanging a little under its own weight, and the spot on it where the note goes (always in the gutter
// just left of the target column, so a note never lands on a card).
export type Pt = { x: number; y: number };
export type Curve = { d: string; note: Pt };

const MAX_SAG = 54;

const bez = (a: number, b: number, c: number, d: number, t: number) =>
  (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d;

export function curve(from: Pt, to: Pt, gap: number): Curve {
  const dx = Math.max(gap / 2, (to.x - from.x) / 2);
  const sag = Math.min(MAX_SAG, 10 + Math.hypot(to.x - from.x, to.y - from.y) * 0.07); // a longer cable hangs lower
  const c1 = { x: from.x + dx, y: from.y + sag };
  const c2 = { x: to.x - dx, y: to.y + sag };
  const noteX = to.x - gap / 2;
  let note = { x: noteX, y: to.y };
  let best = Infinity;
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    const x = bez(from.x, c1.x, c2.x, to.x, t);
    if (Math.abs(x - noteX) < best) {
      best = Math.abs(x - noteX);
      note = { x, y: bez(from.y, c1.y, c2.y, to.y, t) };
    }
  }
  return { d: `M${from.x},${from.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${to.x},${to.y}`, note };
}
