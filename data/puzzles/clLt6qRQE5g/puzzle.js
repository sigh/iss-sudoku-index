// Title: Spot the Difference
// Author: Marty Sears
// Video: https://www.youtube.com/watch?v=clLt6qRQE5g
// Source: https://sudokupad.app/atbh8bj6bp

// Rules:
// - Normal 9x9 sudoku.
// - Connect each pair of matching coloured spots with an orthogonal snake.
//   Snakes may touch themselves and each other, but cannot share cells.
// - Each pair of adjacent digits along a snake has the same difference
//   (which may differ between snakes).
// - Grey squares contain even digits.
// - Black dots connect digits in a 1:2 ratio.

const graph = cellGraph('9x9');
const geometry = graph.gridGeometry();

// Five matching spot pairs from the coloured circle underlays:
// 1=blue, 2=green, 3=orange, 4=yellow, 5=purple; 6=off-snake.
const OFF = 6;
const SNAKE_SPOTS = [
  [1, ['R1C8', 'R9C1']], // blue
  [2, ['R2C3', 'R2C7']], // green
  [3, ['R2C4', 'R6C2']], // orange
  [4, ['R6C1', 'R8C1']], // yellow
  [5, ['R8C8', 'R9C5']], // purple
];
const SPOT_COLOR = new Map(
  SNAKE_SPOTS.flatMap(([color, spots]) => spots.map(cell => [cell, color])));

// Grey square (even) underlays and black dot (1:2) edge underlays.
const EVEN_CELLS = ['R1C5', 'R2C8', 'R3C9', 'R9C2'];
const BLACK_DOTS = [['R2C7', 'R2C8'], ['R4C6', 'R5C6']];

// Snakes may touch themselves, so cell-level connectivity cannot distinguish
// consecutive steps from side-by-side contact. Represent all five snakes on a
// 17x17 expanded layer VL where (odd, odd) nodes are grid cells, (odd, even)
// and (even, odd) nodes are grid edges, and (even, even) corners are OFF.
// Every snake colour is a connected graph with degree 1 at its two spots and
// degree 2 at every other cell and edge node, i.e., a single simple path.
const layer = cellGraph('17x17~6~Raw').makeOverlay('VL');
const snakeLayer = layer.toVar('snakes');
const node = (row, col) => snakeLayer.cell(row, col);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return node(2 * row - 1, 2 * col - 1);
};
const edgeNode = (a, b) => {
  const pa = parseCellId(a);
  const pb = parseCellId(b);
  return node(pa.row + pb.row - 1, pa.col + pb.col - 1);
};

// Corners (even, even) are never part of any snake.
const cornerCells = Array.from({ length: 8 }, (_, r) =>
  Array.from({ length: 8 }, (_, c) => node(2 * r + 2, 2 * c + 2))
).flat();
const corners = layer.makeReplicate(new Given(node(1, 1), OFF), cornerCells);

const spotPins = SNAKE_SPOTS.flatMap(([color, spots]) =>
  spots.map(cell => new Given(cellNode(cell), color)));

// Degree and edge-colour agreement NFA over [cellNode, ...incidentEdgeNodes].
// States: 'cell' reads the cell's value; 'off' requires every incident edge to
// be OFF; 'snake' tracks {color, used} requiring incident edges to be OFF or
// `color` with `used === targetDeg` (1 at a spot endpoint, 2 at any other cell).
const makeDegreeSpec = (targetDeg) => NFA.encodeSpec({
  startState: { phase: 'cell' },
  transition: (state, value) => {
    if (state.phase === 'cell') {
      if (value === OFF) return targetDeg === 1 ? undefined : { phase: 'off' };
      if (value >= 1 && value <= 5) return { phase: 'snake', color: value, used: 0 };
      return undefined;
    }
    if (state.phase === 'off') {
      return value === OFF ? state : undefined;
    }
    if (value === OFF) return state;
    if (value === state.color && state.used < targetDeg) {
      return { phase: 'snake', color: state.color, used: state.used + 1 };
    }
    return undefined;
  },
  accept: (state) =>
    state.phase === 'off' || (state.phase === 'snake' && state.used === targetDeg),
}, geometry);

const endpointDegreeSpec = makeDegreeSpec(1);
const interiorDegreeSpec = makeDegreeSpec(2);
const degrees = graph.cells().map(cell => {
  const vertex = cellNode(cell);
  const isSpot = SPOT_COLOR.has(cell);
  return new NFA(
    isSpot ? endpointDegreeSpec : interiorDegreeSpec,
    isSpot ? 'spot-degree' : 'cell-degree',
    vertex, ...layer.neighbours(vertex));
});

const snakeConnectivity = SNAKE_SPOTS.map(([color]) =>
  new ConnectedValues('VL', color));

// Per-snake difference value VD1..VD5 in 1..8 (adjacent sudoku cells cannot
// hold equal digits, so difference 0 is impossible).
const snakeDiffs = new Var('D', 'snake-diff', 5);
const diffCells = Array.from({ length: 5 }, (_, i) => snakeDiffs.cell(i + 1));
const diffDomains = diffCells.map(cell => new Given(cell, 1, 2, 3, 4, 5, 6, 7, 8));

// Edge-difference NFA over [edgeNode, VD1..VD5, cellA, cellB].
// States: 'edge' reads the edge's snake colour (OFF jumps to accepting sink
// 'ok'); 'pick' skips to that snake's VD cell and captures its difference d;
// 'skip' consumes the remaining VD cells; 'digitA' captures cellA; 'digitB'
// accepts iff |cellA - cellB| === d.
const diffSpec = NFA.encodeSpec({
  startState: { phase: 'edge' },
  transition: (state, value) => {
    if (state.phase === 'edge') {
      if (value === OFF) return { phase: 'ok' };
      if (value >= 1 && value <= 5) {
        return { phase: 'pick', rem: value - 1, after: 5 - value };
      }
      return undefined;
    }
    if (state.phase === 'ok') return state;
    if (state.phase === 'pick') {
      if (state.rem > 0) return { phase: 'pick', rem: state.rem - 1, after: state.after };
      if (value < 1 || value > 8) return undefined;
      return state.after > 0
        ? { phase: 'skip', d: value, rem: state.after }
        : { phase: 'digitA', d: value };
    }
    if (state.phase === 'skip') {
      return state.rem > 1
        ? { phase: 'skip', d: state.d, rem: state.rem - 1 }
        : { phase: 'digitA', d: state.d };
    }
    if (state.phase === 'digitA') {
      if (value + state.d > 9 && value - state.d < 1) return undefined;
      return { phase: 'digitB', d: state.d, a: value };
    }
    if (state.phase === 'digitB') {
      return Math.abs(state.a - value) === state.d ? { phase: 'done' } : undefined;
    }
    return undefined;
  },
  accept: (state) => state.phase === 'ok' || state.phase === 'done',
}, geometry);

const gridEdges = graph.cells().flatMap(cell =>
  [[0, 1], [1, 0]]
    .map(([dr, dc]) => graph.step(cell, dr, dc))
    .filter(Boolean)
    .map(next => [cell, next]));

const edgeDiffs = gridEdges.map(([a, b]) =>
  new NFA(diffSpec, 'snake-diff', edgeNode(a, b), ...diffCells, a, b));

const greySquares = EVEN_CELLS.map(cell => new Given(cell, 2, 4, 6, 8));
const blackDots = BLACK_DOTS.map(([a, b]) => new BlackDot(a, b));

return [
  new Shape('9x9'),
  snakeLayer,
  snakeDiffs,
  layer.makeReplicate(new Given(node(1, 1), 1, 2, 3, 4, 5, OFF)),
  corners,
  ...spotPins,
  ...degrees,
  ...snakeConnectivity,
  ...diffDomains,
  ...edgeDiffs,
  ...greySquares,
  ...blackDots,
];
