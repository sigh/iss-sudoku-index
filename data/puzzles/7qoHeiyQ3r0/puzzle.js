// Title: Balance Loop Sudoku
// Author: Gliperal
// Video: https://www.youtube.com/watch?v=7qoHeiyQ3r0
// Source: https://app.crackingthecryptic.com/sudoku/LdgRt8ddjQ

// Rules encoded:
// - Normal 9x9 sudoku rules (rows, columns, 3x3 boxes contain 1-9).
// - A single closed orthogonal loop travels through cell centres without
//   reusing any cell (self-touching at non-consecutive cells is allowed).
// - The loop passes through all 16 drawn white dots (10 cell centres, 6 edges).
// - At every dot, the two loop segments extending from both sides of the dot
//   have equal digit sums up to and including the first turn cell on each side.
//   (R1C1 and R9C1 are corner dots where any loop must turn, so a cell-centre
//   dot applies to any loop shape through that cell, straight or turning, and
//   summing from the neighbour outward cancels the dot cell's own digit.)
// - Exhaustiveness: ALL possible dots are given, so every unmarked cell centre
//   and unmarked internal edge traversed by the loop must have unequal arm sums.

const OFF = 1;
const ON = 2;

const graph = cellGraph('9x9');
const geometry = graph.gridGeometry();

// Expanded 17x17 ON/OFF layer (sloopoku pattern): odd-odd nodes are board
// cells, odd-even and even-odd nodes are orthogonal edges, even-even nodes
// are corners pinned OFF. Degree 0/2 per cell + ConnectedValues(ON) forces
// a single simple closed loop that may touch itself orthogonally.
const layer = cellGraph('17x17~2~Raw').makeOverlay('VL');
const loop = layer.toVar('loop');
const node = (row, col) => loop.cell(row, col);
const cellNode = (row, col) => node(2 * row - 1, 2 * col - 1);
const edgeNode = (r1, c1, r2, c2) => node(r1 + r2 - 1, c1 + c2 - 1);

// Drawn white dots from the 16 circular overlays in the puzzle diagram.
const cellDotIds = [
  'R1C1', 'R2C5', 'R3C9', 'R4C2', 'R5C5',
  'R6C1', 'R6C3', 'R8C2', 'R9C1', 'R9C8',
];
const edgeDotPairs = [
  ['R1C2', 'R2C2'],
  ['R1C3', 'R2C3'],
  ['R1C5', 'R1C6'],
  ['R5C8', 'R5C9'],
  ['R8C4', 'R8C5'],
  ['R8C7', 'R9C7'],
];

const cellDotSet = new Set(cellDotIds);
const edgeKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
const edgeDotSet = new Set(edgeDotPairs.map(([a, b]) => edgeKey(a, b)));

// Every loop cell uses 2 incident edges; every off-loop cell uses 0.
const degreeSpec = NFA.encodeSpec({
  startState: { on: null, used: 0 },
  transition: ({ on, used }, value) => {
    if (value !== OFF && value !== ON) return undefined;
    if (on === null) return { on: value === ON, used };
    const nextUsed = used + (value === ON ? 1 : 0);
    return nextUsed <= (on ? 2 : 0) ? { on, used: nextUsed } : undefined;
  },
  accept: ({ on, used }) => on !== null && used === (on ? 2 : 0),
}, geometry);

const degrees = graph.cells().map((cell) => {
  const { row, col } = parseCellId(cell);
  const vertex = cellNode(row, col);
  return new NFA(degreeSpec, 'loop-degree', vertex, ...layer.neighbours(vertex));
});

const cornerCells = Array.from({ length: 8 }, (_, r) =>
  Array.from({ length: 8 }, (_, c) => node(2 * (r + 1), 2 * (c + 1)))
).flat();
const corners = layer.makeReplicate(new Given(node(1, 1), OFF), cornerCells);

const forcedDotNodes = [
  ...cellDotIds.map((cell) => {
    const { row, col } = parseCellId(cell);
    return new Given(cellNode(row, col), ON);
  }),
  ...edgeDotPairs.map(([a, b]) => {
    const p1 = parseCellId(a);
    const p2 = parseCellId(b);
    return new Given(edgeNode(p1.row, p1.col, p2.row, p2.col), ON);
  }),
];

// Each straight arm stays within one row or column, so its k digits are
// distinct and sum to at most 9 + 8 + ... + (10 - k).
const maxDistinctSum = (k) => (k * (19 - k)) / 2;

// Multi-segment NFA comparing two straight loop arms leaving a candidate dot.
// Segment 1: [...headerEdges, d1_0, e1_0, d1_1, e1_1, ..., d1_{L1-1}]
// Segment 2: [d2_0, e2_0, d2_1, e2_1, ..., d2_{L2-1}]
// Phases:
// - 'h0', 'h1': check headerEdges are all ON (else jump to sink 'skip').
// - 'a1d', 'a1e': accumulate arm 1 digits until continuation edge is OFF or
//   the border cell reaches SEGMENT_BREAK.
// - 'a1done': arm 1 already turned; ignore remaining arm 1 cells until break.
// - 'a2d', 'a2e': subtract arm 2 digits down toward 0 until continuation edge
//   is OFF or the border cell ends the input.
// - 'skip': sink accept state (dot inactive, or outcome already decided true).
const specCache = new Map();
const getBalanceSpec = (headerEdges, requireEqual, maxSum) => {
  const key = `${headerEdges}:${requireEqual ? 1 : 0}:${maxSum}`;
  if (specCache.has(key)) return specCache.get(key);

  const SKIP = { phase: 'skip', sum: 0 };
  const startState = headerEdges === 0
    ? { phase: 'a1d', sum: 0 }
    : { phase: 'h0', sum: 0 };

  const spec = NFA.encodeSpec({
    startState,
    transition: ({ phase, sum }, value) => {
      if (phase === 'skip') return SKIP;
      if (value === SEGMENT_BREAK) {
        return (phase === 'a1e' || phase === 'a1done')
          ? { phase: 'a2d', sum }
          : undefined;
      }
      if (phase === 'h0') {
        if (value === OFF) return SKIP;
        if (value === ON) {
          return headerEdges === 2
            ? { phase: 'h1', sum: 0 }
            : { phase: 'a1d', sum: 0 };
        }
        return undefined;
      }
      if (phase === 'h1') {
        if (value === OFF) return SKIP;
        if (value === ON) return { phase: 'a1d', sum: 0 };
        return undefined;
      }
      if (phase === 'a1d') {
        const next = sum + value;
        if (next > maxSum) return requireEqual ? undefined : SKIP;
        return { phase: 'a1e', sum: next };
      }
      if (phase === 'a1e') {
        if (value === ON) {
          if (sum >= maxSum) return requireEqual ? undefined : SKIP;
          return { phase: 'a1d', sum };
        }
        if (value === OFF) return { phase: 'a1done', sum };
        return undefined;
      }
      if (phase === 'a1done') {
        return { phase: 'a1done', sum };
      }
      if (phase === 'a2d') {
        const rem = sum - value;
        if (rem < 0) return requireEqual ? undefined : SKIP;
        return { phase: 'a2e', sum: rem };
      }
      if (phase === 'a2e') {
        if (value === ON) {
          if (sum === 0) return requireEqual ? undefined : SKIP;
          return { phase: 'a2d', sum };
        }
        if (value === OFF) {
          return (sum === 0) === requireEqual ? SKIP : undefined;
        }
        return undefined;
      }
      return undefined;
    },
    accept: ({ phase, sum }) => (
      phase === 'skip' || (phase === 'a2e' && (sum === 0) === requireEqual)
    ),
  }, geometry, { multiSegment: true });

  specCache.set(key, spec);
  return spec;
};

// Build alternating [digit, continuationEdge, ..., borderDigit] along a ray.
const buildArm = (startRow, startCol, dr, dc) => {
  const seq = [];
  let r = startRow;
  let c = startCol;
  while (r >= 1 && r <= 9 && c >= 1 && c <= 9) {
    seq.push(makeCellId(r, c));
    const nr = r + dr;
    const nc = c + dc;
    if (nr >= 1 && nr <= 9 && nc >= 1 && nc <= 9) {
      seq.push(edgeNode(r, c, nr, nc));
    }
    r = nr;
    c = nc;
  }
  return seq;
};

const makeBalanceNFA = (headerEdges, armA, armB, requireEqual, name) => {
  // Put the shorter arm first so segment 1 stays compact.
  const [first, second] = armA.length <= armB.length
    ? [armA, armB]
    : [armB, armA];
  const len1 = (first.length + 1) / 2;
  const len2 = (second.length + 1) / 2;
  const maxSum = Math.min(maxDistinctSum(len1), maxDistinctSum(len2));
  const spec = getBalanceSpec(headerEdges.length, requireEqual, maxSum);
  return new NFA(spec, name, [...headerEdges, ...first], second);
};

// All 144 internal orthogonal edges: drawn edge dots require equal arm sums
// (edge already pinned ON); undrawn edges require unequal sums when ON.
const edgeBalance = graph.cells().flatMap((cell) => {
  const { row, col } = parseCellId(cell);
  const dirs = [[0, 1], [1, 0]];
  return dirs.flatMap(([dr, dc]) => {
    const r2 = row + dr;
    const c2 = col + dc;
    if (r2 > 9 || c2 > 9) return [];
    const other = makeCellId(r2, c2);
    const isDrawn = edgeDotSet.has(edgeKey(cell, other));
    const eNode = edgeNode(row, col, r2, c2);
    const arm1 = buildArm(row, col, -dr, -dc);
    const arm2 = buildArm(r2, c2, dr, dc);
    const header = isDrawn ? [] : [eNode];
    const label = isDrawn ? 'balance-edge-dot' : 'no-balance-edge';
    return [makeBalanceNFA(header, arm1, arm2, isDrawn, label)];
  });
});

// All 382 (cell, direction-pair) shapes across the 81 cells: drawn cell dots
// require equal arm sums for whichever pair of incident edges is ON; undrawn
// cells require unequal sums when both edges of a pair are ON.
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const cellBalance = graph.cells().flatMap((cell) => {
  const { row, col } = parseCellId(cell);
  const isDrawn = cellDotSet.has(cell);
  const valid = DIRS.filter(([dr, dc]) => (
    row + dr >= 1 && row + dr <= 9 && col + dc >= 1 && col + dc <= 9
  ));
  const items = [];
  for (let i = 0; i < valid.length; i++) {
    for (let j = i + 1; j < valid.length; j++) {
      const [dr1, dc1] = valid[i];
      const [dr2, dc2] = valid[j];
      const e1 = edgeNode(row, col, row + dr1, col + dc1);
      const e2 = edgeNode(row, col, row + dr2, col + dc2);
      const arm1 = buildArm(row + dr1, col + dc1, dr1, dc1);
      const arm2 = buildArm(row + dr2, col + dc2, dr2, dc2);
      const label = isDrawn ? 'balance-cell-dot' : 'no-balance-cell';
      items.push(makeBalanceNFA([e1, e2], arm1, arm2, isDrawn, label));
    }
  }
  return items;
});

return [
  new Shape('9x9'),
  loop,
  layer.makeReplicate(new Given(node(1, 1), OFF, ON)),
  corners,
  ...degrees,
  new ConnectedValues('VL', ON),
  ...forcedDotNodes,
  ...edgeBalance,
  ...cellBalance,
];
