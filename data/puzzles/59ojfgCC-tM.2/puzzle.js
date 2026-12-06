// Title: Yajilin
// Author: Murat Can Tonta
// Video: https://www.youtube.com/watch?v=59ojfgCC-tM
// Source: https://tinyurl.com/3xb88y43

// Rules (Yajilin on a 10x10 grid):
// - Blacken some white cells and draw a single closed loop (without
//   intersections or crossings) through all remaining white cells.
// - Blackened cells cannot share an edge with each other.
// - Outlined gray cells cannot be blackened and cannot be part of the loop.
// - Numbered arrows in gray cells indicate the total number of blackened cells
//   strictly in that direction in the grid.
//
// Encoding:
// - The 10x10 Raw board holds 1 for blackened white cells and 0 otherwise
//   (loop cells and outlined gray clue cells).
// - The loop lives on a 19x19 expanded binary layer VL (0 = off, 1 = on):
//   odd-odd nodes are board cells, odd-even and even-odd nodes are grid edges,
//   and even-even nodes are fixed-off corners. Used nodes are adjacent only
//   where the loop steps between cells, so ConnectedValues on VL=1 enforces a
//   single non-empty closed loop even when strands run side by side.

const OFF = 0;
const ON = 1;

const shape = new Shape('10x10', '0-1', 'Raw');
const graph = cellGraph(shape);

const layer = cellGraph('19x19~0-1~Raw').makeOverlay('VL');
const loop = layer.toVar('loop');
const node = (row, col) => loop.cell(row, col);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return node(2 * row - 1, 2 * col - 1);
};

// Outlined gray arrow clues [row, col, count, dir] from the 10x10 Yajilin grid.
const ARROWS = [
  [1, 1, 2, 'D'],
  [3, 4, 1, 'R'],
  [3, 5, 3, 'D'],
  [4, 8, 2, 'D'],
  [5, 8, 2, 'L'],
  [6, 3, 1, 'R'],
  [7, 3, 2, 'R'],
  [8, 6, 2, 'L'],
  [8, 7, 2, 'L'],
  [10, 10, 2, 'L'],
];

const DIRS = {
  U: [-1, 0],
  D: [1, 0],
  L: [0, -1],
  R: [0, 1],
};

const clueCells = ARROWS.map(([r, c]) => makeCellId(r, c));
const clueSet = new Set(clueCells);

// Gray clue cells are neither blackened (board=0) nor on the loop (VL=0).
const cluePins = clueCells.flatMap((cell) => [
  new Given(cell, OFF),
  new Given(cellNode(cell), OFF),
]);

// Every white cell is blackened (board=1) iff it is off the loop (VL=0).
// On a binary 0/1 domain, board !== VL is a two-cell AllDifferent.
const blackXorLoop = graph.cells()
  .filter((cell) => !clueSet.has(cell))
  .map((cell) => new AllDifferent(cell, cellNode(cell)));

// No two blackened cells share an orthogonal edge (gray cells are 0).
const noAdjBlackKey = Pair.fnToKey((a, b) => !(a === ON && b === ON), shape);
const noAdjBlack = [
  graph.makeReplicate(
    new Pair(noAdjBlackKey, 'no-adj-black', ...graph.row(1)),
    graph.column(1),
  ),
  graph.makeReplicate(
    new Pair(noAdjBlackKey, 'no-adj-black', ...graph.column(1)),
    graph.row(1),
  ),
];

// Each cell node on VL has degree 2 if on the loop and degree 0 if off.
// State: { on: boolean|null (cell node state), used: count of ON incident edges }.
const degreeSpec = NFA.encodeSpec({
  startState: { on: null, used: 0 },
  transition: ({ on, used }, value) => {
    if (on === null) return { on: value === ON, used };
    const nextUsed = used + (value === ON ? 1 : 0);
    return nextUsed <= (on ? 2 : 0) ? { on, used: nextUsed } : undefined;
  },
  accept: ({ on, used }) => used === (on ? 2 : 0),
}, shape);

const degreeAt = (r, c) => {
  const vertex = node(r, c);
  return new NFA(degreeSpec, 'loop-degree', vertex, ...layer.neighbours(vertex));
};

// Replicate offsets are relative to layer origin node(1, 1), so stamping a
// template anchored at (r0, c0) onto odd steps uses shift targets 2*k + 1.
const oddShifts = Array.from({ length: 8 }, (_, i) => 2 * i + 1);
const interiorTargets = oddShifts.flatMap((dr) =>
  oddShifts.map((dc) => node(dr, dc)),
);
const degrees = [
  layer.makeReplicate(degreeAt(3, 3), interiorTargets),
  layer.makeReplicate(degreeAt(1, 3), oddShifts.map((dc) => node(1, dc))),
  layer.makeReplicate(degreeAt(19, 3), oddShifts.map((dc) => node(1, dc))),
  layer.makeReplicate(degreeAt(3, 1), oddShifts.map((dr) => node(dr, 1))),
  layer.makeReplicate(degreeAt(3, 19), oddShifts.map((dr) => node(dr, 1))),
  degreeAt(1, 1),
  degreeAt(1, 19),
  degreeAt(19, 1),
  degreeAt(19, 19),
];

// Even-even corner nodes on the 19x19 expanded layer are never on the loop.
// Template at origin node(1, 1) shifts directly onto every (2r, 2c) target.
const cornerNodes = Array.from({ length: 9 }, (_, r) =>
  Array.from({ length: 9 }, (_, c) => node(2 * (r + 1), 2 * (c + 1))),
).flat();
const corners = layer.makeReplicate(new Given(node(1, 1), OFF), cornerNodes);

// Arrow clues: board holds 1 for blackened white cells and 0 for loop/gray cells,
// so the Sum over the ray strictly in the arrow's direction equals the clue count.
const arrowSums = ARROWS.map(([r, c, count, dir]) => {
  const [dR, dC] = DIRS[dir];
  const ray = graph.ray(makeCellId(r, c), dR, dC).slice(1);
  return new Sum(count, ...ray);
});

return [
  shape,
  loop,
  ...cluePins,
  ...blackXorLoop,
  ...noAdjBlack,
  ...degrees,
  corners,
  new ConnectedValues('VL', ON),
  ...arrowSums,
];
