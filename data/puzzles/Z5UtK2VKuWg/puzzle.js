// Title: Zodiac Project: Kyklos
// Author: Shintaro Fushida-Hardy
// Video: https://www.youtube.com/watch?v=Z5UtK2VKuWg
// Source: https://sudokupad.app/yvxj355qfi

// 11x11 Raw grid (0-9). Three cell types: 9 brown clue cells (holding 0-8 with
// no repeats), shaded cells (0, may touch, two given), and loop cells (9).
// Draw a single non-branching, non-crossing orthogonal loop through all loop
// cells. Each clue digit equals both the number of shaded cells among its eight
// king-neighbours and the total number of shaded cells along all its indicated
// arrow directions (unobstructed; clue cells are never shaded).

const SHADED = 0;
const LOOP = 9;
const OFF = 0;
const ON = 1;

const shape = new Shape('11x11', '0-9', 'Raw');
const graph = cellGraph(shape);

// Nine brown clue cells and their drawn arrow directions [dr, dc].
const clueEntries = [
  [makeCellId(2, 9), [[1, -1]]],
  [makeCellId(3, 4), [[-1, -1], [-1, 1]]],
  [makeCellId(4, 10), [[-1, -1], [-1, 1]]],
  [makeCellId(5, 2), [[-1, 1], [1, 1]]],
  [makeCellId(5, 8), [[-1, -1], [1, -1]]],
  [makeCellId(7, 7), [[0, -1], [0, 1], [1, 0], [1, 1]]],
  [makeCellId(8, 6), [[0, 1], [1, 1]]],
  [makeCellId(9, 3), [[-1, 1]]],
  [makeCellId(10, 5), [[0, 1], [1, 0]]],
];
const clueCells = clueEntries.map(([cell]) => cell);
const clueSet = new Set(clueCells);

// Two given dark-grey shaded cells.
const givenShaded = [makeCellId(5, 4), makeCellId(9, 11)];

const clueDomains = clueCells.map(cell => new Given(cell, 0, 1, 2, 3, 4, 5, 6, 7, 8));
const shadedGivens = givenShaded.map(cell => new Given(cell, SHADED));
const nonClueCells = graph.cells().filter(cell => !clueSet.has(cell));
const nonClueDomains = graph.makeReplicate(
  new Given(makeCellId(1, 1), SHADED, LOOP), nonClueCells);

// Each non-clue cell holds 0 (shaded) or 9 (loop), so among k non-clue cells
// with s shaded cells, sum(cells) = 9*(k - s), i.e. 9*clue + sum(cells) = 9*k.
const countShaded = (clue, cells) =>
  new Sum(LOOP * cells.length, [clue, LOOP], ...cells);

const neighbourCounts = clueEntries.map(([clue]) =>
  countShaded(clue, graph.kingNeighbours(clue).filter(c => !clueSet.has(c)))
);
const rayCounts = clueEntries.map(([clue, dirs]) =>
  countShaded(
    clue,
    dirs.flatMap(([dr, dc]) => graph.ray(clue, dr, dc).slice(1))
      .filter(c => !clueSet.has(c))
  )
);

// Expanded 21x21 ON/OFF layer VL for the single orthogonal loop: odd-odd nodes
// are grid cells, odd-even and even-odd nodes are edges between adjacent cells,
// and even-even nodes are fixed-OFF corners.
const layer = cellGraph('21x21~2~Raw').makeOverlay('VL');
const loop = layer.toVar('loop');
const node = (row, col) => loop.cell(row, col);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return node(2 * row - 1, 2 * col - 1);
};

// Board cell is on the loop (9) iff its VL cell node is ON (1).
const onLoopKey = Pair.fnToKey(
  (digit, flag) => (digit === LOOP) === (flag === ON), shape);
const onLoop = graph.cells().map(cell =>
  new Pair(onLoopKey, 'on-loop', cell, cellNode(cell)));

// Degree NFA over [cellNode, ...incidentEdgeNodes]: state tracks whether the
// cell node is ON and how many incident edges are ON; accepts 2 if ON, 0 if OFF.
const degreeSpec = NFA.encodeSpec({
  startState: { on: null, used: 0 },
  transition: ({ on, used }, value) => {
    if (on === null) return { on: value === ON, used };
    const next = used + (value === ON ? 1 : 0);
    return next <= (on ? 2 : 0) ? { on, used: next } : undefined;
  },
  accept: ({ on, used }) => used === (on ? 2 : 0),
}, shape);
const degreeAt = (vertex) =>
  new NFA(degreeSpec, 'loop-degree', vertex, ...layer.neighbours(vertex));

// Interior cell nodes all share the same 4-neighbour offset template; border
// cell nodes have 2 or 3 incident edges.
const interiorNodes = graph.cells()
  .filter(cell => {
    const { row, col } = parseCellId(cell);
    return row > 1 && row < 11 && col > 1 && col < 11;
  })
  .map(cellNode);
const borderNodes = graph.cells()
  .filter(cell => {
    const { row, col } = parseCellId(cell);
    return row === 1 || row === 11 || col === 1 || col === 11;
  })
  .map(cellNode);

const interiorOrigin = interiorNodes[0];
const interiorDegrees = new Replicate(
  [degreeAt(interiorOrigin)],
  Replicate.encodeTargetCells(interiorNodes, interiorOrigin, layer),
  interiorOrigin,
);
const borderDegrees = borderNodes.map(degreeAt);

const cornerCells = Array.from({ length: 10 }, (_, r) =>
  Array.from({ length: 10 }, (_, c) => node(2 * r + 2, 2 * c + 2))
).flat();
const corners = layer.makeReplicate(new Given(node(1, 1), OFF), cornerCells);

return [
  shape,
  loop,
  layer.makeReplicate(new Given(node(1, 1), OFF, ON)),
  new AllDifferent(...clueCells),
  ...clueDomains,
  ...shadedGivens,
  nonClueDomains,
  ...neighbourCounts,
  ...rayCounts,
  ...onLoop,
  interiorDegrees,
  ...borderDegrees,
  corners,
  new ConnectedValues('VL', ON),
];
