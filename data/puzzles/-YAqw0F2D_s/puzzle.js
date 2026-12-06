// Title: Distant Neighbors
// Author: Knickolas
// Video: https://www.youtube.com/watch?v=-YAqw0F2D_s
// Source: https://sudokupad.app/yh755nnm1j

// Rules:
// - Normal 9x9 sudoku rules apply (digits 1-9; the shape adds 0 solely as the
//   off-loop sentinel for auxiliary overlays).
// - Cells separated by a white dot are consecutive (no negative constraint).
// - Draw a single one-cell-wide orthogonal loop through the centers of some
//   cells (self-touching without branching or crossing is allowed).
// - Adjacent digits along the loop are not consecutive.
// - Clues left of the grid give the number of loop cells in that row.
// - Clues above the grid give the sum of loop digits in that column.
// - O, E, and P represent an odd, even, and prime number respectively.

const OFF = 0;
const ON = 1;

const shape = new Shape('9x9', '0-9');
const graph = cellGraph(shape);

// 17x17 cell+edge overlay: (2r-1, 2c-1) is cell RrCc membership; (2r-1, 2c)
// and (2r, 2c-1) are orthogonal edges; (2r, 2c) are corners pinned OFF.
// Connectivity on ON nodes then holds iff the used cells/edges form one loop,
// even where two loop strands touch orthogonally.
const layer = cellGraph('17x17~2~Raw').makeOverlay('VL');
const loop = layer.toVar('loop');
const node = (r, c) => loop.cell(r, c);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return node(2 * row - 1, 2 * col - 1);
};

// White dots on cell borders (from drawn border overlays).
const whiteDots = [
  ['R1C7', 'R1C8'],
  ['R5C6', 'R5C7'],
  ['R6C3', 'R7C3'],
  ['R7C5', 'R8C5'],
].map(([a, b]) => new WhiteDot(a, b));

// Corner nodes (even, even) are never part of the loop.
const cornerCells = Array.from({ length: 8 }, (_, r) =>
  Array.from({ length: 8 }, (_, c) => node(2 * (r + 1), 2 * (c + 1)))
).flat();
const corners = new Replicate(
  [new Given(cornerCells[0], OFF)],
  Replicate.encodeTargetCells(cornerCells, cornerCells[0], layer),
  cornerCells[0],
);

// Per-cell degree NFA over [cellNode, ...incidentEdgeNodes]:
// state { on, used } checks that an ON cell uses exactly 2 edges and an OFF
// cell uses 0 edges.
const degreeSpec = NFA.encodeSpec({
  startState: { on: null, used: 0 },
  transition: ({ on, used }, value) => {
    if (value !== OFF && value !== ON) return undefined;
    if (on === null) return { on: value === ON, used: 0 };
    const next = used + (value === ON ? 1 : 0);
    return next <= (on ? 2 : 0) ? { on, used: next } : undefined;
  },
  accept: ({ on, used }) => on !== null && used === (on ? 2 : 0),
}, shape);

const degrees = graph.cells().map(cell => {
  const vertex = cellNode(cell);
  return new NFA(degreeSpec, 'loop-degree', vertex, ...layer.neighbours(vertex));
});

// Adjacent-along-loop non-consecutive NFA over [edgeNode, cellA, cellB]:
// when edgeNode is OFF, any two digits 1-9 pass (skip1 -> skip2 -> done);
// when edgeNode is ON, cellA is stored as prev and cellB must satisfy |B - A| != 1.
const nonConsecEdgeSpec = NFA.encodeSpec({
  startState: { phase: 'edge' },
  transition: ({ phase, prev }, value) => {
    if (phase === 'edge') {
      if (value === OFF) return { phase: 'skip1' };
      if (value === ON) return { phase: 'first' };
      return undefined;
    }
    if (phase === 'skip1') return value >= 1 ? { phase: 'skip2' } : undefined;
    if (phase === 'skip2') return value >= 1 ? { phase: 'done' } : undefined;
    if (phase === 'first') return value >= 1 ? { phase: 'second', prev: value } : undefined;
    if (phase === 'second') {
      return value >= 1 && Math.abs(value - prev) !== 1 ? { phase: 'done' } : undefined;
    }
    return undefined;
  },
  accept: ({ phase }) => phase === 'done',
}, shape);

const loopNonConsecutive = [
  // Horizontal edges between RrCc and RrC(c+1).
  ...Array.from({ length: 9 }, (_, r) =>
    Array.from({ length: 8 }, (_, c) =>
      new NFA(
        nonConsecEdgeSpec,
        'loop-non-consecutive',
        node(2 * r + 1, 2 * c + 2),
        makeCellId(r + 1, c + 1),
        makeCellId(r + 1, c + 2),
      )
    )
  ).flat(),
  // Vertical edges between RrCc and R(r+1)Cc.
  ...Array.from({ length: 8 }, (_, r) =>
    Array.from({ length: 9 }, (_, c) =>
      new NFA(
        nonConsecEdgeSpec,
        'loop-non-consecutive',
        node(2 * r + 2, 2 * c + 1),
        makeCellId(r + 1, c + 1),
        makeCellId(r + 2, c + 1),
      )
    )
  ).flat(),
];

// Parity and prime count NFAs over binary (0/1) row cell-membership nodes.
const paritySpec = (targetParity) => NFA.encodeSpec({
  startState: 0,
  transition: (parity, value) =>
    (value === OFF || value === ON) ? (parity + value) % 2 : undefined,
  accept: (parity) => parity === targetParity,
}, shape);
const oddCountSpec = paritySpec(1);
const evenCountSpec = paritySpec(0);

// Prime count in 0..9 is one of {2, 3, 5, 7}; clamp/reject above 7.
const primeCountSpec = NFA.encodeSpec({
  startState: 0,
  transition: (count, value) =>
    (value === OFF || value === ON) && count + value <= 7 ? count + value : undefined,
  accept: (count) => count === 2 || count === 3 || count === 5 || count === 7,
}, shape);

// Row loop-cell counts (from drawn left-margin labels, R1 to R9).
const rowClues = ['O', 'O', 9, 'O', 'E', 'E', 6, 'P', 4].map((clue, idx) => {
  const nodes = graph.row(idx + 1).map(cellNode);
  if (typeof clue === 'number') return new Sum(clue, ...nodes);
  if (clue === 'O') return new NFA(oddCountSpec, 'row-odd-count', ...nodes);
  if (clue === 'E') return new NFA(evenCountSpec, 'row-even-count', ...nodes);
  return new NFA(primeCountSpec, 'row-prime-count', ...nodes);
});

// Masked digit overlay VM: holds the grid digit (1-9) if on-loop, 0 if off-loop.
const masked = graph.makeOverlay('VM');
// Together with board digits in 1-9: flag === OFF iff masked === 0, and
// nonzero masked must equal the board digit.
const flagMaskedKey = Pair.fnToKey((flag, val) => (flag === OFF) === (val === 0), shape);
const digitMaskedKey = Pair.fnToKey((digit, val) => val === 0 || val === digit, shape);
const maskLinks = graph.cells().flatMap(cell => [
  new Pair(flagMaskedKey, 'loop-mask-flag', cellNode(cell), masked.at(cell)),
  new Pair(digitMaskedKey, 'loop-mask-digit', cell, masked.at(cell)),
]);

// Even-sum NFA over 0-9 masked values in a column: state is running sum mod 2.
const evenSumSpec = NFA.encodeSpec({
  startState: 0,
  transition: (parity, value) => (parity + value) % 2,
  accept: (parity) => parity === 0,
}, shape);

// Column loop-digit sums (from drawn top-margin labels, C1 to C9).
const colClues = [12, 27, 6, 19, 38, 10, 13, 'E', 42].map((clue, idx) => {
  const cells = masked.at(graph.column(idx + 1));
  if (typeof clue === 'number') return new Sum(clue, ...cells);
  return new NFA(evenSumSpec, 'col-even-sum', ...cells);
});

return [
  shape,
  graph.makeReplicate(new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9)),
  loop,
  layer.makeReplicate(new Given(node(1, 1), OFF, ON)),
  masked.toVar('masked'),
  ...whiteDots,
  corners,
  ...degrees,
  new ConnectedValues('VL', ON),
  ...loopNonConsecutive,
  ...rowClues,
  ...maskLinks,
  ...colClues,
];
