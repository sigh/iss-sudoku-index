// Title: Yajilin Sudoku
// Author: Madmahogany
// Video: https://www.youtube.com/watch?v=JAiHhqHCaK8
// Source: https://bit.ly/2Bgx2bW

// Normal 9x9 Sudoku rules. Place some blocks in the grid; blocks cannot touch
// orthogonally. Grey cells are directional clues (neither blocks nor on the
// loop) whose Sudoku digits equal the number of blocks in the arrow's direction
// to the grid edge. All remaining cells (neither blocks nor clues) form a
// single continuous non-intersecting orthogonal loop that may only turn in
// cells containing an odd digit.

const OFF = 1, ON = 2;

const shape = new Shape('9x9');
const graph = cellGraph('9x9');

// 17x17 expanded loop layer: odd (r,c) are grid cells (ON=loop, OFF=block on
// non-clue cells and OFF=inactive on clue cells); odd/even nodes are orthogonal
// grid edges; even/even nodes are corners (always OFF).
const layer = cellGraph('17x17~2~Raw').makeOverlay('VL');
const loop = layer.toVar('loop');
const node = (row, col) => loop.cell(row, col);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return node(2 * row - 1, 2 * col - 1);
};
const edgeNodes = (cell) => {
  const { row, col } = parseCellId(cell);
  const r = 2 * row - 1;
  const c = 2 * col - 1;
  return {
    vEdges: [r > 1 ? node(r - 1, c) : null, r < 17 ? node(r + 1, c) : null].filter(Boolean),
    hEdges: [c > 1 ? node(r, c - 1) : null, c < 17 ? node(r, c + 1) : null].filter(Boolean),
  };
};

// Givens from the Penpa+ number layer.
const givens = [
  ['R1C5', 6], ['R1C9', 9],
  ['R2C2', 9], ['R2C8', 6],
  ['R3C4', 4],
  ['R4C4', 7], ['R4C8', 8],
  ['R5C1', 8], ['R5C5', 4], ['R5C9', 5],
  ['R6C2', 2], ['R6C6', 9],
  ['R7C6', 8],
  ['R8C2', 3], ['R8C3', 6], ['R8C8', 7],
  ['R9C1', 2], ['R9C5', 7],
].map(([cell, digit]) => new Given(cell, digit));

// Grey directional clue cells from the Penpa+ surface and arrow-number layers.
// [cell, dRow, dCol]
const clues = [
  ['R1C1', 0, 1],
  ['R1C3', 1, 0],
  ['R3C3', 1, 0],
  ['R4C7', 0, -1],
  ['R5C3', 0, 1],
  ['R6C5', 0, 1],
  ['R7C8', 1, 0],
  ['R8C4', 0, -1],
  ['R8C5', -1, 0],
];
const clueSet = new Set(clues.map(([cell]) => cell));

// Grey clue cells, all edges touching them, and all layer corners are OFF.
const offNodes = [...new Set([
  ...clues.flatMap(([cell]) => {
    const { vEdges, hEdges } = edgeNodes(cell);
    return [cellNode(cell), ...vEdges, ...hEdges];
  }),
  ...Array.from({ length: 8 }, (_, i) =>
    Array.from({ length: 8 }, (_, j) => node(2 * i + 2, 2 * j + 2))
  ).flat(),
])];
const offPins = new Replicate(
  [new Given(offNodes[0], OFF)],
  Replicate.encodeTargetCells(offNodes, offNodes[0], layer),
  offNodes[0],
);

// Non-clue cell loop degree and turn parity:
// Reads segments [digit, cellNode], vEdges, hEdges.
// - phase 'digit' -> 'node' -> 'beforeV' -> 'v' (vertical edge count) -> 'h' (horizontal edge count).
// - OFF cell (block): 0 incident edges used.
// - ON cell (loop): 2 incident edges used; if digit is even, must go straight (v === 0 or v === 2).
const cellLoopSpec = NFA.encodeSpec({
  startState: { phase: 'digit', odd: false, on: false, v: 0, h: 0 },
  transition: (state, value) => {
    if (value === SEGMENT_BREAK) {
      if (state.phase === 'beforeV') return { ...state, phase: 'v' };
      if (state.phase === 'v') return { ...state, phase: 'h' };
      return undefined;
    }
    if (state.phase === 'digit') {
      return { ...state, phase: 'node', odd: value % 2 === 1 };
    }
    if (state.phase === 'node') {
      if (value !== OFF && value !== ON) return undefined;
      return { ...state, phase: 'beforeV', on: value === ON };
    }
    if (state.phase === 'v') {
      if (value !== OFF && value !== ON) return undefined;
      const v = state.v + (value === ON ? 1 : 0);
      if (!state.on && v > 0) return undefined;
      if (v > 2) return undefined;
      return { ...state, v };
    }
    if (state.phase === 'h') {
      if (value !== OFF && value !== ON) return undefined;
      const h = state.h + (value === ON ? 1 : 0);
      if (!state.on && h > 0) return undefined;
      if (state.v + h > 2) return undefined;
      if (!state.odd && state.v === 1 && h === 1) return undefined;
      return { ...state, h };
    }
    return undefined;
  },
  accept: (state) => state.phase === 'h' && (
    state.on
      ? state.v + state.h === 2 && (state.odd || state.v !== 1)
      : state.v === 0 && state.h === 0
  ),
}, shape, { multiSegment: true });

const cellLoop = graph.cells()
  .filter(cell => !clueSet.has(cell))
  .map(cell => {
    const { vEdges, hEdges } = edgeNodes(cell);
    return new NFA(cellLoopSpec, 'cell-loop', [cell, cellNode(cell)], vEdges, hEdges);
  });

// Blocks (OFF on non-clue cells) cannot touch orthogonally.
const noAdjBlocksKey = Pair.fnToKey((a, b) => !(a === OFF && b === OFF), shape);
const noAdjBlocks = [[0, 1], [1, 0]].map(([dr, dc]) => {
  const starts = graph.cells()
    .filter(cell => {
      const next = graph.step(cell, dr, dc);
      return !clueSet.has(cell) && next && !clueSet.has(next);
    })
    .map(cellNode);
  const base = node(1, 1);
  const partner = node(1 + 2 * dr, 1 + 2 * dc);
  return new Replicate(
    [new Pair(noAdjBlocksKey, 'no-adjacent-blocks', base, partner)],
    Replicate.encodeTargetCells(starts, base, layer),
    base,
  );
});

// Grey directional clues: each non-clue ray cell has cellNode = 1 (block) or 2 (loop),
// so sum(cellNode) = 2 * len - blocks, giving clueDigit + sum(cellNode) = 2 * len.
const clueSums = clues.map(([cell, dr, dc]) => {
  const ray = graph.ray(cell, dr, dc).slice(1).filter(c => !clueSet.has(c));
  return new Sum(2 * ray.length, cell, ...ray.map(cellNode));
});

return [
  shape,
  loop,
  layer.makeReplicate(new Given(node(1, 1), OFF, ON)),
  ...givens,
  offPins,
  ...cellLoop,
  ...noAdjBlocks,
  ...clueSums,
  new ConnectedValues('VL', ON),
];
