// Title: Lupin's Loop 4 - Surrounded
// Author: Rab3aron
// Video: https://www.youtube.com/watch?v=dAqrMGSyI4s
// Source: https://sudokupad.app/0do1zxouyi

// Rules:
// - Normal 9x9 sudoku.
// - Greater-than symbols point toward the smaller digit.
// - Draw two orthogonal cell-center metro lines that never branch, cross, or
//   overlap (themselves or each other) and close to form two loops.
// - Thick black walls cannot be crossed by the lines.
// - One loop must lie entirely inside the other (outer completely surrounds inner).
// - Every station must lie on a loop.
// - All cells on the same loop share the same parity (the two loops may share
//   or differ in parity); the mirror cell R4C1 has mirrored parity (opposite of
//   its real parity) if a loop passes through it.
// - A digit in a red sensor equals the number of cells visited by either loop
//   in the 3x3 box centered on that cell.
// - A digit in a station equals the total number of stations containing that digit.

const OFF = 1;
const OUTER = 2;
const INNER = 3;
const ODD = 1;
const EVEN = 2;

const graph = cellGraph('9x9');
const geometry = graph.gridGeometry();

// Expanded 17x17 layer VL: odd (row, col) nodes are the 9x9 cells, odd/even
// and even/odd nodes are the orthogonal edges between them, and even/even nodes
// are lattice corners pinned OFF so parallel strands never merge on VL.
const layer = cellGraph('17x17~3~Raw').makeOverlay('VL');
const loop = layer.toVar('loop');
const node = (row, col) => loop.cell(row, col);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return node(2 * row - 1, 2 * col - 1);
};
const edgeNode = (cellA, cellB) => {
  const a = parseCellId(cellA);
  const b = parseCellId(cellB);
  return node(a.row + b.row - 1, a.col + b.col - 1);
};

// Scalar parity variables: VP1 = outer loop parity, VP2 = inner loop parity (1=odd, 2=even).
const parityVar = new Var('VP', 'loop-parity', 2);
const outerParity = parityVar.cell(1);
const innerParity = parityVar.cell(2);

// From the 3 greater-than edge overlays (larger cell first).
const GREATER_THANS = [
  ['R1C4', 'R1C5'],
  ['R2C9', 'R2C8'],
  ['R6C3', 'R6C4'],
];

// From the 5 thick black border line segments.
const WALLS = [
  ['R3C1', 'R3C2'],
  ['R5C1', 'R6C1'],
  ['R7C2', 'R7C3'],
  ['R8C4', 'R9C4'],
  ['R8C7', 'R8C8'],
];

// From the 6 red sensor overlays.
const SENSORS = ['R3C6', 'R3C8', 'R4C2', 'R4C5', 'R6C5', 'R7C3'];

// From the 9 station underlays.
const STATIONS = ['R1C7', 'R2C3', 'R4C9', 'R5C8', 'R6C6', 'R7C5', 'R8C2', 'R8C7', 'R9C8'];

// From the mirror underlay.
const MIRROR = 'R4C1';

// Per-cell degree NFA on [cellNode, ...incidentEdges]:
// kind=0 before reading the vertex; OFF requires 0 active edges, OUTER/INNER
// requires exactly 2 edges of the same loop and 0 of the other. Combined with
// ConnectedValues on OUTER and INNER, this yields two disjoint simple cycles.
const degreeSpec = NFA.encodeSpec({
  startState: { kind: 0, used: 0 },
  transition: ({ kind, used }, value) => {
    if (kind === 0) return { kind: value, used: 0 };
    if (value === OFF) return { kind, used };
    if (value !== kind) return undefined;
    const next = used + 1;
    return next <= 2 ? { kind, used: next } : undefined;
  },
  accept: ({ kind, used }) => (kind === OFF ? used === 0 : used === 2),
}, geometry);

const degrees = graph.cells().map((cell) => {
  const vertex = cellNode(cell);
  return new NFA(degreeSpec, 'loop-degree', vertex, ...layer.neighbours(vertex));
});

const cornerNodes = Array.from({ length: 8 }, (_, i) => 2 * i + 2).flatMap((r) =>
  Array.from({ length: 8 }, (_, j) => 2 * j + 2).map((c) => node(r, c))
);
const corners = layer.makeReplicate(new Given(node(1, 1), OFF), cornerNodes);

const walls = WALLS.map(([a, b]) => new Given(edgeNode(a, b), OFF));

// Row-scanning ray-crossing parity NFA for containment on rows 2..9:
// phase=0 reads the north vertical edge (flipping parity when OUTER), phase=1
// reads the cell below it and requires parity===1 whenever the cell is INNER.
// Accepts at row end with parity===0. Row 1 has no edges above it, so no cell
// in row 1 may be INNER.
const containmentSpec = NFA.encodeSpec({
  startState: { parity: 0, phase: 0 },
  transition: ({ parity, phase }, value) => {
    if (phase === 0) {
      return { parity: value === OUTER ? 1 - parity : parity, phase: 1 };
    }
    if (value === INNER && parity === 0) return undefined;
    return { parity, phase: 0 };
  },
  accept: ({ parity, phase }) => phase === 0 && parity === 0,
}, geometry);

const row1NoInner = Array.from({ length: 9 }, (_, i) =>
  new Given(node(1, 2 * i + 1), OFF, OUTER)
);

const containment = Array.from({ length: 8 }, (_, i) => i + 2).map((r) => {
  const scan = Array.from({ length: 9 }, (_, j) => [
    node(2 * r - 2, 2 * j + 1),
    node(2 * r - 1, 2 * j + 1),
  ]).flat();
  return new NFA(containmentSpec, 'containment', ...scan);
});

// Per-cell parity NFA on [cellNode, gridCell, outerParity, innerParity]:
// step 0 reads loop membership, step 1 reads the digit (flipped if mirrored),
// step 2 checks VP1 when OUTER, step 3 checks VP2 when INNER.
const makeParitySpec = (mirrored) => NFA.encodeSpec({
  startState: { step: 0, kind: 0, effParity: 0 },
  transition: ({ step, kind, effParity }, value) => {
    if (step === 0) return { step: 1, kind: value, effParity: 0 };
    if (step === 1) {
      if (kind === OFF) return { step: 2, kind, effParity: 0 };
      const isOdd = value % 2 === 1;
      const eff = isOdd !== mirrored ? ODD : EVEN;
      return { step: 2, kind, effParity: eff };
    }
    if (step === 2) {
      if (kind === OUTER && value !== effParity) return undefined;
      return { step: 3, kind, effParity: kind === INNER ? effParity : 0 };
    }
    if (step === 3) {
      if (kind === INNER && value !== effParity) return undefined;
      return { step: 4, kind: 0, effParity: 0 };
    }
    return undefined;
  },
  accept: ({ step }) => step === 4,
}, geometry);

const normalParitySpec = makeParitySpec(false);
const mirrorParitySpec = makeParitySpec(true);

const loopParities = graph.cells().map((cell) => {
  const spec = cell === MIRROR ? mirrorParitySpec : normalParitySpec;
  const label = cell === MIRROR ? 'mirror-parity' : 'loop-parity';
  return new NFA(spec, label, cellNode(cell), cell, outerParity, innerParity);
});

// Sensor NFA on [sensorCell, ...9 VL cell nodes in its 3x3 box]:
// target=0 before reading the sensor digit; counts non-OFF cells and accepts
// iff the count equals target.
const sensorSpec = NFA.encodeSpec({
  startState: { target: 0, count: 0 },
  transition: ({ target, count }, value) => {
    if (target === 0) return { target: value, count: 0 };
    const next = count + (value !== OFF ? 1 : 0);
    return next <= target ? { target, count: next } : undefined;
  },
  accept: ({ target, count }) => target > 0 && count === target,
}, geometry);

const sensors = SENSORS.map((cell) => {
  const { row, col } = parseCellId(cell);
  const boxNodes = [-1, 0, 1].flatMap((dr) =>
    [-1, 0, 1].map((dc) => cellNode(makeCellId(row + dr, col + dc)))
  );
  return new NFA(sensorSpec, 'sensor', cell, ...boxNodes);
});

const stationsOnLoop = STATIONS.map((cell) => new Given(cellNode(cell), OUTER, INNER));
const greaterThans = GREATER_THANS.map(([hi, lo]) => new GreaterThan(hi, lo));

return [
  new Shape('9x9'),
  loop,
  layer.makeReplicate(new Given(node(1, 1), OFF, OUTER, INNER)),
  parityVar,
  new Given(outerParity, ODD, EVEN),
  new Given(innerParity, ODD, EVEN),
  corners,
  ...walls,
  ...degrees,
  new ConnectedValues('VL', OUTER),
  new ConnectedValues('VL', INNER),
  ...row1NoInner,
  ...containment,
  ...loopParities,
  ...stationsOnLoop,
  new CountingCircles(...STATIONS),
  ...sensors,
  ...greaterThans,
];
