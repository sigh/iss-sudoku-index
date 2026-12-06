// Title: Lupin's Loop 6 - Between Worlds
// Author: Rab3aron
// Video: https://www.youtube.com/watch?v=0T0CmdiX6QE
// Source: https://sudokupad.app/9snrpdy9fe

// Normal 9x9 sudoku. White dots separate consecutive digits; yellow dots
// separate non-consecutive digits; red dots separate one even and one odd
// digit. Draw a single orthogonal non-branching, non-crossing closed loop
// (may touch itself orthogonally) passing through every electricity sign and
// crossing no river border. 90-degree turns split the loop into straight
// segments (including both endpoints). If a segment of length N exists, the
// total count M of length-N segments in the loop satisfies M > 1 and M == N
// (mod 2). Every segment of length N must contain digit N at one of its
// endpoints. A purple sensor's digit equals the number of loop cells in the
// 3x3 box centered on it (clipped to the grid at R4C9). Cells on either marked
// main diagonal may not belong to any segment of length 5.

const OFF = 1;
const ON = 2;

const graph = cellGraph('9x9');
const geometry = graph.gridGeometry();

// Expanded 17x17 loop layer: (2r-1, 2c-1) are cell nodes, nodes between them
// are horizontal/vertical edge nodes, and (even, even) nodes are corners (OFF).
// Used nodes connect only along traversed edges, so ConnectedValues proves one
// cycle even where parallel loop strands touch orthogonally.
const layer = cellGraph('17x17~2~Raw').makeOverlay('VL');
const loop = layer.toVar('loop');
const node = (row, col) => loop.cell(row, col);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return node(2 * row - 1, 2 * col - 1);
};
const edgeNode = (a, b) => {
  const p = parseCellId(a);
  const q = parseCellId(b);
  return node(p.row + q.row - 1, p.col + q.col - 1);
};

// Drawn white dot overlays (consecutive).
const whiteDotPairs = [
  ['R1C3', 'R1C4'],
  ['R5C6', 'R6C6'],
  ['R7C8', 'R8C8'],
  ['R8C7', 'R8C8'],
];

// Drawn yellow dot overlays (non-consecutive).
const yellowDotPairs = [
  ['R3C6', 'R4C6'],
  ['R5C7', 'R5C8'],
  ['R7C3', 'R7C4'],
];

// Drawn red dot overlays (one even, one odd).
const redDotPairs = [
  ['R1C1', 'R1C2'],
  ['R1C8', 'R1C9'],
  ['R4C5', 'R5C5'],
  ['R4C7', 'R4C8'],
  ['R4C9', 'R5C9'],
  ['R6C2', 'R6C3'],
  ['R7C4', 'R8C4'],
  ['R9C5', 'R9C6'],
];

// Drawn blue river borders (loop may not cross these edges).
const riverPairs = [
  ['R1C6', 'R2C6'],
  ['R2C3', 'R2C4'],
  ['R3C2', 'R4C2'],
  ['R3C8', 'R4C8'],
  ['R5C9', 'R6C9'],
  ['R6C2', 'R7C2'],
  ['R6C7', 'R7C7'],
  ['R8C6', 'R8C7'],
];

// Drawn electricity sign underlays (loop must visit).
const electricityCells = [
  'R1C2', 'R1C3', 'R1C9',
  'R2C1', 'R2C2',
  'R3C1', 'R3C5', 'R3C6',
  'R6C1',
  'R7C2',
  'R8C1', 'R8C3', 'R8C5',
  'R9C2', 'R9C8',
];

// Drawn purple sensor underlays.
const sensorCells = ['R2C4', 'R2C8', 'R4C9', 'R5C5', 'R7C5', 'R8C2'];

const whiteDots = whiteDotPairs.map(([a, b]) => new WhiteDot(a, b));

const nonConsecutiveKey = Pair.fnToKey((a, b) => Math.abs(a - b) !== 1, geometry);
const yellowDots = yellowDotPairs.map(([a, b]) => new Pair(nonConsecutiveKey, 'non-consecutive', a, b));

const redDots = redDotPairs.map(([a, b]) => new Modular(2, a, b));

// Loop degree: an ON cell uses exactly 2 incident edges; an OFF cell uses 0.
const degreeSpec = NFA.encodeSpec({
  startState: { on: null, used: 0 },
  transition: ({ on, used }, value) => {
    if (on === null) return { on: value === ON, used };
    const nextUsed = used + (value === ON ? 1 : 0);
    return nextUsed <= (on ? 2 : 0) ? { on, used: nextUsed } : undefined;
  },
  accept: ({ on, used }) => on !== null && used === (on ? 2 : 0),
}, geometry);
const degrees = graph.cells().map(cell => {
  const vertex = cellNode(cell);
  return new NFA(degreeSpec, 'loop-degree', vertex, ...layer.neighbours(vertex));
});

const cornerNodes = [];
for (let row = 2; row < 17; row += 2) {
  for (let col = 2; col < 17; col += 2) {
    cornerNodes.push(node(row, col));
  }
}
const corners = layer.makeReplicate(new Given(node(1, 1), OFF), cornerNodes);

const electricityConstraints = electricityCells.map(cell => new Given(cellNode(cell), ON));
const riverConstraints = riverPairs.map(([a, b]) => new Given(edgeNode(a, b), OFF));

// Purple sensors: each box node is OFF (1) or ON (2), so sum(nodes) = |box| + count(ON).
// Therefore sum(nodes) - sensorDigit = |box| enforces sensorDigit = count(ON).
const sensorConstraints = sensorCells.map(sensor => {
  const box = [sensor, ...graph.kingNeighbours(sensor)];
  return new Sum(box.length, [sensor, -1], ...box.map(cellNode));
});

// Because every ON cell has degree 2, straight horizontal segments in a row
// correspond 1-to-1 with maximal contiguous runs of ON horizontal edges in that
// row (a run of k edges is a segment of length k + 1 with turn endpoints at the
// two bounding cells), and symmetrically for vertical segments in each column.
const rowCellLines = Array.from({ length: 9 }, (_, i) => graph.row(i + 1));
const colCellLines = Array.from({ length: 9 }, (_, i) => graph.column(i + 1));
const allCellLines = [...rowCellLines, ...colCellLines];

const lineEdges = (cells) => {
  const edges = [];
  for (let i = 0; i < cells.length - 1; i++) {
    edges.push(edgeNode(cells[i], cells[i + 1]));
  }
  return edges;
};
const allEdgeLines = allCellLines.map(lineEdges);

const interleaveLine = (cells) => {
  const seq = [cells[0]];
  for (let i = 0; i < cells.length - 1; i++) {
    seq.push(edgeNode(cells[i], cells[i + 1]), cells[i + 1]);
  }
  return seq;
};

// Segment endpoint digit rule over [d1, e1, d2, e2, ..., e8, d9].
// Phases:
// - idle: before the next digit while outside a segment
// - afterIdle: saw a digit `start` while idle; awaiting the next edge (or end)
// - inSegDigit: inside a segment starting with `start`; next digit is cell `len`
// - inSegEdge: read cell `len`; `ok` records whether start === len or digit === len
const segmentEndpointSpec = NFA.encodeSpec({
  startState: { phase: 'idle' },
  transition: (state, value) => {
    switch (state.phase) {
      case 'idle':
        return { phase: 'afterIdle', start: value };
      case 'afterIdle':
        if (value === OFF) return { phase: 'idle' };
        if (value === ON) return { phase: 'inSegDigit', start: state.start, len: 2 };
        return undefined;
      case 'inSegDigit':
        return {
          phase: 'inSegEdge',
          start: state.start,
          len: state.len,
          ok: state.start === state.len || value === state.len,
        };
      case 'inSegEdge':
        if (value === OFF) return state.ok ? { phase: 'idle' } : undefined;
        if (value === ON && state.len < 9) {
          return { phase: 'inSegDigit', start: state.start, len: state.len + 1 };
        }
        return undefined;
    }
  },
  accept: (state) => state.phase === 'afterIdle' || (state.phase === 'inSegEdge' && state.ok),
}, geometry);
const segmentEndpoints = allCellLines.map(
  cells => new NFA(segmentEndpointSpec, 'seg-endpoint', ...interleaveLine(cells)));

// Segment-count parity rule: one multi-segment NFA per length N in 2..9 scanning
// all 18 lines of 8 edges. Counts maximal runs of K = N - 1 consecutive ON edges.
// - Even N: countState is total count mod 2 (0 accepts, 1 rejects).
// - Odd N: countState is 0 (none, accepts), 1 (one, rejects),
//   2 (positive even, rejects), 3 (odd >= 3, accepts).
const makeSegmentCountSpec = (targetLen) => {
  const k = targetLen - 1;
  const isEven = targetLen % 2 === 0;
  const bump = (c) => {
    if (isEven) return 1 - c;
    if (c === 0) return 1;
    if (c === 1) return 2;
    return c === 2 ? 3 : 2;
  };
  return NFA.encodeSpec({
    startState: { countState: 0, run: 0 },
    transition: ({ countState, run }, value) => {
      if (value === SEGMENT_BREAK) {
        return { countState: run === k ? bump(countState) : countState, run: 0 };
      }
      if (value === ON) return { countState, run: Math.min(run + 1, k + 1) };
      if (value === OFF) {
        return { countState: run === k ? bump(countState) : countState, run: 0 };
      }
      return undefined;
    },
    accept: ({ countState, run }) => {
      const finalCount = run === k ? bump(countState) : countState;
      return isEven ? finalCount === 0 : (finalCount === 0 || finalCount === 3);
    },
  }, geometry, { multiSegment: true });
};
const segmentCounts = [2, 3, 4, 5, 6, 7, 8, 9].map(
  len => new NFA(makeSegmentCountSpec(len), `seg-count-${len}`, ...allEdgeLines));

// Marked diagonals (main R1C1-R9C9 and anti R1C9-R9C1 from the two corner arrows):
// no cell on either diagonal may belong to a segment of length 5 (run of 4 ON edges).
// State tracks edge index `pos` (1..9), current ON run length (clamped at 5),
// and `hit` (whether any cell covered by the current run lies on a marked diagonal).
const makeNoLen5OnDiagonalSpec = (forbiddenPositions) => NFA.encodeSpec({
  startState: { pos: 1, run: 0, hit: false },
  transition: ({ pos, run, hit }, value) => {
    if (pos > 8) return undefined;
    if (value === ON) {
      const nextHit = hit || forbiddenPositions.has(pos) || forbiddenPositions.has(pos + 1);
      return { pos: pos + 1, run: Math.min(run + 1, 5), hit: nextHit };
    }
    if (value === OFF) {
      if (run === 4 && hit) return undefined;
      return { pos: pos + 1, run: 0, hit: false };
    }
    return undefined;
  },
  accept: ({ pos, run, hit }) => pos === 9 && !(run === 4 && hit),
}, geometry);
const noLen5SpecByKey = new Map();
const diagonalNoLen5 = allCellLines.map((cells, idx) => {
  const lineIndex = (idx % 9) + 1;
  const forbidden = new Set([lineIndex, 10 - lineIndex]);
  const key = [...forbidden].sort((a, b) => a - b).join(',');
  if (!noLen5SpecByKey.has(key)) {
    noLen5SpecByKey.set(key, makeNoLen5OnDiagonalSpec(forbidden));
  }
  return new NFA(noLen5SpecByKey.get(key), 'diag-no-len5', ...lineEdges(cells));
});

return [
  new Shape('9x9'),
  loop,
  layer.makeReplicate(new Given(node(1, 1), OFF, ON)),
  corners,
  ...degrees,
  new ConnectedValues('VL', ON),
  ...electricityConstraints,
  ...riverConstraints,
  ...whiteDots,
  ...yellowDots,
  ...redDots,
  ...sensorConstraints,
  ...segmentEndpoints,
  ...segmentCounts,
  ...diagonalNoLen5,
];
