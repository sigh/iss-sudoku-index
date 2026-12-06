// Title: RAT RUN 4: Borderline
// Author: Marty Sears
// Video: https://www.youtube.com/watch?v=o7ssqYAt1UM
// Source: https://sudokupad.app/wv8l8x67dy

// Normal 9x9 sudoku rules apply (standard 3x3 boxes).
// Aim of experiment: find a simple orthogonal path through the maze from Finkz
// the rat (R2C8) to the cupcake (R5C5), visiting no cell more than once, never
// crossing itself, and never passing through thick maze walls.
// Blackcurrants: cells connected by a black dot have a 1:2 ratio (not all given).
// One-way doors: the path may traverse a purple arrow only in the direction it
// points, and every arrow points to the smaller of the two digits it sits between.
// Test constraint: the path is a valid Region Sum line (3x3 box borders divide
// the path into contiguous segments with equal sums).

const OFF = 1;
const FWD = 2;
const ON = 2;
const BACK = 3;
const OFF_SUM5 = 6;
const OFF_SUM9 = 9;

const START_CELL = 'R2C8';
const END_CELL = 'R5C5';

const shape = new Shape('9x9');
const graph = cellGraph('9x9');

// Expanded 17x17 path layer (VL): odd/odd nodes are grid cells (OFF/ON),
// odd/even and even/odd nodes are interior grid edges (OFF/FWD/BACK, where FWD
// is right or down and BACK is left or up), and even/even nodes are corners (OFF).
const layer = cellGraph('17x17~3~Raw').makeOverlay('VL');
const loop = layer.toVar('path');
const node = (row, col) => loop.cell(row, col);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return node(2 * row - 1, 2 * col - 1);
};
const edgeNode = (a, b) => {
  const pa = parseCellId(a);
  const pb = parseCellId(b);
  return node(pa.row + pb.row - 1, pa.col + pb.col - 1);
};

// Running Region Sum residues per cell: a segment lies inside one 3x3 box of
// distinct digits 1-9, so every segment sum is in 1..45 and is uniquely
// determined by its residues mod 5 (VA, encoded 1..5 with 6=OFF) and mod 9
// (VB, encoded 1..9 with 9 when OFF). VT1/VT2 hold the shared target residues.
const sum5Overlay = graph.makeOverlay('VA');
const sum9Overlay = graph.makeOverlay('VB');
const sum5Var = sum5Overlay.toVar('sum5');
const sum9Var = sum9Overlay.toVar('sum9');
const targetVar = new Var('T', 'target', 2);
const [TARGET_5, TARGET_9] = targetVar.cells();

// Drawn blue thick maze walls (49 interior cell borders).
const WALL_PAIRS = [
  // Horizontal walls (19)
  ['R1C2', 'R2C2'], ['R1C3', 'R2C3'], ['R1C5', 'R2C5'], ['R1C7', 'R2C7'],
  ['R2C1', 'R3C1'], ['R2C2', 'R3C2'], ['R2C3', 'R3C3'], ['R2C6', 'R3C6'],
  ['R2C7', 'R3C7'], ['R3C2', 'R4C2'], ['R3C6', 'R4C6'], ['R4C7', 'R5C7'],
  ['R5C4', 'R6C4'], ['R5C5', 'R6C5'], ['R7C3', 'R8C3'], ['R7C5', 'R8C5'],
  ['R7C6', 'R8C6'], ['R8C2', 'R9C2'], ['R8C8', 'R9C8'],
  // Vertical walls (30)
  ['R2C5', 'R2C6'], ['R2C8', 'R2C9'], ['R3C3', 'R3C4'], ['R3C4', 'R3C5'],
  ['R3C7', 'R3C8'], ['R4C1', 'R4C2'], ['R4C3', 'R4C4'], ['R4C4', 'R4C5'],
  ['R4C5', 'R4C6'], ['R4C8', 'R4C9'], ['R5C2', 'R5C3'], ['R5C4', 'R5C5'],
  ['R5C5', 'R5C6'], ['R5C7', 'R5C8'], ['R6C1', 'R6C2'], ['R6C2', 'R6C3'],
  ['R6C3', 'R6C4'], ['R6C5', 'R6C6'], ['R6C6', 'R6C7'], ['R6C7', 'R6C8'],
  ['R6C8', 'R6C9'], ['R7C4', 'R7C5'], ['R7C7', 'R7C8'], ['R7C8', 'R7C9'],
  ['R8C1', 'R8C2'], ['R8C3', 'R8C4'], ['R8C5', 'R8C6'], ['R8C8', 'R8C9'],
  ['R9C4', 'R9C5'], ['R9C6', 'R9C7'],
];

// Drawn blackcurrant edge dots (5 pairs).
const BLACKCURRANTS = [
  ['R3C1', 'R3C2'],
  ['R2C5', 'R3C5'],
  ['R5C2', 'R6C2'],
  ['R7C2', 'R7C3'],
  ['R7C9', 'R8C9'],
];

// Drawn purple one-way arrows (7 directed pairs [greater/from, smaller/to]).
const ONE_WAY_DOORS = [
  ['R2C1', 'R2C2'],
  ['R3C3', 'R4C3'],
  ['R4C7', 'R4C8'],
  ['R5C8', 'R5C9'],
  ['R7C6', 'R7C7'],
  ['R9C8', 'R9C7'],
  ['R9C9', 'R9C8'],
];

const edgeKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const wallSet = new Set(WALL_PAIRS.map(([a, b]) => edgeKey(a, b)));

const doorDirMap = new Map(ONE_WAY_DOORS.map(([from, to]) => {
  const pf = parseCellId(from);
  const pt = parseCellId(to);
  const dir = (pt.row > pf.row || pt.col > pf.col) ? FWD : BACK;
  return [edgeKey(from, to), dir];
}));

const boxOf = (cell) => {
  const { row, col } = parseCellId(cell);
  return Math.floor((row - 1) / 3) * 3 + Math.floor((col - 1) / 3);
};

// Enumerate all canonical interior edges [u, v] with u left of or above v.
const allEdges = graph.cells().flatMap(u => {
  const pu = parseCellId(u);
  const out = [];
  if (pu.col < 9) out.push([u, makeCellId(pu.row, pu.col + 1)]);
  if (pu.row < 9) out.push([u, makeCellId(pu.row + 1, pu.col)]);
  return out;
});

const legalEdges = allEdges.filter(([u, v]) => !wallSet.has(edgeKey(u, v)));
const sameBoxEdges = legalEdges.filter(([u, v]) => boxOf(u) === boxOf(v));
const crossBoxEdges = legalEdges.filter(([u, v]) => boxOf(u) !== boxOf(v));

// VL domains: stamp the base {OFF, FWD, BACK} domain across the whole 17x17
// layer, then narrow corners/walls to OFF, cell nodes to {OFF, ON}, endpoints
// to ON, and one-way doors to {OFF, arrow direction}.
const replicateVL = (cells, ...values) => (
  cells.length === 1
    ? [new Given(cells[0], ...values)]
    : [new Replicate(
      [new Given(cells[0], ...values)],
      Replicate.encodeTargetCells(cells, cells[0], layer),
      cells[0],
    )]
);

const cornerNodes = Array.from({ length: 8 }, (_, r) =>
  Array.from({ length: 8 }, (__, c) => node(2 * r + 2, 2 * c + 2)),
).flat();
const wallNodes = WALL_PAIRS.map(([a, b]) => edgeNode(a, b));
const offNodes = [...cornerNodes, ...wallNodes];

const fwdDoorNodes = [];
const backDoorNodes = [];
for (const [u, v] of legalEdges) {
  const doorDir = doorDirMap.get(edgeKey(u, v));
  if (doorDir === FWD) fwdDoorNodes.push(edgeNode(u, v));
  else if (doorDir === BACK) backDoorNodes.push(edgeNode(u, v));
}

const vlDomainGivens = [
  layer.makeReplicate(new Given(node(1, 1), OFF, FWD, BACK)),
  ...replicateVL(offNodes, OFF),
  new Given(cellNode(START_CELL), ON),
  new Given(cellNode(END_CELL), ON),
  ...fwdDoorNodes.map(c => new Given(c, OFF, FWD)),
  ...backDoorNodes.map(c => new Given(c, OFF, BACK)),
];

// Per-cell directed degree NFA (multiSegment: segment 0 is [cellNode, ...left/up
// legal edges] where FWD=in and BACK=out; optional segment 1 is right/down legal
// edges where FWD=out and BACK=in). State tracks phase ('cell'/'in'/'out'),
// whether cell is on-route, and accumulated in/out counts (capped at 1).
const makeDegreeSpec = (kind) => NFA.encodeSpec({
  startState: { phase: 'cell', on: 0, inDeg: 0, outDeg: 0 },
  transition: ({ phase, on, inDeg, outDeg }, v) => {
    if (v === SEGMENT_BREAK) {
      return phase === 'in' ? { phase: 'out', on, inDeg, outDeg } : undefined;
    }
    if (phase === 'cell') {
      if (v !== OFF && v !== ON) return undefined;
      if (kind !== 'internal' && v !== ON) return undefined;
      return { phase: 'in', on: v === ON ? 1 : 0, inDeg: 0, outDeg: 0 };
    }
    if (v !== OFF && v !== FWD && v !== BACK) return undefined;
    let nextIn = inDeg;
    let nextOut = outDeg;
    if (v !== OFF) {
      const isIncoming = (phase === 'in') ? (v === FWD) : (v === BACK);
      if (isIncoming) nextIn += 1;
      else nextOut += 1;
    }
    const maxIn = kind === 'start' ? 0 : on;
    const maxOut = kind === 'end' ? 0 : on;
    if (nextIn > maxIn || nextOut > maxOut) return undefined;
    return { phase, on, inDeg: nextIn, outDeg: nextOut };
  },
  accept: ({ phase, on, inDeg, outDeg }) => {
    if (phase !== 'in' && phase !== 'out') return false;
    if (kind === 'start') return inDeg === 0 && outDeg === 1;
    if (kind === 'end') return inDeg === 1 && outDeg === 0;
    return inDeg === on && outDeg === on;
  },
}, shape, { multiSegment: true });

const startDegreeSpec = makeDegreeSpec('start');
const endDegreeSpec = makeDegreeSpec('end');
const internalDegreeSpec = makeDegreeSpec('internal');

// For a dead-end cell with only one legal incident edge, a 2-cell Pair states
// the exact degree rule without a 2-cell NFA.
const singleInEndKey = Pair.fnToKey((cellFlag, e) => cellFlag === ON && e === FWD, shape);
const singleOutEndKey = Pair.fnToKey((cellFlag, e) => cellFlag === ON && e === BACK, shape);
const singleInStartKey = Pair.fnToKey((cellFlag, e) => cellFlag === ON && e === BACK, shape);
const singleOutStartKey = Pair.fnToKey((cellFlag, e) => cellFlag === ON && e === FWD, shape);
const singleDeadInternalKey = Pair.fnToKey((cellFlag, e) => cellFlag === OFF && e === OFF, shape);

const degreeConstraints = graph.cells().map(cell => {
  const { row, col } = parseCellId(cell);
  const inFwd = [];
  const outFwd = [];
  if (col > 1) {
    const left = makeCellId(row, col - 1);
    if (!wallSet.has(edgeKey(left, cell))) inFwd.push(edgeNode(left, cell));
  }
  if (row > 1) {
    const up = makeCellId(row - 1, col);
    if (!wallSet.has(edgeKey(up, cell))) inFwd.push(edgeNode(up, cell));
  }
  if (col < 9) {
    const right = makeCellId(row, col + 1);
    if (!wallSet.has(edgeKey(cell, right))) outFwd.push(edgeNode(cell, right));
  }
  if (row < 9) {
    const down = makeCellId(row + 1, col);
    if (!wallSet.has(edgeKey(cell, down))) outFwd.push(edgeNode(cell, down));
  }
  if (inFwd.length + outFwd.length === 1) {
    const onlyEdge = inFwd.length === 1 ? inFwd[0] : outFwd[0];
    const isInFwd = inFwd.length === 1;
    const key = cell === START_CELL
      ? (isInFwd ? singleInStartKey : singleOutStartKey)
      : (cell === END_CELL
        ? (isInFwd ? singleInEndKey : singleOutEndKey)
        : singleDeadInternalKey);
    return new Pair(key, 'path-degree', cellNode(cell), onlyEdge);
  }
  const spec = cell === START_CELL
    ? startDegreeSpec
    : (cell === END_CELL ? endDegreeSpec : internalDegreeSpec);
  const seg0 = [cellNode(cell), ...inFwd];
  return outFwd.length > 0
    ? new NFA(spec, 'path-degree', seg0, outFwd)
    : new NFA(spec, 'path-degree', seg0);
});

// Off-route cells pin VA to OFF_SUM5 (6) and VB to OFF_SUM9 (9) so running-sum
// overlays have no free state off the path; also restricts cell nodes to OFF/ON.
const sum5OffKey = Pair.fnToKey(
  (flag, s5) => (flag === OFF && s5 === OFF_SUM5) || (flag === ON && s5 < OFF_SUM5),
  shape,
);
const sum9OffKey = Pair.fnToKey(
  (flag, s9) => (flag === OFF && s9 === OFF_SUM9) || flag === ON,
  shape,
);
const sumOffConstraints = graph.cells().flatMap(cell => [
  new Pair(sum5OffKey, 'sum5-off', cellNode(cell), sum5Overlay.at(cell)),
  new Pair(sum9OffKey, 'sum9-off', cellNode(cell), sum9Overlay.at(cell)),
]);

// Start cell begins its segment with its own digit residue; end cell closes its
// segment at the shared target residues.
const startSum5Key = Pair.fnToKey(
  (digit, s5) => ((digit - 1) % 5) + 1 === s5,
  shape,
);
const endpointSumConstraints = [
  new Pair(startSum5Key, 'start-sum5', START_CELL, sum5Overlay.at(START_CELL)),
  new SameValues(2, START_CELL, sum9Overlay.at(START_CELL)),
  new SameValues(2, sum5Overlay.at(END_CELL), TARGET_5),
  new SameValues(2, sum9Overlay.at(END_CELL), TARGET_9),
];

// Same-box step NFA over [edgeNode, sumU, sumV, digitU, digitV]: if the edge is
// OFF, transition to self-looping accepting sink 'unused'; if FWD (u->v), check
// sumV == sumU + digitV (mod M); if BACK (v->u), check sumU == sumV + digitU (mod M).
const makeSameBoxSpec = (mod) => NFA.encodeSpec({
  startState: { phase: 'edge', dir: 0, val: 0 },
  transition: ({ phase, dir, val }, v) => {
    if (phase === 'unused') return { phase: 'unused', dir: 0, val: 0 };
    if (phase === 'edge') {
      if (v === OFF) return { phase: 'unused', dir: 0, val: 0 };
      if (v === FWD) return { phase: 'sumU', dir: 1, val: 0 };
      if (v === BACK) return { phase: 'sumU', dir: 2, val: 0 };
      return undefined;
    }
    if (phase === 'sumU') {
      if (v > mod) return undefined;
      return { phase: 'sumV', dir, val: v };
    }
    if (phase === 'sumV') {
      if (v > mod) return undefined;
      const req = dir === 1
        ? ((v - val + mod - 1) % mod) + 1
        : ((val - v + mod - 1) % mod) + 1;
      return { phase: 'digitU', dir, val: req };
    }
    if (phase === 'digitU') {
      if (dir === 1) return { phase: 'digitV', dir: 1, val };
      if (((v - 1) % mod) + 1 !== val) return undefined;
      return { phase: 'digitV', dir: 2, val: 0 };
    }
    if (phase === 'digitV') {
      if (dir === 2) return { phase: 'done', dir: 0, val: 0 };
      if (((v - 1) % mod) + 1 !== val) return undefined;
      return { phase: 'done', dir: 0, val: 0 };
    }
    return undefined;
  },
  accept: ({ phase }) => phase === 'done' || phase === 'unused',
}, shape);

// Cross-box segment-end NFA over [edgeNode, target, sumU, sumV]: if used, the
// leaving endpoint's running residue must equal the shared target residue.
const makeCrossBoxEndSpec = (mod) => NFA.encodeSpec({
  startState: { phase: 'edge', dir: 0, val: 0 },
  transition: ({ phase, dir, val }, v) => {
    if (phase === 'unused') return { phase: 'unused', dir: 0, val: 0 };
    if (phase === 'edge') {
      if (v === OFF) return { phase: 'unused', dir: 0, val: 0 };
      if (v === FWD) return { phase: 'target', dir: 1, val: 0 };
      if (v === BACK) return { phase: 'target', dir: 2, val: 0 };
      return undefined;
    }
    if (phase === 'target') {
      if (v > mod) return undefined;
      return { phase: 'sumU', dir, val: v };
    }
    if (phase === 'sumU') {
      if (dir === 1) {
        if (v !== val) return undefined;
        return { phase: 'sumV', dir: 1, val: 0 };
      }
      return { phase: 'sumV', dir: 2, val };
    }
    if (phase === 'sumV') {
      if (dir === 2 && v !== val) return undefined;
      return { phase: 'done', dir: 0, val: 0 };
    }
    return undefined;
  },
  accept: ({ phase }) => phase === 'done' || phase === 'unused',
}, shape);

// Cross-box segment-start NFA over [edgeNode, sumU, digitU, sumV, digitV]: if
// used, the entered cell resets its running residue to its own digit mod M.
const makeCrossBoxStartSpec = (mod) => NFA.encodeSpec({
  startState: { phase: 'edge', dir: 0, val: 0 },
  transition: ({ phase, dir, val }, v) => {
    if (phase === 'unused') return { phase: 'unused', dir: 0, val: 0 };
    if (phase === 'edge') {
      if (v === OFF) return { phase: 'unused', dir: 0, val: 0 };
      if (v === FWD) return { phase: 'sumU', dir: 1, val: 0 };
      if (v === BACK) return { phase: 'sumU', dir: 2, val: 0 };
      return undefined;
    }
    if (phase === 'sumU') {
      if (dir === 1) return { phase: 'digitU', dir: 1, val: 0 };
      if (v > mod) return undefined;
      return { phase: 'digitU', dir: 2, val: v };
    }
    if (phase === 'digitU') {
      if (dir === 1) return { phase: 'sumV', dir: 1, val: 0 };
      if (((v - 1) % mod) + 1 !== val) return undefined;
      return { phase: 'sumV', dir: 2, val: 0 };
    }
    if (phase === 'sumV') {
      if (dir === 2) return { phase: 'digitV', dir: 2, val: 0 };
      if (v > mod) return undefined;
      return { phase: 'digitV', dir: 1, val: v };
    }
    if (phase === 'digitV') {
      if (dir === 1 && ((v - 1) % mod) + 1 !== val) return undefined;
      return { phase: 'done', dir: 0, val: 0 };
    }
    return undefined;
  },
  accept: ({ phase }) => phase === 'done' || phase === 'unused',
}, shape);

const sameBox5Spec = makeSameBoxSpec(5);
const sameBox9Spec = makeSameBoxSpec(9);
const crossEnd5Spec = makeCrossBoxEndSpec(5);
const crossEnd9Spec = makeCrossBoxEndSpec(9);
const crossStart5Spec = makeCrossBoxStartSpec(5);
const crossStart9Spec = makeCrossBoxStartSpec(9);

const sameBoxConstraints = sameBoxEdges.flatMap(([u, v]) => {
  const e = edgeNode(u, v);
  return [
    new NFA(sameBox5Spec, 'rsum5-step', e, sum5Overlay.at(u), sum5Overlay.at(v), u, v),
    new NFA(sameBox9Spec, 'rsum9-step', e, sum9Overlay.at(u), sum9Overlay.at(v), u, v),
  ];
});

const crossBoxConstraints = crossBoxEdges.flatMap(([u, v]) => {
  const e = edgeNode(u, v);
  return [
    new NFA(crossEnd5Spec, 'rsum5-end', e, TARGET_5, sum5Overlay.at(u), sum5Overlay.at(v)),
    new NFA(crossEnd9Spec, 'rsum9-end', e, TARGET_9, sum9Overlay.at(u), sum9Overlay.at(v)),
    new NFA(crossStart5Spec, 'rsum5-start', e, sum5Overlay.at(u), u, sum5Overlay.at(v), v),
    new NFA(crossStart9Spec, 'rsum9-start', e, sum9Overlay.at(u), u, sum9Overlay.at(v), v),
  ];
});

const blackcurrantConstraints = BLACKCURRANTS.map(([a, b]) => new BlackDot(a, b));
const doorDigitConstraints = ONE_WAY_DOORS.map(([from, to]) => new GreaterThan(from, to));

return [
  shape,
  loop,
  sum5Var,
  sum9Var,
  targetVar,
  sum5Overlay.makeReplicate(new Given(sum5Overlay.at('R1C1'), 1, 2, 3, 4, 5, OFF_SUM5)),
  new Given(TARGET_5, 1, 2, 3, 4, 5),
  ...vlDomainGivens,
  ...degreeConstraints,
  new ConnectedValues('VL', [FWD, BACK]),
  ...sumOffConstraints,
  ...endpointSumConstraints,
  ...sameBoxConstraints,
  ...crossBoxConstraints,
  ...blackcurrantConstraints,
  ...doorDigitConstraints,
];
