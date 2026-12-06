// Title: Eureka!
// Author: Michael Lefkowitz
// Video: https://www.youtube.com/watch?v=n4PYNDrvOns
// Source: https://sudokupad.app/jx80un5ofh

// Rules:
// - Normal 9x9 sudoku rules apply.
// - Shade some additional cells grey ("walls") and leave some unshaded ("cave").
//   The cave is one orthogonally-connected group, and walls form
//   orthogonally-connected groups that touch an edge of the grid.
// - Draw a 1-cell wide loop that moves orthogonally, entering every cave cell
//   (and no wall cells).
// - Each digit on the loop in row N differs from its neighbours on the loop by
//   at least N.
// - Gold is found in wall cells with digits larger than their row number.
//   All possible gold has been given.
// - Digits separated by a white dot have consecutive values.

const WALL = 1;
const CAVE = 2;
const OFF = WALL;
const ON = CAVE;

const shape = new Shape('9x9');
const graph = cellGraph(shape);
const geometry = graph.gridGeometry();

// Pre-shaded grey wall cells (7 1x1 #bababaff underlays).
const GIVEN_WALLS = ['R1C1', 'R1C2', 'R1C7', 'R5C1', 'R5C5', 'R5C9', 'R6C5'];
const GIVEN_WALL_SET = new Set(GIVEN_WALLS);

// Gold cells (5 cells carrying yellow vein strokes and nugget marks, all within GIVEN_WALLS).
const GOLD_CELLS = ['R1C2', 'R1C7', 'R5C1', 'R5C9', 'R6C5'];
const GOLD_SET = new Set(GOLD_CELLS);

// White dots (2 white rounded edge overlays on Row 9).
const WHITE_DOTS = [
  ['R9C1', 'R9C2'],
  ['R9C2', 'R9C3'],
];

// 11x11 wall/cave layer: the 9x9 grid sits in rows 2..10, cols 2..10,
// surrounded by a 1-cell WALL ring so ConnectedValues(WALL) enforces that
// every wall group touches an edge of the 9x9 grid.
const shadeLayer = cellGraph('11x11~2~Raw').makeOverlay('VW');
const shade = shadeLayer.toVar('shade');
const shadeNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return shade.cell(row + 1, col + 1);
};

const shadePinnedWallSet = new Set([
  ...shadeLayer.row(1),
  ...shadeLayer.row(11),
  ...shadeLayer.column(1),
  ...shadeLayer.column(11),
  ...GIVEN_WALLS.map(shadeNode),
]);
const shadePinnedWallCells = shadeLayer.cells().filter((id) => shadePinnedWallSet.has(id));

// 17x17 expanded loop layer: odd-odd nodes are 9x9 cells, odd-even and
// even-odd nodes are orthogonal edges between adjacent cells, and even-even
// nodes are corners (always OFF). ConnectedValues(ON) proves a single loop
// even where non-consecutive loop cells touch orthogonally (forced in R1-R2C8-9).
const loopLayer = cellGraph('17x17~2~Raw').makeOverlay('VL');
const loop = loopLayer.toVar('loop');
const loopNode = (row, col) => loop.cell(row, col);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return loopNode(2 * row - 1, 2 * col - 1);
};

// Edges of the 9x9 grid paired with their loop edge node and minDiff = max(rowA, rowB).
const gridEdges = graph.cells().flatMap((cellA) => {
  const { row, col } = parseCellId(cellA);
  return [
    ...(col < 9 ? [[cellA, makeCellId(row, col + 1), loopNode(2 * row - 1, 2 * col), row]] : []),
    ...(row < 9 ? [[cellA, makeCellId(row + 1, col), loopNode(2 * row, 2 * col - 1), row + 1]] : []),
  ];
});

// Even-even corner nodes are never on the loop; edges touching Row 9 require
// |dA - dB| >= 9 which is impossible on 1..9, so those edge nodes are OFF too.
const loopPinnedOffSet = new Set([
  ...Array.from({ length: 8 }, (_, r) => r + 1).flatMap(
    (r) => Array.from({ length: 8 }, (_, c) => c + 1).map((c) => loopNode(2 * r, 2 * c))
  ),
  ...gridEdges.filter(([, , , minDiff]) => minDiff === 9).map(([, , edgeNode]) => edgeNode),
]);
const loopPinnedOffCells = loopLayer.cells().filter((id) => loopPinnedOffSet.has(id));

// Tie each cell's shading to its loop membership (WALL=OFF=1, CAVE=ON=2).
const shadeLoopLink = graph.cells().map(
  (cell) => new SameValues(2, shadeNode(cell), cellNode(cell))
);

// Per-cell loop degree NFA over [cellNode, ...incidentEdgeNodes]:
// ON cell uses exactly 2 incident edges; OFF cell uses 0.
const degreeSpec = NFA.encodeSpec({
  startState: { phase: 'cell', on: false, used: 0 },
  transition: ({ phase, on, used }, value) => {
    if (phase === 'cell') {
      if (value !== OFF && value !== ON) return undefined;
      return { phase: 'edges', on: value === ON, used: 0 };
    }
    if (value !== OFF && value !== ON) return undefined;
    const nextUsed = used + (value === ON ? 1 : 0);
    return nextUsed <= (on ? 2 : 0) ? { phase: 'edges', on, used: nextUsed } : undefined;
  },
  accept: ({ phase, on, used }) => phase === 'edges' && used === (on ? 2 : 0),
}, geometry);

const loopDegrees = graph.cells().map((cell) => {
  const vertex = cellNode(cell);
  return new NFA(degreeSpec, 'loop-degree', vertex, ...loopLayer.neighbours(vertex));
});

// Loop neighbour difference NFA over [edgeNode, cellA, cellB]:
// OFF skips the digit check; ON requires |digit(A) - digit(B)| >= minDiff.
const makeLoopDiffSpec = (minDiff) => NFA.encodeSpec({
  startState: { phase: 'edge' },
  transition: (state, value) => {
    if (state.phase === 'edge') {
      if (value === OFF) return { phase: 'skip1' };
      if (value === ON) return { phase: 'needA' };
      return undefined;
    }
    if (state.phase === 'skip1') return { phase: 'skip2' };
    if (state.phase === 'skip2') return { phase: 'done' };
    if (state.phase === 'needA') {
      if (value - minDiff < 1 && value + minDiff > 9) return undefined;
      return { phase: 'needB', a: value };
    }
    if (state.phase === 'needB') {
      return Math.abs(state.a - value) >= minDiff ? { phase: 'done' } : undefined;
    }
    return undefined;
  },
  accept: (state) => state.phase === 'done',
}, geometry);

const loopDiffSpecs = new Map(
  Array.from({ length: 7 }, (_, i) => i + 2).map((d) => [d, makeLoopDiffSpec(d)])
);

// Row 1 horizontal edges (minDiff === 1) are already satisfied by Sudoku row
// uniqueness; Row 9 edges (minDiff === 9) are pinned OFF in loopPinnedOffCells.
const loopDiffConstraints = gridEdges
  .filter(([, , , minDiff]) => minDiff >= 2 && minDiff <= 8)
  .map(([cellA, cellB, edgeNode, minDiff]) =>
    new NFA(loopDiffSpecs.get(minDiff), `loop-diff-${minDiff}`, edgeNode, cellA, cellB)
  );

// Gold rules:
// - Gold cells (all in GIVEN_WALLS) have digit > row.
// - Non-gold cells cannot be walls with digit > row (so wall => digit <= row).
const digitsRange = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);

const goldPositive = GOLD_CELLS.map((cell) => {
  const { row } = parseCellId(cell);
  return new Given(cell, ...digitsRange(row + 1, 9));
});

const noGoldWallGivens = GIVEN_WALLS
  .filter((cell) => !GOLD_SET.has(cell))
  .map((cell) => {
    const { row } = parseCellId(cell);
    return new Given(cell, ...digitsRange(1, row));
  });

const noGoldKeys = new Map(
  Array.from({ length: 8 }, (_, i) => i + 1).map((row) => [
    row,
    Pair.fnToKey((digit, s) => s === CAVE || (s === WALL && digit <= row), geometry),
  ])
);

const noGoldUnshaded = graph.cells().flatMap((cell) => {
  const { row } = parseCellId(cell);
  if (GIVEN_WALL_SET.has(cell) || row === 9) return [];
  return [new Pair(noGoldKeys.get(row), `no-gold-r${row}`, cell, shadeNode(cell))];
});

const whiteDots = WHITE_DOTS.map(([a, b]) => new WhiteDot(a, b));

return [
  shape,
  shade,
  shadeLayer.makeReplicate(new Given(shade.cell(1, 1), WALL, CAVE)),
  shadeLayer.makeReplicate(new Given(shade.cell(1, 1), WALL), shadePinnedWallCells),
  new ConnectedValues('VW', WALL),
  new ConnectedValues('VW', CAVE),
  loop,
  loopLayer.makeReplicate(new Given(loopNode(1, 1), OFF, ON)),
  loopLayer.makeReplicate(new Given(loopNode(1, 1), OFF), loopPinnedOffCells),
  ...shadeLoopLink,
  ...loopDegrees,
  new ConnectedValues('VL', ON),
  ...loopDiffConstraints,
  ...goldPositive,
  ...noGoldWallGivens,
  ...noGoldUnshaded,
  ...whiteDots,
];
