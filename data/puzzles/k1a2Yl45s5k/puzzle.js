// Title: Monty Python And The Ghostly Trail
// Author: Peter C Hayward
// Video: https://www.youtube.com/watch?v=k1a2Yl45s5k
// Source: https://cracking-the-cryptic.web.app/sudoku/tLmqnGRNPL

// Standard 9x9 Sudoku with a 1-cell-wide orthogonally connected python starting
// at the purple 1 (R8C1) that cannot touch itself orthogonally or diagonally
// (beyond consecutive cells along the path, including 90-degree turns).
// Blue squares cannot be on the python and show the count of python cells among
// their up-to-8 surrounding (king-move) squares. All possible blue squares are
// given: every non-blue cell that is off the python must have a digit different
// from its surrounding python count.
// A ghost is a non-zero pure translation of the python within the grid with the
// same shape, digits, and orientation; blue squares ignore the ghost, the ghost
// begins and ends on the original python, and it may overlap elsewhere.

const shape = new Shape('9x9');
const graph = cellGraph(shape);

// Givens transcribed from the puzzle grid.
const givens = [
  ['R2C5', 8],
  ['R3C8', 7],
  ['R6C2', 4],
  ['R6C4', 1],
  ['R8C1', 1],
  ['R8C5', 5],
];

// Purple circle marking the start of the python.
const startCell = 'R8C1';

// Blue squares transcribed from the puzzle underlays.
const blueCells = [
  'R6C2', 'R8C2', 'R9C2',
  'R7C7', 'R9C7', 'R9C9',
  'R3C4', 'R3C5', 'R4C6', 'R5C5',
];
const blueSet = new Set(blueCells);

// Python membership overlay VP: 1 = off python, 2 = interior (orthogonal
// degree 2), 3 = endpoint (orthogonal degree 1; R8C1 plus one other tail).
const OFF = 1;
const BODY = 2;
const END = 3;
const python = graph.makeOverlay('VP');

// Orthogonal degree NFA over [VP(cell), ...VP(orthogonal neighbours)]:
// OFF accepts any neighbour states; BODY requires exactly 2 ON neighbours;
// END requires exactly 1 ON neighbour. Combined with ConnectedValues and two
// ENDs, this forces a single simple path with no orthogonal self-touch.
const degreeSpec = NFA.encodeSpec({
  startState: { phase: 'SELF' },
  transition: (state, value) => {
    if (state.phase === 'SELF') {
      if (value === OFF) return { phase: 'ANY' };
      if (value === BODY) return { phase: 'COUNT', target: 2, count: 0 };
      if (value === END) return { phase: 'COUNT', target: 1, count: 0 };
      return undefined;
    }
    if (state.phase === 'ANY') {
      return value >= OFF && value <= END ? { phase: 'ANY' } : undefined;
    }
    if (value === OFF) return state;
    if (value === BODY || value === END) {
      const next = state.count + 1;
      return next <= state.target
        ? { phase: 'COUNT', target: state.target, count: next }
        : undefined;
    }
    return undefined;
  },
  accept: (state) => state.phase === 'ANY' || state.count === state.target,
}, shape);

// 2x2 diagonal no-self-touch NFA over [VP(tl), VP(tr), VP(bl), VP(br)]:
// tracks the 4-bit occupancy mask and rejects both diagonal checkerboards
// (0b1001, 0b0110) and full 2x2 blocks (0b1111), while allowing 3-cell L-turns.
const noDiagTouchSpec = NFA.encodeSpec({
  startState: { step: 0, mask: 0 },
  transition: ({ step, mask }, value) => {
    if (value < OFF || value > END || step >= 4) return undefined;
    const nextMask = mask | ((value === OFF ? 0 : 1) << step);
    const nextStep = step + 1;
    if (nextStep === 4) {
      if (nextMask === 0b1001 || nextMask === 0b0110 || nextMask === 0b1111) {
        return undefined;
      }
      return { step: 4, mask: 0 };
    }
    return { step: nextStep, mask: nextMask };
  },
  accept: ({ step }) => step === 4,
}, shape);

// Blue square minesweeper NFA over [grid(cell), ...VP(king neighbours)]:
// reads target digit (1..8) and accepts iff exactly target neighbours are ON.
const blueCountSpec = NFA.encodeSpec({
  startState: { phase: 'TARGET' },
  transition: (state, value) => {
    if (state.phase === 'TARGET') {
      return value <= 8
        ? { phase: 'COUNT', target: value, count: 0 }
        : undefined;
    }
    if (value === OFF) return state;
    if (value === BODY || value === END) {
      const next = state.count + 1;
      return next <= state.target
        ? { phase: 'COUNT', target: state.target, count: next }
        : undefined;
    }
    return undefined;
  },
  accept: (state) => state.phase === 'COUNT' && state.count === state.target,
}, shape);

// Negative blue-square NFA over [VP(cell), grid(cell), ...VP(king neighbours)]:
// if VP(cell) is ON (or digit is 9, or neighbour count exceeds digit), enters
// PASS; otherwise accepts iff the final ON-neighbour count differs from digit.
const nonBlueSpec = NFA.encodeSpec({
  startState: { phase: 'SELF' },
  transition: (state, value) => {
    if (state.phase === 'SELF') {
      if (value === BODY || value === END) return { phase: 'PASS' };
      if (value === OFF) return { phase: 'TARGET' };
      return undefined;
    }
    if (state.phase === 'PASS') return state;
    if (state.phase === 'TARGET') {
      if (value === 9) return { phase: 'PASS' };
      return { phase: 'COUNT', target: value, count: 0 };
    }
    if (value === OFF) return state;
    if (value === BODY || value === END) {
      const next = state.count + 1;
      if (next > state.target) return { phase: 'PASS' };
      return { phase: 'COUNT', target: state.target, count: next };
    }
    return undefined;
  },
  accept: (state) => state.phase === 'PASS' ||
    (state.phase === 'COUNT' && state.count !== state.target),
}, shape);

// Ghost translation chain NFA over multi-segment chains along shift +(dr, dc).
// Each segment is [VP(c0), grid(c0), VP(c1), grid(c1), ...] where c_{i+1} =
// c_i + (dr, dc) and the cell after the last element is off-grid.
// States:
//   IDLE        : previous cell was OFF (or start of chain)
//   SKIP_DIGIT  : just read VP=OFF; ignore this cell's digit and return IDLE
//   READ_DIGIT  : just read VP=BODY/END; capture its digit for the shifted cell
//   PREV_ON     : previous cell was ON with `digit`; if `needOn` (previous was
//                 END), current cell's VP must be ON; next check digit match
//   CHECK_DIGIT : verify current cell's digit equals `digit`, then advance
// Requiring IDLE at SEGMENT_BREAK and accept forces every chain-ending cell
// (whose shifted image is off-grid) to have VP=OFF.
const ghostChainSpec = NFA.encodeSpec({
  startState: { phase: 'IDLE' },
  transition: (state, value) => {
    if (value === SEGMENT_BREAK) {
      return state.phase === 'IDLE' ? { phase: 'IDLE' } : undefined;
    }
    switch (state.phase) {
      case 'IDLE':
        if (value === OFF) return { phase: 'SKIP_DIGIT' };
        if (value === BODY) return { phase: 'READ_DIGIT', needOn: false };
        if (value === END) return { phase: 'READ_DIGIT', needOn: true };
        return undefined;
      case 'SKIP_DIGIT':
        return { phase: 'IDLE' };
      case 'READ_DIGIT':
        return { phase: 'PREV_ON', digit: value, needOn: state.needOn };
      case 'PREV_ON':
        if (value === OFF) {
          if (state.needOn) return undefined;
          return { phase: 'CHECK_DIGIT', digit: state.digit, next: 'IDLE' };
        }
        if (value === BODY) {
          return { phase: 'CHECK_DIGIT', digit: state.digit, next: 'BODY' };
        }
        if (value === END) {
          return { phase: 'CHECK_DIGIT', digit: state.digit, next: 'END' };
        }
        return undefined;
      case 'CHECK_DIGIT':
        if (value !== state.digit) return undefined;
        if (state.next === 'IDLE') return { phase: 'IDLE' };
        return {
          phase: 'PREV_ON',
          digit: state.digit,
          needOn: state.next === 'END',
        };
      default:
        return undefined;
    }
  },
  accept: (state) => state.phase === 'IDLE',
}, shape, { multiSegment: true });

// Restrict VP domains: OFF/BODY/END across VP, with R8C1=END and blue=OFF.
const vpDomains = [
  python.makeReplicate(new Given(python.at('R1C1'), OFF, BODY, END)),
  new Given(python.at(startCell), END),
  ...blueCells.map((cell) => new Given(python.at(cell), OFF)),
];

// Orthogonal degree constraints over all 81 cells.
const degreeConstraints = graph.cells().map((cell) =>
  new NFA(degreeSpec, 'degree', python.at(cell), ...python.at(graph.neighbours(cell)))
);

// Diagonal no-self-touch over all 64 2x2 blocks, replicated across VP.
const blockTopLefts = python.at(
  graph.cells().filter((cell) => graph.block(cell, 2, 2) !== null)
);
const noDiagTouch = python.makeReplicate(
  new NFA(noDiagTouchSpec, 'noDiagTouch', ...python.at(graph.block('R1C1', 2, 2))),
  blockTopLefts,
);

// Positive blue-square minesweeper counts.
const blueConstraints = blueCells.map((cell) =>
  new NFA(blueCountSpec, 'blueCount', cell, ...python.at(graph.kingNeighbours(cell)))
);

// Negative blue-square constraint for every non-blue cell (R8C1 is fixed ON).
const nonBlueConstraints = graph.cells()
  .filter((cell) => !blueSet.has(cell) && cell !== startCell)
  .map((cell) => new NFA(
    nonBlueSpec,
    'nonBlue',
    python.at(cell),
    cell,
    ...python.at(graph.kingNeighbours(cell)),
  ));

// Ghost translation disjunction over every non-zero offset (dr, dc) that keeps
// the ghost's start (R8C1 + (dr, dc)) inside the 9x9 grid (80 offsets).
const ghostBranches = [];
for (let dr = -7; dr <= 1; dr++) {
  for (let dc = 0; dc <= 8; dc++) {
    if (dr === 0 && dc === 0) continue;
    const ghostStart = graph.step(startCell, dr, dc);
    if (!ghostStart) continue;

    const singletonOff = [];
    const segments = [];
    for (const cell of graph.cells()) {
      if (graph.step(cell, -dr, -dc) !== null) continue;
      const chain = [];
      for (let cur = cell; cur !== null; cur = graph.step(cur, dr, dc)) {
        chain.push(cur);
      }
      if (chain.length === 1) {
        singletonOff.push(new Given(python.at(chain[0]), OFF));
      } else {
        segments.push(chain.flatMap((c) => [python.at(c), c]));
      }
    }

    ghostBranches.push(new And([
      new Given(python.at(ghostStart), BODY, END),
      new Given(ghostStart, 1),
      ...singletonOff,
      new NFA(ghostChainSpec, 'ghostShift', ...segments),
    ]));
  }
}

return [
  shape,
  ...givens.map(([cell, digit]) => new Given(cell, digit)),
  python.toVar('python'),
  ...vpDomains,
  new ContainExact(`${END}_${END}`, ...python.cells()),
  new ConnectedValues('VP', [BODY, END]),
  ...degreeConstraints,
  noDiagTouch,
  ...blueConstraints,
  ...nonBlueConstraints,
  new Or(ghostBranches),
];
