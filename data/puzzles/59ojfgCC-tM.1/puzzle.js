// Title: Yajilin
// Author: Grant Fikes
// Video: https://www.youtube.com/watch?v=59ojfgCC-tM
// Source: https://tinyurl.com/ywx4a3s3

// Rules (from the video's on-screen rules panel; nothing omitted):
// Blacken some white cells and draw a single closed loop (without
// intersections or crossings) through all remaining white cells. Blackened
// cells cannot share an edge with each other. Outlined gray clue cells cannot
// be part of the loop (nor blackened); each numbered arrow indicates the total
// number of blackened cells in that direction in the grid.
//
// Representation: a 10x10 Raw grid over {OFF=1, ON=2}, where OFF marks either
// an outlined gray clue cell or a blackened white cell, and ON marks a loop
// cell. A 19x19 expanded Var layer (VL) carries the loop topology: odd-row,
// odd-column nodes mirror the 10x10 cells; odd/even and even/odd nodes are the
// orthogonal edges between adjacent cells; even/even nodes are grid corners
// pinned OFF. Every cell node uses 2 incident edges if ON and 0 if OFF, and
// ConnectedValues on ON forces a single non-empty simple closed loop while
// allowing parallel adjacent segments.

const OFF = 1;
const ON = 2;
const ROWS = 10;
const COLS = 10;

const STEP = { U: [-1, 0], D: [1, 0], L: [0, -1], R: [0, 1] };

const gridShape = new Shape('10x10', 2, 'Raw');
const graph = cellGraph(gridShape);
const geometry = graph.gridGeometry();
const gridCells = graph.cells();

// Expanded (2*ROWS-1)x(2*COLS-1) loop layer: cells at (odd, odd), edges at
// (odd, even) and (even, odd), grid corners at (even, even).
const layer = cellGraph('19x19~2~Raw').makeOverlay('VL');
const loop = layer.toVar('loop');
const node = (row, col) => loop.cell(row, col);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return node(2 * row - 1, 2 * col - 1);
};

// Eight outlined gray arrow-clue cells, transcribed from the source grid.
const arrowClues = [
  { cell: makeCellId(1, 1), dir: 'D', target: 2 },
  { cell: makeCellId(1, 7), dir: 'D', target: 5 },
  { cell: makeCellId(3, 7), dir: 'L', target: 0 },
  { cell: makeCellId(5, 7), dir: 'L', target: 2 },
  { cell: makeCellId(6, 4), dir: 'U', target: 2 },
  { cell: makeCellId(8, 4), dir: 'L', target: 2 },
  { cell: makeCellId(10, 4), dir: 'U', target: 2 },
  { cell: makeCellId(10, 10), dir: 'U', target: 2 },
];

const clueCells = arrowClues.map(({ cell }) => cell);
const clueSet = new Set(clueCells);

// Gray clue cells cannot be part of the loop (and are excluded from rays and
// blackened-cell adjacency).
const cluePins = clueCells.map(cell => new Given(cell, OFF));

// Tie each board cell to its corresponding cell node on the expanded layer.
const boardToLayer = gridCells.map(cell =>
  new SameValues(2, cell, cellNode(cell)));

// Grid corners (even, even) on VL are never part of the loop.
const cornerNodes = Array.from({ length: ROWS - 1 }, (_, r) =>
  Array.from({ length: COLS - 1 }, (_, c) => node(2 * r + 2, 2 * c + 2))).flat();
const cornerPins = layer.makeReplicate(
  new Given(node(1, 1), OFF), cornerNodes);

// Degree NFA on [cellNode, ...incidentEdgeNodes]: state tracks whether the
// cell is ON (`on`, initially null before reading cellNode) and how many
// incident edges are ON (`used`). Accepts iff ON cells have used === 2 and
// OFF cells have used === 0 (forbidding any ON edge next to an OFF cell).
const degreeSpec = NFA.encodeSpec({
  startState: { on: null, used: 0 },
  transition: ({ on, used }, value) => {
    if (on === null) return { on: value === ON, used };
    const nextUsed = used + (value === ON ? 1 : 0);
    return nextUsed <= (on ? 2 : 0) ? { on, used: nextUsed } : undefined;
  },
  accept: ({ on, used }) => on !== null && used === (on ? 2 : 0),
}, geometry);

// Group cell nodes by their available incident directions (interior, 4 borders,
// 4 corners) so each multi-cell group collapses into one Replicate.
const degreeGroups = new Map();
for (const cell of gridCells) {
  const { row, col } = parseCellId(cell);
  const key = (row > 1 ? 'U' : '') + (row < ROWS ? 'D' : '')
    + (col > 1 ? 'L' : '') + (col < COLS ? 'R' : '');
  if (!degreeGroups.has(key)) degreeGroups.set(key, []);
  degreeGroups.get(key).push(cellNode(cell));
}
const degrees = [...degreeGroups.values()].map(vertices => {
  const origin = vertices[0];
  const tpl = new NFA(
    degreeSpec, 'loop-degree', origin, ...layer.neighbours(origin));
  return vertices.length === 1
    ? tpl
    : new Replicate(
      [tpl], Replicate.encodeTargetCells(vertices, origin, layer), origin);
});

// No two blackened (non-clue OFF) cells share an orthogonal edge.
const notBothOffKey = Pair.fnToKey(
  (a, b) => !(a === OFF && b === OFF), geometry);
const whiteAnchors = (dr, dc) => gridCells.filter(cell => {
  const other = graph.step(cell, dr, dc);
  return other && !clueSet.has(cell) && !clueSet.has(other);
});
const blackAdjacency = [
  graph.makeReplicate(
    new Pair(notBothOffKey, 'no-adj-black-h', makeCellId(1, 1), makeCellId(1, 2)),
    whiteAnchors(0, 1)),
  graph.makeReplicate(
    new Pair(notBothOffKey, 'no-adj-black-v', makeCellId(1, 1), makeCellId(2, 1)),
    whiteAnchors(1, 0)),
];

// Each arrow counts blackened (OFF=1) white cells in its direction. Over L
// white ray cells with values in {1, 2}, having `target` 1s and `L - target`
// 2s is equivalent to sum = 2 * L - target.
const arrows = arrowClues.map(({ cell, dir, target }) => {
  const ray = graph.ray(cell, ...STEP[dir]).slice(1).filter(c => !clueSet.has(c));
  return new Sum(2 * ray.length - target, ...ray);
});

return [
  gridShape,
  loop,
  ...cluePins,
  ...boardToLayer,
  cornerPins,
  ...degrees,
  new ConnectedValues('VL', ON),
  ...blackAdjacency,
  ...arrows,
];
