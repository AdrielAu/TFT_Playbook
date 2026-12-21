import { useMemo, useState, type ReactNode } from "react";
import { defaultName, guessRoles } from "../core/name";
import { resolve, type RefKind } from "../core/resolve";
import { search } from "../core/search";
import { tiers, type Board, type Playbook, type Snapshot } from "../core/schema";
import { autoPosition, moveUnit } from "../core/position";
import { HexBoard } from "../ui/HexBoard";
import { addItem, addUnit, MAX_ITEMS, openRow, removeItem, removeUnit, rowsOf, toggleRole } from "./boardEdit";
import { LinkPanel } from "./LinkPanel";
import { placeholderName, type StepRules } from "./session";

// Board entry steps. To add a step (positioning, links), append an entry in `boardSteps`:
// rules (enter / blocked) plus a View. Back undoes a step generically (see session.ts).
export type StepContext = {
  board: Board;
  pb: Playbook;
  snapshot: Snapshot;
  aliases: Record<string, string>;
  edit: (f: (b: Board) => Board) => void;
  /** Change the whole working playbook (links). Undone by Back like everything else. */
  editPb: (f: (pb: Playbook) => Playbook) => void;
  /** Leave the step (Enter on an empty box). Does nothing while the step is blocked. */
  next: () => void;
};
export type Step = StepRules & { id: string; title: string; View: (ctx: StepContext) => ReactNode };

type Option = { id: string; name: string; kind: RefKind; hint?: string };

function Icon({ ctx, kind, id, size }: { ctx: StepContext; kind: RefKind; id: string; size: number }) {
  const r = resolve(kind, id, ctx.pb, ctx.snapshot);
  return r.iconUrl ? (
    <img className="icon" src={r.iconUrl} width={size} height={size} alt="" loading="lazy" decoding="async" />
  ) : (
    <span className="icon" style={{ width: size, height: size }} aria-hidden="true" />
  );
}

const nameOf = (ctx: StepContext, kind: RefKind, id: string) => resolve(kind, id, ctx.pb, ctx.snapshot).name;

// A search box plus icon tiles. Enter adds the first match; Enter on an empty box moves on.
// Tiles keep focus in the box (mousedown is cancelled), so typing carries on after a click.
function Find({ ctx, label, options, onPick, onEmpty }: {
  ctx: StepContext;
  label: string;
  options: Option[];
  onPick: (id: string) => void;
  onEmpty: () => void;
}) {
  const [query, setQuery] = useState("");
  const matches = useMemo(() => search(query, options, ctx.aliases), [query, options, ctx.aliases]);
  const byId = new Map(options.map((o) => [o.id, o]));
  const pick = (id: string) => {
    onPick(id);
    setQuery("");
  };
  return (
    <>
      <label className="ed-label">
        {label}
        <input
          className="ed-input"
          value={query}
          autoFocus
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (!query.trim()) return onEmpty();
            const first = matches[0];
            if (first) pick(first.id);
          }}
        />
      </label>
      <ul className="ed-tiles" aria-label={`${label} results`}>
        {matches.slice(0, 60).map((m) => {
          const o = byId.get(m.id)!;
          return (
            <li key={o.id}>
              <button type="button" className="ed-tile" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(o.id)}>
                <Icon ctx={ctx} kind={o.kind} id={o.id} size={40} />
                <span>{o.name}</span>
                {o.hint && <small>{o.hint}</small>}
              </button>
            </li>
          );
        })}
        {matches.length === 0 && <li className="ed-none">Nothing matches.</li>}
      </ul>
    </>
  );
}

const unitsStep: Step = {
  id: "units",
  title: "Units",
  blocked: (b) => (b.units.length === 0 ? "Add at least one unit." : null),
  View(ctx) {
    const { board } = ctx;
    const maxCost = board.kind === "opener" ? 3 : Infinity; // an opener is an early board: 1 to 3 cost
    const options: Option[] = Object.entries(ctx.snapshot.units)
      .filter(([id, u]) => u.cost <= maxCost && !board.units.includes(id))
      .map(([id, u]) => ({ id, name: u.name, kind: "unit", hint: `${u.cost} cost` }));
    return (
      <>
        <p className="ed-help">
          Type a few letters and press Enter. {board.kind === "opener" && "An opener offers 1 to 3 cost units only. "}
          Enter on an empty box moves on.
        </p>
        <Find ctx={ctx} label="Add unit" options={options} onPick={(id) => ctx.edit((b) => addUnit(b, id))} onEmpty={ctx.next} />
        <ul className="ed-chips" aria-label="Units on this board">
          {board.units.map((u) => (
            <li key={u}>
              <button type="button" className="ed-chip" onClick={() => ctx.edit((b) => removeUnit(b, u))}>
                <Icon ctx={ctx} kind="unit" id={u} size={24} />
                {nameOf(ctx, "unit", u)}
                <span aria-hidden="true"> ×</span>
                <span className="sr-only"> remove</span>
              </button>
            </li>
          ))}
        </ul>
      </>
    );
  },
  // unitsStep has no enter: roles are guessed when the next step opens.
};

const itemsStep: Step = {
  id: "items",
  title: "Carries, tanks and items",
  enter(b, snapshot) {
    if (b.carries.length || b.tanks.length) return b;
    const { carry, tank } = guessRoles(b.units, snapshot);
    return {
      ...b,
      carries: carry ? [{ unit: carry, items: [] }] : [],
      tanks: tank ? [{ unit: tank, items: [] }] : [],
    };
  },
  View(ctx) {
    const { board } = ctx;
    const rows = rowsOf(board);
    const [cursor, setCursor] = useState(0);
    const current = rows[Math.min(cursor, rows.length - 1)];
    const options: Option[] = Object.entries(ctx.snapshot.items)
      .filter(([, i]) => i.kind !== "component")
      .map(([id, i]) => ({ id, name: i.name, kind: "item" }));
    const add = (item: string) => {
      const at = Math.min(cursor, rows.length - 1);
      const after = addItem(board, at, item);
      ctx.edit(() => after);
      setCursor(openRow(after, at));
    };
    return (
      <>
        <p className="ed-help">
          Mark who carries and who tanks. Typed items fill the current row (up to {MAX_ITEMS}), then move to the next.
        </p>
        <ul className="ed-roles" aria-label="Roles">
          {board.units.map((u) => (
            <li key={u}>
              <span>{nameOf(ctx, "unit", u)}</span>
              {(["carries", "tanks"] as const).map((role) => (
                <button
                  key={role}
                  type="button"
                  className="ed-toggle"
                  aria-pressed={board[role].some((h) => h.unit === u)}
                  onClick={() => ctx.edit((b) => toggleRole(b, role, u))}
                >
                  {role === "carries" ? "Carry" : "Tank"}
                </button>
              ))}
            </li>
          ))}
        </ul>
        {rows.length === 0 ? (
          <p className="ed-help">Mark at least one carry or tank to give it items.</p>
        ) : (
          <ul className="ed-rows" aria-label="Item rows">
            {rows.map((r, i) => (
              <li key={`${r.role}-${r.unit}`} data-current={r === current}>
                <button type="button" className="ed-row-pick" onClick={() => setCursor(i)} aria-pressed={r === current}>
                  {nameOf(ctx, "unit", r.unit)} <small>{r.role === "carries" ? "carry" : "tank"}</small>
                </button>
                <span className="ed-items">
                  {r.items.map((it, k) => (
                    <button
                      key={`${it}-${k}`}
                      type="button"
                      className="ed-item"
                      title={`Remove ${nameOf(ctx, "item", it)}`}
                      onClick={() => {
                        ctx.edit((b) => removeItem(b, i, k));
                        setCursor(i);
                      }}
                    >
                      <Icon ctx={ctx} kind="item" id={it} size={32} />
                      <span className="sr-only">Remove {nameOf(ctx, "item", it)}</span>
                    </button>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        )}
        <Find ctx={ctx} label="Add item" options={options} onPick={add} onEmpty={ctx.next} />
      </>
    );
  },
};

const nameStep: Step = {
  id: "name",
  title: "Name and tier",
  enter(b, snapshot) {
    if (b.name !== placeholderName(b.kind)) return b;
    return { ...b, name: defaultName(b.units, (b.carries[0] ?? b.tanks[0])?.unit, snapshot) || b.name };
  },
  blocked: (b) => (!b.name.trim() ? "Give the board a name." : b.kind !== "transition" && !b.tier ? "Pick a tier." : null),
  View({ board, edit, next }) {
    return (
      <>
        <label className="ed-label">
          Name
          <input
            className="ed-input"
            value={board.name}
            autoFocus
            onChange={(e) => edit((b) => ({ ...b, name: e.target.value }))}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), next())}
          />
        </label>
        {board.kind !== "transition" && (
          <div
            role="radiogroup"
            aria-label="Tier"
            className="ed-tiers"
            onKeyDown={(e) => {
              const t = tiers.find((x) => x === e.key.toUpperCase());
              if (t) edit((b) => ({ ...b, tier: t }));
              if (e.key === "Enter") (e.preventDefault(), next());
            }}
          >
            {tiers.map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={board.tier === t}
                className="tier ed-tier"
                data-tier={t}
                onClick={() => edit((b) => ({ ...b, tier: t }))}
              >
                {t}
              </button>
            ))}
          </div>
        )}
      </>
    );
  },
};

const notesStep: Step = {
  id: "notes",
  title: "Notes",
  View({ board, edit }) {
    return (
      <label className="ed-label">
        Notes (economy, levelling, how to play it)
        <textarea
          className="ed-input"
          rows={8}
          value={board.notes ?? ""}
          autoFocus
          onChange={(e) =>
            edit((b) => {
              const { notes: _old, ...rest } = b;
              return e.target.value ? { ...rest, notes: e.target.value } : rest;
            })
          }
        />
      </label>
    );
  },
};

// Comps only. Starts from autoPosition; units already placed keep their hex when the board is re-entered,
// and only units added since are placed.
const positionStep: Step = {
  id: "position",
  title: "Positioning",
  enter(b) {
    const have = b.positioning ?? [];
    if (b.units.length === have.length && b.units.every((u) => have.some((p) => p.unit === u))) return b;
    return { ...b, positioning: autoPosition(b) };
  },
  View(ctx) {
    const pos = ctx.board.positioning ?? [];
    return (
      <>
        <p className="ed-help">
          Tanks start in front, everyone else behind. Click a unit, then a hex, or drag a unit onto a hex. Dropping on another unit swaps them.
        </p>
        <HexBoard
          placements={pos.map((p) => ({ ...p, unit: resolve("unit", p.unit, ctx.pb, ctx.snapshot) }))}
          onMove={(unit, row, col) => ctx.edit((b) => ({ ...b, positioning: moveUnit(b.positioning ?? [], unit, row, col) }))}
        />
      </>
    );
  },
};

const linksStep: Step = {
  id: "links",
  title: "Links",
  View: (ctx) => <LinkPanel pb={ctx.pb} snapshot={ctx.snapshot} cardId={ctx.board.id} editPb={ctx.editPb} />,
};

// Links stay last.
export const boardSteps = (kind: Board["kind"]): Step[] =>
  kind === "comp"
    ? [unitsStep, itemsStep, nameStep, positionStep, notesStep, linksStep]
    : [unitsStep, itemsStep, nameStep, notesStep, linksStep];
