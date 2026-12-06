// Title: Allegory
// Author: Dumediat and Piatato
// Video: https://www.youtube.com/watch?v=HAaPG4Qxu9w
// Source: https://sudokupad.app/x5qynmcg31

// Rules:
// - 12x12 grid with no Sudoku rules. Draw a single non-intersecting orthogonal
//   loop through the centers of some cells passing through every circle.
// - Black circles (Masyu): the loop turns on each black circle and travels
//   straight through both adjacent cells along the loop.
// - White circles (Masyu): the loop travels straight through each white circle
//   and turns in at least one of the two adjacent cells along the loop.
// - Cave rule: all orthogonally connected groups of non-loop cells must be
//   connected to the edge of the grid.
// - Board values match the source check convention: 1 = non-loop, 2 = loop
//   turn, 3 = straight loop cell.

const OFF = 1;
const ON = 2;
const TURN = 2;
const STRAIGHT = 3;

const shape = new Shape('12x12', '1-3', 'Raw');
const graph = cellGraph(shape);

// Expanded 23x23 loop layer: (2r-1, 2c-1) are cells, (2r-1, 2c) and (2r, 2c-1)
// are horizontal/vertical edges between cells, and (2r, 2c) are corners (OFF).
// ConnectedValues on ON proves the 2-regular edge graph is a single loop even
// when strands run side by side.
const loopLayer = cellGraph('23x23~2~Raw').makeOverlay('VL');
const loopVar = loopLayer.toVar('loop');
const loopNode = (row, col) => loopVar.cell(row, col);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return loopNode(2 * row - 1, 2 * col - 1);
};

// 14x14 border-padded non-loop layer: the 1-cell outer ring is pinned OFF, and
// interior (r+1, c+1) mirrors VL's cell node. ConnectedValues on OFF holds iff
// every non-loop component reaches the edge of the 12x12 grid.
const caveLayer = cellGraph('14x14~2~Raw').makeOverlay('VO');
const caveVar = caveLayer.toVar('cave');
const caveNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return caveVar.cell(row + 1, col + 1);
};

// Per-cell degree and board-value NFA over 3 segments:
// [boardCell, VL_cellNode], horizEdges (1..2), vertEdges (1..2).
// OFF -> node OFF, 0 horiz, 0 vert;
// TURN -> node ON, 1 horiz, 1 vert;
// STRAIGHT -> node ON, (2 horiz, 0 vert) or (0 horiz, 2 vert).
const cellDegreeSpec = NFA.encodeSpec({
  startState: { phase: 'cell', kind: null, h: 0, v: 0 },
  transition: ({ phase, kind, h, v }, val) => {
    if (val === SEGMENT_BREAK) {
      if (phase === 'node_done') return { phase: 'horiz', kind, h: 0, v: 0 };
      if (phase === 'horiz') {
        if (kind === TURN && h !== 1) return undefined;
        if (kind === STRAIGHT && h === 1) return undefined;
        return { phase: 'vert', kind, h, v: 0 };
      }
      return undefined;
    }
    if (phase === 'cell') {
      return { phase: 'node', kind: val, h: 0, v: 0 };
    }
    if (phase === 'node') {
      const expected = kind === OFF ? OFF : ON;
      return val === expected ? { phase: 'node_done', kind, h: 0, v: 0 } : undefined;
    }
    if (val !== OFF && val !== ON) return undefined;
    const used = val === ON ? 1 : 0;
    if (phase === 'horiz') {
      const nh = h + used;
      if (kind === OFF && nh > 0) return undefined;
      if (kind === TURN && nh > 1) return undefined;
      if (nh > 2) return undefined;
      return { phase: 'horiz', kind, h: nh, v: 0 };
    }
    if (phase === 'vert') {
      const nv = v + used;
      if (kind === OFF && nv > 0) return undefined;
      if (kind === TURN && nv > 1) return undefined;
      if (kind === STRAIGHT && h === 2 && nv > 0) return undefined;
      if (nv > 2) return undefined;
      return { phase: 'vert', kind, h, v: nv };
    }
    return undefined;
  },
  accept: ({ phase, kind, h, v }) => {
    if (phase !== 'vert') return false;
    if (kind === OFF) return h === 0 && v === 0;
    if (kind === TURN) return h === 1 && v === 1;
    return (h === 2 && v === 0) || (h === 0 && v === 2);
  },
}, shape, { multiSegment: true });

const cellDegrees = graph.cells().map(cell => {
  const { row, col } = parseCellId(cell);
  const r = 2 * row - 1;
  const c = 2 * col - 1;
  const horizEdges = [
    col > 1 ? loopNode(r, c - 1) : null,
    col < 12 ? loopNode(r, c + 1) : null,
  ].filter(Boolean);
  const vertEdges = [
    row > 1 ? loopNode(r - 1, c) : null,
    row < 12 ? loopNode(r + 1, c) : null,
  ].filter(Boolean);
  return new NFA(cellDegreeSpec, 'cell-degree', [cell, cellNode(cell)], horizEdges, vertEdges);
});

const loopCornerCells = Array.from({ length: 11 }, (_, i) => 2 * (i + 1)).flatMap(r =>
  Array.from({ length: 11 }, (_, j) => 2 * (j + 1)).map(c => loopNode(r, c)));

const caveBorderCells = Array.from({ length: 14 }, (_, i) => i + 1).flatMap(r =>
  Array.from({ length: 14 }, (_, j) => j + 1)
    .filter(c => r === 1 || r === 14 || c === 1 || c === 14)
    .map(c => caveVar.cell(r, c)));

const caveSync = graph.cells().map(cell =>
  new SameValues(2, cellNode(cell), caveNode(cell)));

// Black circles from the 9 solid black circular underlays.
const BLACK_CIRCLES = [
  [2, 2], [2, 4], [2, 8], [2, 10],
  [6, 2], [8, 3], [10, 9], [11, 6], [11, 8],
];

// If a black circle exits along edge1, the next edge in that direction must
// also be ON so the adjacent loop cell goes straight through.
const continueStraightKey = Pair.fnToKey((a, b) => a === OFF || b === ON, shape);
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

const blackCircleConstraints = BLACK_CIRCLES.flatMap(([row, col]) => [
  new Given(makeCellId(row, col), TURN),
  ...DIRS.flatMap(([dr, dc]) => {
    const r1 = row + dr;
    const c1 = col + dc;
    if (r1 < 1 || r1 > 12 || c1 < 1 || c1 > 12) return [];
    const edge1 = loopNode(2 * row - 1 + dr, 2 * col - 1 + dc);
    const r2 = row + 2 * dr;
    const c2 = col + 2 * dc;
    if (r2 < 1 || r2 > 12 || c2 < 1 || c2 > 12) return [new Given(edge1, OFF)];
    const edge2 = loopNode(2 * row - 1 + 3 * dr, 2 * col - 1 + 3 * dc);
    return [new Pair(continueStraightKey, 'black-straight', edge1, edge2)];
  }),
]);

// White circles from the 7 black-bordered white circular underlays (all interior).
const WHITE_CIRCLES = [
  [4, 7], [5, 6], [5, 11], [7, 11], [8, 9], [10, 3], [10, 11],
];

// Reads [eastEdge, left, right, up, down] at an interior STRAIGHT white circle:
// eastEdge ON => horizontal (left or right must TURN);
// eastEdge OFF => vertical (up or down must TURN).
const whiteTurnSpec = NFA.encodeSpec({
  startState: { step: 0, dir: null, turned: false },
  transition: ({ step, dir, turned }, val) => {
    if (step === 0) {
      if (val !== OFF && val !== ON) return undefined;
      return { step: 1, dir: val === ON ? 'H' : 'V', turned: false };
    }
    if (step <= 2) {
      return { step: step + 1, dir, turned: turned || (dir === 'H' && val === TURN) };
    }
    if (step <= 4) {
      return { step: step + 1, dir, turned: turned || (dir === 'V' && val === TURN) };
    }
    return undefined;
  },
  accept: ({ step, turned }) => step === 5 && turned,
}, shape);

const whiteCircleConstraints = WHITE_CIRCLES.flatMap(([row, col]) => [
  new Given(makeCellId(row, col), STRAIGHT),
  new NFA(
    whiteTurnSpec,
    'white-turn',
    loopNode(2 * row - 1, 2 * col),
    makeCellId(row, col - 1),
    makeCellId(row, col + 1),
    makeCellId(row - 1, col),
    makeCellId(row + 1, col),
  ),
]);

return [
  shape,
  loopVar,
  loopLayer.makeReplicate(new Given(loopNode(1, 1), OFF, ON)),
  caveVar,
  caveLayer.makeReplicate(new Given(caveVar.cell(1, 1), OFF, ON)),
  loopLayer.makeReplicate(new Given(loopNode(1, 1), OFF), loopCornerCells),
  ...cellDegrees,
  new ConnectedValues('VL', ON),
  caveLayer.makeReplicate(new Given(caveVar.cell(1, 1), OFF), caveBorderCells),
  ...caveSync,
  new ConnectedValues('VO', OFF),
  ...blackCircleConstraints,
  ...whiteCircleConstraints,
];
