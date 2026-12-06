// Title: Highway to the Danger Zone
// Author: Jay Dyer
// Video: https://www.youtube.com/watch?v=nxu6b4Pts3o
// Source: https://app.crackingthecryptic.com/sudoku/b3QH7jB4FJ

// Rules encoded (nothing omitted):
// 1. Normal 9x9 sudoku (digits 1-9 in each row, column, and 3x3 box).
// 2. Partition the grid into 17 orthogonally connected killer cages, each
//    containing exactly one clue cell (in any position), with no repeated
//    digits and digit sum satisfying its clue (=, <, or >); single-cell cages
//    are allowed.
// 3. Draw a single orthogonal cell-centre loop with no branches or crossings
//    (self-touching allowed) that visits each cage exactly once.
// 4. For any two orthogonally adjacent cells in different cages, at least one
//    is visited by the loop.
// 5. Each clued cell's digit equals the number of loop-visited cells in its
//    cage.

// Shape widened to 10 values so the 17 cage labels split cleanly across two
// 9x9 overlays VA (labels 1..9, 10=other) and VB (labels 1..8, 10=other).
const shape = new Shape('9x9', 10);
const graph = cellGraph(shape);
const cells = graph.cells();

const OTHER = 10;
const OFF = 1;
const ON = 2;

const va = graph.makeOverlay('VA');
const vb = graph.makeOverlay('VB');

// Expanded 17x17 loop overlay (sloopoku pattern): odd-odd nodes are board
// cells, odd-even and even-odd nodes are orthogonal edges, even-even nodes
// are corners pinned OFF. ConnectedValues on ON proves a single cycle even
// when the loop touches itself orthogonally.
const loopLayer = cellGraph('17x17~2~Raw').makeOverlay('VL');
const loopVar = loopLayer.toVar('loop');
const loopNode = (r, c) => loopVar.cell(r, c);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return loopNode(2 * row - 1, 2 * col - 1);
};
const edgeNode = (u, v) => {
  const pu = parseCellId(u);
  const pv = parseCellId(v);
  return loopNode(pu.row + pv.row - 1, pu.col + pv.col - 1);
};

// All 17 single-cell cage clues from the puzzle grid, split into 9 on VA
// (labels 1..9) and 8 on VB (labels 1..8).
const CAGES = [
  { cell: 'R1C2', op: '=', target: 44, layer: va, label: 1 },
  { cell: 'R1C6', op: '=', target: 16, layer: va, label: 2 },
  { cell: 'R2C1', op: '=', target: 44, layer: va, label: 3 },
  { cell: 'R2C4', op: '>', target: 11, layer: va, label: 4 },
  { cell: 'R3C4', op: '=', target: 36, layer: va, label: 5 },
  { cell: 'R3C5', op: '>', target: 16, layer: va, label: 6 },
  { cell: 'R3C9', op: '=', target: 19, layer: va, label: 7 },
  { cell: 'R4C1', op: '=', target: 18, layer: va, label: 8 },
  { cell: 'R4C2', op: '<', target: 6, layer: va, label: 9 },
  { cell: 'R4C7', op: '>', target: 1, layer: vb, label: 1 },
  { cell: 'R6C5', op: '=', target: 19, layer: vb, label: 2 },
  { cell: 'R7C2', op: '>', target: 28, layer: vb, label: 3 },
  { cell: 'R8C6', op: '<', target: 10, layer: vb, label: 4 },
  { cell: 'R8C9', op: '>', target: 0, layer: vb, label: 5 },
  { cell: 'R9C1', op: '>', target: 17, layer: vb, label: 6 },
  { cell: 'R9C2', op: '=', target: 3, layer: vb, label: 7 },
  { cell: 'R9C5', op: '<', target: 45, layer: vb, label: 8 },
];

const edges = cells.flatMap(u =>
  [graph.step(u, 0, 1), graph.step(u, 1, 0)]
    .filter(Boolean)
    .map(v => [u, v])
);

// Each cell belongs to exactly one of the 17 cages: either VA holds 1..9 and
// VB holds OTHER, or VA holds OTHER and VB holds 1..8.
const splitKey = Pair.fnToKey(
  (a, b) => (a === OTHER) !== (b === OTHER) && b !== 9,
  shape,
);
const partitionExclusivity = cells.map(c =>
  new Pair(splitKey, 'cage-split', va.at(c), vb.at(c))
);

const cageAnchors = CAGES.map(({ cell, layer, label }) =>
  new Given(layer.at(cell), label)
);

const cageConnectivity = CAGES.map(({ layer, label }) =>
  new ConnectedValues(layer === va ? 'VA' : 'VB', label)
);

// Distinct digits within each cage: 3-digit chunk NFAs over interleaved
// [layer(c), digit(c)]. States track phase ('label'|'in'|'out') and a 3-bit
// seen mask (24 states each).
const DIGIT_CHUNKS = [[1, 2, 3], [4, 5, 6], [7, 8, 9]];
const noRepeatSpecCache = new Map();
const getNoRepeatSpec = (label, chunkIdx) => {
  const key = `${label}:${chunkIdx}`;
  if (!noRepeatSpecCache.has(key)) {
    const chunk = DIGIT_CHUNKS[chunkIdx];
    noRepeatSpecCache.set(key, NFA.encodeSpec({
      startState: { phase: 'label', mask: 0 },
      transition: ({ phase, mask }, value) => {
        if (phase === 'label') {
          return { phase: value === label ? 'in' : 'out', mask };
        }
        if (value > 9) return undefined;
        if (phase === 'out') return { phase: 'label', mask };
        const idx = chunk.indexOf(value);
        if (idx < 0) return { phase: 'label', mask };
        const bit = 1 << idx;
        if (mask & bit) return undefined;
        return { phase: 'label', mask: mask | bit };
      },
      accept: ({ phase }) => phase === 'label',
    }, shape));
  }
  return noRepeatSpecCache.get(key);
};

const cageLabelDigitSeq = (layer) => cells.flatMap(c => [layer.at(c), c]);
const vaDigitSeq = cageLabelDigitSeq(va);
const vbDigitSeq = cageLabelDigitSeq(vb);

const cageNoRepeats = CAGES.flatMap(({ layer, label }) => {
  const seq = layer === va ? vaDigitSeq : vbDigitSeq;
  return DIGIT_CHUNKS.map((_, chunkIdx) =>
    new NFA(getNoRepeatSpec(label, chunkIdx), 'cage-distinct', ...seq)
  );
});

// Cage sum NFA over interleaved [layer(c), digit(c)]. States track phase
// ('label'|'in'|'out') and running sum, rejecting on overflow for '=' and '<'
// and clamping at target + 1 for '>'.
const makeSumSpec = (label, op, target) => NFA.encodeSpec({
  startState: { phase: 'label', sum: 0 },
  transition: ({ phase, sum }, value) => {
    if (phase === 'label') {
      return { phase: value === label ? 'in' : 'out', sum };
    }
    if (value > 9) return undefined;
    if (phase === 'out') return { phase: 'label', sum };
    const next = sum + value;
    if (op === '=') return next <= target ? { phase: 'label', sum: next } : undefined;
    if (op === '<') return next < target ? { phase: 'label', sum: next } : undefined;
    return { phase: 'label', sum: Math.min(next, target + 1) };
  },
  accept: ({ phase, sum }) => {
    if (phase !== 'label') return false;
    if (op === '=') return sum === target;
    if (op === '<') return sum > 0 && sum < target;
    return sum > target;
  },
}, shape);

const cageSums = CAGES.map(({ layer, label, op, target }) =>
  new NFA(
    makeSumSpec(label, op, target),
    `cage-sum-${op}${target}`,
    ...(layer === va ? vaDigitSeq : vbDigitSeq),
  )
);

// Loop local degree: cell node ON uses exactly 2 incident edges; OFF uses 0.
const degreeSpec = NFA.encodeSpec({
  startState: { on: null, used: 0 },
  transition: ({ on, used }, value) => {
    if (value !== OFF && value !== ON) return undefined;
    if (on === null) return { on: value === ON, used };
    const next = used + (value === ON ? 1 : 0);
    return next <= (on ? 2 : 0) ? { on, used: next } : undefined;
  },
  accept: ({ on, used }) => on !== null && used === (on ? 2 : 0),
}, shape);

const loopDegrees = cells.map(c => {
  const vertex = cellNode(c);
  return new NFA(degreeSpec, 'loop-degree', vertex, ...loopLayer.neighbours(vertex));
});

const cornerCells = Array.from({ length: 8 }, (_, r) =>
  Array.from({ length: 8 }, (_, c) => loopNode(2 * r + 2, 2 * c + 2))
).flat();
const loopCorners = new Replicate(
  [new Given(cornerCells[0], OFF)],
  Replicate.encodeTargetCells(cornerCells, cornerCells[0], loopLayer),
  cornerCells[0],
);

// Adjacent cells in different cages: at least one must be on the loop.
const borderVisited = edges.map(([u, v]) =>
  new Or([
    new Given(cellNode(u), ON),
    new Given(cellNode(v), ON),
    new And([
      new SameValues(2, va.at(u), va.at(v)),
      new SameValues(2, vb.at(u), vb.at(v)),
    ]),
  ])
);

// Clue cell digit equals the count of loop-visited cells in its cage.
// NFA reads clueCell first (target in 1..9), then interleaved [layer(c),
// cellNode(c)], counting ON cells belonging to the cage (163 states).
const visitCountSpecCache = new Map();
const getVisitCountSpec = (label) => {
  if (!visitCountSpecCache.has(label)) {
    visitCountSpecCache.set(label, NFA.encodeSpec({
      startState: { phase: 'target', target: 0, count: 0 },
      transition: ({ phase, target, count }, value) => {
        if (phase === 'target') {
          return value <= 9 ? { phase: 'label', target: value, count: 0 } : undefined;
        }
        if (phase === 'label') {
          return { phase: value === label ? 'in' : 'out', target, count };
        }
        if (value !== OFF && value !== ON) return undefined;
        if (phase === 'out') return { phase: 'label', target, count };
        const next = count + (value === ON ? 1 : 0);
        return next <= target ? { phase: 'label', target, count: next } : undefined;
      },
      accept: ({ phase, target, count }) => phase === 'label' && count === target,
    }, shape));
  }
  return visitCountSpecCache.get(label);
};

const vaLoopSeq = cells.flatMap(c => [va.at(c), cellNode(c)]);
const vbLoopSeq = cells.flatMap(c => [vb.at(c), cellNode(c)]);

const cageVisitCounts = CAGES.map(({ cell, layer, label }) =>
  new NFA(
    getVisitCountSpec(label),
    'cage-visit-count',
    cell,
    ...(layer === va ? vaLoopSeq : vbLoopSeq),
  )
);

// Single visit per cage: since VL is a single cycle and every cage has at least
// one visited cell (clue digit >= 1), visiting cage k exactly once is
// equivalent to having exactly 2 used loop edges crossing cage k's boundary.
// NFA scans [edgeNode(u,v), layer(u), layer(v)] across all 144 grid edges,
// tracking crossings in 0..2 (18 states).
const singleVisitSpecCache = new Map();
const getSingleVisitSpec = (label) => {
  if (!singleVisitSpecCache.has(label)) {
    singleVisitSpecCache.set(label, NFA.encodeSpec({
      startState: { phase: 'edge', crossings: 0 },
      transition: ({ phase, crossings }, value) => {
        if (phase === 'edge') {
          if (value === OFF) return { phase: 'skip1', crossings };
          if (value === ON) return { phase: 'readU', crossings };
          return undefined;
        }
        if (phase === 'skip1') return { phase: 'skip2', crossings };
        if (phase === 'skip2') return { phase: 'edge', crossings };
        if (phase === 'readU') {
          return { phase: value === label ? 'uIn' : 'uOut', crossings };
        }
        const crosses = (phase === 'uIn') !== (value === label);
        const next = crossings + (crosses ? 1 : 0);
        return next <= 2 ? { phase: 'edge', crossings: next } : undefined;
      },
      accept: ({ phase, crossings }) => phase === 'edge' && crossings === 2,
    }, shape));
  }
  return singleVisitSpecCache.get(label);
};

const vaEdgeSeq = edges.flatMap(([u, v]) => [edgeNode(u, v), va.at(u), va.at(v)]);
const vbEdgeSeq = edges.flatMap(([u, v]) => [edgeNode(u, v), vb.at(u), vb.at(v)]);

const cageSingleVisits = CAGES.map(({ layer, label }) =>
  new NFA(
    getSingleVisitSpec(label),
    'cage-single-visit',
    ...(layer === va ? vaEdgeSeq : vbEdgeSeq),
  )
);

return [
  shape,
  graph.makeReplicate(new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9)),
  va.toVar('cages-a'),
  vb.toVar('cages-b'),
  vb.makeReplicate(new Given(vb.at('R1C1'), 1, 2, 3, 4, 5, 6, 7, 8, OTHER)),
  loopVar,
  loopLayer.makeReplicate(new Given(loopNode(1, 1), OFF, ON)),
  ...partitionExclusivity,
  ...cageAnchors,
  ...cageConnectivity,
  ...cageNoRepeats,
  ...cageSums,
  ...loopDegrees,
  loopCorners,
  new ConnectedValues('VL', ON),
  ...borderVisited,
  ...cageVisitCounts,
  ...cageSingleVisits,
];
