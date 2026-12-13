// Title: Accounting Circles Tessellation
// Author: ChinStrap
// Video: https://www.youtube.com/watch?v=Bd26XKNPQwM
// Source: https://sudokupad.app/zeu960ln92?setting-nogrid=true

// Rules:
// - 41-tile diamond tessellation inside a 9x9 canvas (|r - 5| + |c - 5| <= 4):
//   25 octagons (r + c even) and 16 squares (r + c odd). Fill each tile with
//   a digit from 1-9; the 40 cells outside the border are inactive (pinned 0).
// - Cells sharing an edge cannot have the same digit (orthogonal edges are
//   implied by row/column uniqueness; the 40 diagonal edges join octagons).
// - Each horizontal row and vertical column of the diamond contains a
//   non-repeating consecutive set of digits in any order.
// - The 7 blue circles and 2 red squares combined form a complete set of 1-9.
// - A digit in a blue circle equals its total count across all 41 tiles;
//   a digit in a red square does not equal its total count across all 41 tiles.

const shape = new Shape('9x9', '0-9', 'Raw');
const graph = cellGraph(shape);

const inDiamond = (r, c) => Math.abs(r - 5) + Math.abs(c - 5) <= 4;
const isOctagon = (r, c) => inDiamond(r, c) && (r + c) % 2 === 0;

const activeCells = [];
const outsideCells = [];
for (let r = 1; r <= 9; r++) {
  for (let c = 1; c <= 9; c++) {
    const id = makeCellId(r, c);
    if (inDiamond(r, c)) activeCells.push(id);
    else outsideCells.push(id);
  }
}

const outside = new Replicate(
  [new Given(outsideCells[0], 0)],
  Replicate.encodeTargetCells(outsideCells, outsideCells[0], graph),
  outsideCells[0],
);

const activeDomain = new Replicate(
  [new Given(activeCells[0], 1, 2, 3, 4, 5, 6, 7, 8, 9)],
  Replicate.encodeTargetCells(activeCells, activeCells[0], graph),
  activeCells[0],
);

// Non-singleton rows and columns of the 41-tile diamond (lengths 3, 5, 7, 9, 7, 5, 3).
const lines = [2, 3, 4, 5, 6, 7, 8].flatMap((i) => {
  const span = 4 - Math.abs(i - 5);
  const rowCells = [];
  const colCells = [];
  for (let j = 5 - span; j <= 5 + span; j++) {
    rowCells.push(makeCellId(i, j));
    colCells.push(makeCellId(j, i));
  }
  return [new Renban(...rowCells), new Renban(...colCells)];
});

// Diagonal shared edges between octagons: offsets (+1, +1) and (+1, -1).
const diagDownRight = [];
const diagDownLeft = [];
for (let r = 1; r <= 8; r++) {
  for (let c = 1; c <= 9; c++) {
    if (!isOctagon(r, c)) continue;
    if (c < 9 && isOctagon(r + 1, c + 1)) diagDownRight.push(makeCellId(r, c));
    if (c > 1 && isOctagon(r + 1, c - 1)) diagDownLeft.push(makeCellId(r, c));
  }
}

const diagEdges = [
  new Replicate(
    [new AllDifferent('R1C5', 'R2C6')],
    Replicate.encodeTargetCells(diagDownRight, 'R1C5', graph),
    'R1C5',
  ),
  new Replicate(
    [new AllDifferent('R1C5', 'R2C4')],
    Replicate.encodeTargetCells(diagDownLeft, 'R1C5', graph),
    'R1C5',
  ),
];

// Drawn circular (#c7d9ff) and square (#f9b0bb) underlays.
const BLUE_CIRCLES = ['R1C5', 'R4C2', 'R4C7', 'R5C4', 'R5C5', 'R6C7', 'R8C4'];
const RED_SQUARES = ['R2C5', 'R6C5'];

const accountingSet = new AllDifferent(...BLUE_CIRCLES, ...RED_SQUARES);

// Because BLUE_CIRCLES + RED_SQUARES is a complete set of 1-9, each digit d
// lies in a red square iff it appears in RED_SQUARES, and in a blue circle
// otherwise. Each NFA scans [RED_SQUARES, remaining 39 active tiles] (all 41
// tiles once), tracking { phase: 'red'|'rest', inRed: bool, count } with count
// rejected past d when !inRed and clamped at d + 1 when inRed.
const redSet = new Set(RED_SQUARES);
const restActive = activeCells.filter((c) => !redSet.has(c));

const accountingCounts = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => {
  const spec = NFA.encodeSpec({
    startState: { phase: 'red', inRed: false, count: 0 },
    transition: (state, value) => {
      if (value === SEGMENT_BREAK) {
        if (state.phase !== 'red') return undefined;
        return { phase: 'rest', inRed: state.inRed, count: state.count };
      }
      if (state.phase === 'red') {
        if (value === d) {
          if (state.inRed) return undefined;
          return { phase: 'red', inRed: true, count: 1 };
        }
        return state;
      }
      if (value !== d) return state;
      if (!state.inRed) {
        if (state.count + 1 > d) return undefined;
        return { phase: 'rest', inRed: false, count: state.count + 1 };
      }
      return { phase: 'rest', inRed: true, count: Math.min(state.count + 1, d + 1) };
    },
    accept: (state) => state.phase === 'rest'
      && (state.inRed ? state.count !== d : state.count === d),
  }, shape, { multiSegment: true });
  return new NFA(spec, `accounting-${d}`, RED_SQUARES, restActive);
});

return [
  shape,
  outside,
  activeDomain,
  ...lines,
  ...diagEdges,
  accountingSet,
  ...accountingCounts,
];
