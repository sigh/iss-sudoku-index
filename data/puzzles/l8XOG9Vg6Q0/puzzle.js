// Title: Whispers in the maze
// Author: Ryan Adams
// Video: https://www.youtube.com/watch?v=l8XOG9Vg6Q0
// Source: https://sudokupad.app/zyutsxhylp

// Rules:
// - Normal 9x9 Sudoku.
// - Draw an orthogonal simple path from R5C5 to R3C1 without crossing any
//   thick black wall; adjacent digits along the path differ by at least 5
//   (German Whisper).
// - White Kropki dot on R4C6|R5C6: consecutive digits (not all dots given).
// - Inequality arrow '<' on R1C1|R1C2 points to the smaller digit (R1C2 > R1C1).
// - Diamonds at R2C9 and R9C8 hold the same digit.
// - Fog over R1C1/R1C2 is a UI reveal mechanic only; omitted as non-grid UI.

const OFF = 1;
const ON = 2;

const graph = cellGraph('9x9');
const geometry = graph.gridGeometry();

// 17x17 expanded path layer: odd/odd nodes are 9x9 cells, odd/even and
// even/odd nodes are orthogonal cell borders, even/even nodes are corners.
// Keeping corners OFF makes layer adjacency equal to cell-to-incident-edge
// incidence, so ConnectedValues enforces single-component edge connectivity
// even when the path runs orthogonally adjacent to itself.
const layer = cellGraph('17x17~2~Raw').makeOverlay('VL');
const path = layer.toVar('path');
const node = (row, col) => path.cell(row, col);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return node(2 * row - 1, 2 * col - 1);
};
const edgeNode = (a, b) => {
  const pa = parseCellId(a);
  const pb = parseCellId(b);
  return node(pa.row + pb.row - 1, pa.col + pb.col - 1);
};

const START = 'R5C5';
const EXIT = 'R3C1';
const ENDPOINTS = new Set([START, EXIT]);

// 47 internal unit wall segments from the 21 drawn thick black edge-path lines.
const WALL_PAIRS = [
  // Horizontal walls (21)
  ['R1C2', 'R2C2'], ['R1C9', 'R2C9'], ['R2C1', 'R3C1'],
  ['R3C1', 'R4C1'], ['R3C2', 'R4C2'], ['R3C3', 'R4C3'],
  ['R3C4', 'R4C4'], ['R3C6', 'R4C6'], ['R3C7', 'R4C7'],
  ['R3C8', 'R4C8'], ['R4C3', 'R5C3'], ['R4C5', 'R5C5'],
  ['R5C8', 'R6C8'], ['R5C9', 'R6C9'], ['R6C3', 'R7C3'],
  ['R6C4', 'R7C4'], ['R6C5', 'R7C5'], ['R6C6', 'R7C6'],
  ['R6C7', 'R7C7'], ['R6C8', 'R7C8'], ['R7C7', 'R8C7'],
  // Vertical walls (26)
  ['R1C6', 'R1C7'], ['R2C3', 'R2C4'], ['R3C2', 'R3C3'],
  ['R3C6', 'R3C7'], ['R3C7', 'R3C8'], ['R4C4', 'R4C5'],
  ['R4C6', 'R4C7'], ['R5C1', 'R5C2'], ['R5C2', 'R5C3'],
  ['R5C4', 'R5C5'], ['R5C5', 'R5C6'], ['R5C6', 'R5C7'],
  ['R6C1', 'R6C2'], ['R6C2', 'R6C3'], ['R6C5', 'R6C6'],
  ['R7C1', 'R7C2'], ['R7C2', 'R7C3'], ['R7C4', 'R7C5'],
  ['R7C6', 'R7C7'], ['R8C1', 'R8C2'], ['R8C2', 'R8C3'],
  ['R8C6', 'R8C7'], ['R8C8', 'R8C9'], ['R9C3', 'R9C4'],
  ['R9C5', 'R9C6'], ['R9C7', 'R9C8'],
];

const wallSet = new Set(WALL_PAIRS.map(([a, b]) => `${a}|${b}`));

const evenIndices = [2, 4, 6, 8, 10, 12, 14, 16];
const cornerNodes = evenIndices.flatMap(r =>
  evenIndices.map(c => node(r, c)));
const wallNodes = WALL_PAIRS.map(([a, b]) => edgeNode(a, b));
const blockedNodes = [...cornerNodes, ...wallNodes];
const blockedSet = new Set(blockedNodes);
const activeNodes = layer.cells().filter(cell => !blockedSet.has(cell));

// Endpoint degree NFA over [vertex, ...incidentEdges]:
// phase 'vertex' requires ON; phase 'edge' counts ON incident edges and accepts used === 1.
const endpointDegreeSpec = NFA.encodeSpec({
  startState: { phase: 'vertex', used: 0 },
  transition: ({ phase, used }, value) => {
    if (phase === 'vertex') {
      return value === ON ? { phase: 'edge', used: 0 } : undefined;
    }
    if (value === OFF) return { phase: 'edge', used };
    if (value === ON && used === 0) return { phase: 'edge', used: 1 };
    return undefined;
  },
  accept: ({ phase, used }) => phase === 'edge' && used === 1,
}, geometry);

// Interior degree NFA over [vertex, ...incidentEdges]:
// phase 'vertex' branches to 'off' (0 ON edges) or 'on' (counts ON edges, accepts used === 2).
const interiorDegreeSpec = NFA.encodeSpec({
  startState: { phase: 'vertex', used: 0 },
  transition: ({ phase, used }, value) => {
    if (phase === 'vertex') {
      if (value === OFF) return { phase: 'off', used: 0 };
      if (value === ON) return { phase: 'on', used: 0 };
      return undefined;
    }
    if (phase === 'off') return value === OFF ? { phase: 'off', used: 0 } : undefined;
    if (value === OFF) return { phase: 'on', used };
    if (value === ON && used < 2) return { phase: 'on', used: used + 1 };
    return undefined;
  },
  accept: ({ phase, used }) => phase === 'off' || (phase === 'on' && used === 2),
}, geometry);

const degrees = graph.cells().map(cell => {
  const vertex = cellNode(cell);
  const spec = ENDPOINTS.has(cell) ? endpointDegreeSpec : interiorDegreeSpec;
  const label = ENDPOINTS.has(cell) ? 'endpoint-degree' : 'path-degree';
  return new NFA(spec, label, vertex, ...layer.neighbours(vertex));
});

// Conditional German Whisper NFA over [edge, cellA, cellB]:
// 'edge' branches on OFF ('skipA' -> 'skipB' -> 'done', unconstrained) or ON
// ('readA' -> 'readB' holding cellA's digit -> 'done' when |cellB - cellA| >= 5).
const whisperEdgeSpec = NFA.encodeSpec({
  startState: { phase: 'edge', first: 0 },
  transition: ({ phase, first }, value) => {
    if (phase === 'edge') {
      if (value === OFF) return { phase: 'skipA', first: 0 };
      if (value === ON) return { phase: 'readA', first: 0 };
      return undefined;
    }
    if (phase === 'skipA') return { phase: 'skipB', first: 0 };
    if (phase === 'skipB') return { phase: 'done', first: 0 };
    if (phase === 'readA') return { phase: 'readB', first: value };
    if (phase === 'readB') {
      return Math.abs(value - first) >= 5 ? { phase: 'done', first: 0 } : undefined;
    }
    return undefined;
  },
  accept: ({ phase }) => phase === 'done',
}, geometry);

const openEdges = graph.cells().flatMap(a =>
  [graph.step(a, 0, 1), graph.step(a, 1, 0)]
    .filter(b => b && !wallSet.has(`${a}|${b}`))
    .map(b => [a, b]));

const whisperEdges = openEdges.map(([a, b]) =>
  new NFA(whisperEdgeSpec, 'whisper-edge', edgeNode(a, b), a, b));

return [
  new Shape('9x9'),
  path,
  layer.makeReplicate(new Given(node(1, 1), OFF, ON), activeNodes),
  layer.makeReplicate(new Given(node(1, 1), OFF), blockedNodes),
  ...degrees,
  new ConnectedValues('VL', ON),
  ...whisperEdges,
  // Drawn clues: white Kropki dot, '<' arrow pointing to R1C1, and two diamonds.
  new WhiteDot('R4C6', 'R5C6'),
  new GreaterThan('R1C2', 'R1C1'),
  new SameValues(2, 'R2C9', 'R9C8'),
];
