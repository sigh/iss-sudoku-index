// Title: Spiral Bound
// Author: Derek LeClair
// Video: https://www.youtube.com/watch?v=I2ErrWwA1kM
// Source: https://sudokupad.app/gr1ueqmtky

// Rules encoded:
// - Normal sudoku.
// - Three orthogonal lines are drawn by the solver. Each joins the two cages with
//   the same letter (A: R5C1/R5C6, B: R5C4/R5C9, C: R1C5/R9C5; every cage is one
//   cell) and may not cross any other cage or line. Lines run cell centre to
//   cell centre and may touch without crossing.
// - Together the three lines turn at most 10 times.
// - Along each line every 3 adjacent digits hold one low (1-3), one middle (4-6)
//   and one high (7-9) digit.
// - Cages sharing a letter sum to 10.
// - White dot: consecutive digits. Black dot: one digit is double the other.
//   The rules do not say every dot is given, so unmarked pairs are unrestricted.
// Nothing is omitted.

const geometry = cellGraph('9x9').gridGeometry();

// Cage cells from the drawn single-cell lettered cages.
const cages = { A: ['R5C1', 'R5C6'], B: ['R5C4', 'R5C9'], C: ['R1C5', 'R9C5'] };

// Dot cells from the drawn overlays (white-filled = white dot, black-filled = black dot).
const whiteDots = [['R2C4', 'R3C4'], ['R2C2', 'R3C2']];
const blackDots = [['R7C4', 'R8C4'], ['R7C6', 'R8C6']];

const MAX_TURNS = 10;

// Lines live on a 17x17 layer: (odd, odd) nodes are cells, (odd, even) and
// (even, odd) nodes are the edges between neighbouring cells, (even, even)
// nodes are corners. A cell node holds the label of the line through it, an edge
// node the label of the line using that edge, 1 when unused.
const OFF = 1, LINE_A = 2, LINE_B = 3, LINE_C = 4;
const labelOf = { A: LINE_A, B: LINE_B, C: LINE_C };

const layer = cellGraph('17x17~4~Raw').makeOverlay('VL');
const lines = layer.toVar('lines');
const node = (row, col) => lines.cell(row, col);
const cellNode = (row, col) => node(2 * row - 1, 2 * col - 1);

// Neighbours of a cell, in the order up, right, down, left.
const STEPS = [[-1, 0], [0, 1], [1, 0], [0, -1]];
const around = (row, col) => STEPS
  .map(([dRow, dCol]) => ({
    dRow, dCol,
    row: row + dRow,
    col: col + dCol,
  }))
  .filter(n => n.row >= 1 && n.row <= 9 && n.col >= 1 && n.col <= 9)
  .map(n => ({
    ...n,
    cell: makeCellId(n.row, n.col),
    edge: node(2 * row - 1 + n.dRow, 2 * col - 1 + n.dCol),
    vertical: n.dRow !== 0,
  }));

// Degree: an unused cell has no used edge; a line cell uses `want` edges, all
// carrying its own label (1 at a cage end, 2 elsewhere).
const degreeSpecs = {};
const degreeSpec = (want) => degreeSpecs[want] ??= NFA.encodeSpec({
  startState: { label: null, used: 0 },
  transition: ({ label, used }, value) => {
    if (label === null) return { label: value, used };
    if (value === OFF) return { label, used };
    if (value !== label) return undefined;
    return used < want ? { label, used: used + 1 } : undefined;
  },
  accept: ({ label, used }) => used === (label === OFF ? 0 : want),
}, geometry);

// Digit rule: read [own digit, k edge nodes, k neighbour digits]. The classes
// (1 low, 2 middle, 3 high) of the own digit and of each neighbour joined by a
// used edge must be pairwise different, which is the 3-window rule centred here.
const classSpecs = {};
const classSpec = (k) => classSpecs[k] ??= NFA.encodeSpec({
  startState: { pos: 0, used: 0, seen: 0 },
  transition: ({ pos, used, seen }, value) => {
    if (pos === 0) return { pos: 1, used, seen: 1 << Math.ceil(value / 3) };
    if (pos <= k) {
      return { pos: pos + 1, used: used | ((value !== OFF ? 1 : 0) << (pos - 1)), seen };
    }
    if (!((used >> (pos - k - 1)) & 1)) return { pos: pos + 1, used, seen };
    const bit = 1 << Math.ceil(value / 3);
    return (seen & bit) ? undefined : { pos: pos + 1, used, seen: seen | bit };
  },
  accept: ({ pos }) => pos === 2 * k + 1,
  maxDepth: 2 * k + 1,
}, geometry);

// Turn flag per cell (1 straight or unused, 2 turn): read the edge nodes in the
// order up, right, down, left (those that exist), then the flag. A turn is a
// used vertical edge together with a used horizontal edge.
const TURN = 2;
const turnLayer = cellGraph('9x9').makeOverlay('VT');
const turns = turnLayer.toVar('turns');
const turnSpecs = {};
const turnSpec = (verticals) => turnSpecs[verticals.join()] ??= NFA.encodeSpec({
  startState: { pos: 0, vert: false, horiz: false },
  transition: ({ pos, vert, horiz }, value) => {
    if (pos < verticals.length) {
      const used = value !== OFF;
      return {
        pos: pos + 1,
        vert: vert || (used && verticals[pos]),
        horiz: horiz || (used && !verticals[pos]),
      };
    }
    return value === (vert && horiz ? TURN : 1) ? { pos: pos + 1, vert, horiz } : undefined;
  },
  accept: ({ pos }) => pos === verticals.length + 1,
  maxDepth: verticals.length + 1,
}, geometry);

const endpoints = new Map(Object.entries(cages).flatMap(
  ([letter, cells]) => cells.map(cell => [cell, labelOf[letter]])));

const perCell = [];
for (let row = 1; row <= 9; row++) {
  for (let col = 1; col <= 9; col++) {
    const cell = makeCellId(row, col);
    const near = around(row, col);
    const edges = near.map(n => n.edge);
    const end = endpoints.has(cell);
    perCell.push(
      new NFA(degreeSpec(end ? 1 : 2), 'line-degree', cellNode(row, col), ...edges),
      new NFA(classSpec(near.length), 'line-low-mid-high',
        cell, ...edges, ...near.map(n => n.cell)),
      new NFA(turnSpec(near.map(n => n.vertical)), 'line-turn',
        ...edges, turnLayer.at(cell)));
  }
}

const cageEnds = [...endpoints].map(([cell, label]) => {
  const { row, col } = parseCellId(cell);
  return new Given(cellNode(row, col), label);
});

// Corner nodes lie between four cells and are never part of a line.
const cornerNodes = [];
for (let row = 2; row < 17; row += 2) {
  for (let col = 2; col < 17; col += 2) cornerNodes.push(node(row, col));
}
const corners = layer.makeReplicate(new Given(node(1, 1), OFF), cornerNodes);

// At most MAX_TURNS cells hold the turn flag: at least 81 - MAX_TURNS hold 1.
const atMostTurns = new ContainAtLeast(
  Array(81 - MAX_TURNS).fill(1).join('_'), ...turnLayer.cells());

return [
  new Shape('9x9'),
  lines,
  layer.makeReplicate(new Given(node(1, 1), OFF, LINE_A, LINE_B, LINE_C)),
  turns,
  turnLayer.makeReplicate(new Given('VT1', 1, TURN)),
  ...cageEnds,
  corners,
  ...perCell,
  new ConnectedValues('VL', LINE_A),
  new ConnectedValues('VL', LINE_B),
  new ConnectedValues('VL', LINE_C),
  atMostTurns,
  ...Object.values(cages).map(cells => new Sum(10, ...cells)),
  ...whiteDots.map(cells => new WhiteDot(...cells)),
  ...blackDots.map(cells => new BlackDot(...cells)),
];
