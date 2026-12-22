import type { Columns } from "../core/columns";
import { trace } from "../core/trace";
import type { Playbook } from "../core/schema";

const words: Record<keyof Columns, [string, string]> = {
  startingConditions: ["starting condition", "starting conditions"],
  openers: ["opener", "openers"],
  transitions: ["transition", "transitions"],
  comps: ["comp", "comps"],
};

/** What the header's readout says about a traced card: its name, and how many other cards its route touches in each column. */
export function readout(columns: Columns, playbook: Playbook, cardId: string): { name: string; reach: string } | null {
  const all = Object.entries(columns) as Array<[keyof Columns, Columns[keyof Columns]]>;
  const card = all.flatMap(([, c]) => c.cards).find((c) => c.id === cardId);
  if (!card) return null;
  const { cards } = trace(playbook, cardId);
  const parts = all.flatMap(([key, col]) => {
    const n = col.cards.filter((c) => c.id !== cardId && cards.has(c.id)).length;
    return n ? [`${n} ${words[key][n === 1 ? 0 : 1]}`] : [];
  });
  return { name: card.name, reach: parts.join(", ") || "no links yet" };
}
