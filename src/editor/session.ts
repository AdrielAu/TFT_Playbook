import type { Board, Playbook, Snapshot } from "../core/schema";

// One open side sheet. `pb` is the working copy shown in the chart; the saved playbook is
// untouched until Save, so Cancel just drops the session. `marks` holds a copy of `pb` from
// each step already left, so Back restores everything that step changed (a pick, a link,
// whatever a later ticket adds) without any step knowing about undo.
export type Session = { boardId: string; isNew: boolean; pb: Playbook; marks: Playbook[]; step: number };

export type StepRules = {
  /** Runs when the step is entered (guesses, defaults). Undone by Back with everything else. */
  enter?: (board: Board, snapshot: Snapshot) => Board;
  /** A reason the user can't leave the step yet, or null. */
  blocked?: (board: Board) => string | null;
};

export const placeholderName = (kind: Board["kind"]) => `New ${kind}`;

export const boardOf = (s: Session): Board => s.pb.boards.find((b) => b.id === s.boardId)!;

export const mapBoard = (s: Session, f: (b: Board) => Board): Session => ({
  ...s,
  pb: { ...s.pb, boards: s.pb.boards.map((b) => (b.id === s.boardId ? f(b) : b)) },
});

export const mapPlaybook = (s: Session, f: (pb: Playbook) => Playbook): Session => ({ ...s, pb: f(s.pb) });

export function startNew(playbook: Playbook, kind: Board["kind"], id: string): Session {
  const board: Board = {
    id,
    kind,
    name: placeholderName(kind),
    // A tier is chosen by the maintainer on the Name step (it blocks Next until then).
    units: [],
    carries: [],
    tanks: [],
  };
  return { boardId: id, isNew: true, pb: { ...playbook, boards: [...playbook.boards, board] }, marks: [], step: 0 };
}

export const startEdit = (playbook: Playbook, boardId: string): Session => ({
  boardId,
  isNew: false,
  pb: playbook,
  marks: [],
  step: 0,
});

export function advance(s: Session, steps: StepRules[], snapshot: Snapshot): Session {
  if (s.step >= steps.length - 1) return s;
  const moved = { ...s, marks: [...s.marks, s.pb], step: s.step + 1 };
  const enter = steps[moved.step]?.enter;
  return enter ? mapBoard(moved, (b) => enter(b, snapshot)) : moved;
}

export function goBack(s: Session): Session {
  const pb = s.marks[s.marks.length - 1];
  return pb ? { ...s, pb, marks: s.marks.slice(0, -1), step: s.step - 1 } : s;
}

export function deleteBoard(pb: Playbook, boardId: string): Playbook {
  return {
    ...pb,
    boards: pb.boards.filter((b) => b.id !== boardId),
    links: pb.links.filter((l) => l.from !== boardId && l.to !== boardId),
    skippedSuggestions: pb.skippedSuggestions.filter((x) => x.board !== boardId),
  };
}
