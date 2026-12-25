// Title: Hobbyhorse
// Author: Nicolas Duhail
// Video: https://www.youtube.com/watch?v=hGwIePR2q-k
// Source: https://sudokupad.app/z38tjat3lm

// Rules:
// - Normal 9x9 sudoku rules apply (digits 1-9 in each row, column, and 3x3 box).
// - Draw a one-cell-wide loop of orthogonally connected cells. It cannot enter
//   any cage and must visit every other cell of the grid.
// - Box borders divide the loop into segments with the same sum.
// - Two orthogonally adjacent digits inside a cage cannot be consecutive.
//   Digits may repeat inside a cage (subject to normal sudoku rules).
// Omissions: none.

const OFF = 0;
const ON = 1;

// Widened to 0-9 so loop flags use 0/1 and masked segment digits use 0 when excluded.
const shape = new Shape('9x9', '0-9');
const graph = cellGraph(shape);
const gridCells = graph.cells();
const boxes = graph.boxes();
const boxOf = new Map();
boxes.forEach((cells, b) => cells.forEach(cell => boxOf.set(cell, b)));

// Drawn givens from the puzzle grid.
const givens = [
  new Given('R2C1', 5),
  new Given('R4C5', 9),
  new Given('R5C7', 7),
];

// Drawn cages (all without totals) from the puzzle grid.
const cages = [
  ['R9C9'],
  ['R8C1', 'R9C1'],
  ['R6C4', 'R7C4'],
  ['R6C7', 'R6C8', 'R7C6', 'R7C7', 'R7C8', 'R8C6', 'R8C7'],
  ['R2C2', 'R2C3', 'R3C2', 'R3C3', 'R4C2', 'R4C3', 'R4C4'],
  ['R3C6'],
  ['R2C8'],
];

const cageSet = new Set(cages.flat());
const loopCells = gridCells.filter(cell => !cageSet.has(cell));
const loopSet = new Set(loopCells);

// 17x17 expanded cell+edge layer (odd/odd = grid cells, odd/even & even/odd =
// edges, even/even = corners). Because the loop may run alongside itself,
// degree-2 + connectivity on this layer proves a single simple cycle on all
// 60 non-cage cells with no orientation symmetry.
const loopLayer = cellGraph('17x17~2~Raw').makeOverlay('VL');
const loopVar = loopLayer.toVar('loop');
const node = (row, col) => loopVar.cell(row, col);
const edgeNode = (a, b) => {
  const p = parseCellId(a);
  const q = parseCellId(b);
  return node(p.row + q.row - 1, p.col + q.col - 1);
};

// Domain pins on every node of the 17x17 layer: all nodes start OFF/ON, then
// loop cells are pinned ON and corners plus cage cells/edges are pinned OFF.
const onNodes = [];
const offNodes = [];
for (let row = 1; row <= 17; row++) {
  for (let col = 1; col <= 17; col++) {
    const rOdd = row % 2 === 1;
    const cOdd = col % 2 === 1;
    const id = node(row, col);
    if (rOdd && cOdd) {
      const cell = makeCellId((row + 1) / 2, (col + 1) / 2);
      (loopSet.has(cell) ? onNodes : offNodes).push(id);
    } else if (!rOdd && !cOdd) {
      offNodes.push(id);
    } else if (rOdd && !cOdd) {
      const a = makeCellId((row + 1) / 2, col / 2);
      const b = makeCellId((row + 1) / 2, col / 2 + 1);
      if (!(loopSet.has(a) && loopSet.has(b))) offNodes.push(id);
    } else {
      const a = makeCellId(row / 2, (col + 1) / 2);
      const b = makeCellId(row / 2 + 1, (col + 1) / 2);
      if (!(loopSet.has(a) && loopSet.has(b))) offNodes.push(id);
    }
  }
}
const stamp = (cells, ...values) => new Replicate(
  [new Given(cells[0], ...values)],
  Replicate.encodeTargetCells(cells, cells[0], loopLayer),
  cells[0],
);
const loopDomains = [
  loopLayer.makeReplicate(new Given(node(1, 1), OFF, ON)),
  stamp(onNodes, ON),
  stamp(offNodes, OFF),
];

// Each loop cell uses exactly 2 of its loop-neighbor edge nodes.
const loopDegrees = loopCells.map(cell => {
  const edges = graph.neighbours(cell)
    .filter(nbr => loopSet.has(nbr))
    .map(nbr => edgeNode(cell, nbr));
  return new Sum(2, ...edges);
});

// Per-box loop segments: every segment inside a box is a vertex-disjoint path
// using 2 distinct box-border edges, so a box with E available border edges
// holds at most floor(E / 2) segments. Box 1 has E = 2 (1 segment), which
// serves as the reference sum T for all other segments.
const boxInfo = boxes.map((cells, b) => {
  const inBox = cells.filter(cell => loopSet.has(cell));
  const inBoxSet = new Set(inBox);
  const internalEdges = inBox.flatMap(cell => [[0, 1], [1, 0]]
    .map(([dr, dc]) => graph.step(cell, dr, dc))
    .filter(nbr => nbr && inBoxSet.has(nbr))
    .map(nbr => [cell, nbr, edgeNode(cell, nbr)]));
  const borderEdges = inBox.flatMap(cell => graph.neighbours(cell)
    .filter(nbr => loopSet.has(nbr) && boxOf.get(nbr) !== b)
    .map(nbr => [cell, edgeNode(cell, nbr)]));
  return {
    box: b,
    cells: inBox,
    internalEdges,
    borderEdges,
    maxSegs: Math.floor(borderEdges.length / 2),
  };
});

if (boxInfo[0].maxSegs !== 1) {
  throw new Error('Expected Box 1 to have exactly 1 loop segment.');
}

// Allocate segment labels VS (for boxes with maxSegs >= 2) and masked digits
// VM (maxSegs - 1 layers per box; the last segment sum is box sum minus the
// preceding masked sums).
const segCellsNeeded = boxInfo.reduce((acc, info) => acc + (info.maxSegs >= 2 ? info.cells.length : 0), 0);
const maskCellsNeeded = boxInfo.reduce((acc, info) => acc + (info.maxSegs >= 2 ? info.cells.length * (info.maxSegs - 1) : 0), 0);
const segVar = new Var('S', 'box segment labels', segCellsNeeded);
const maskVar = new Var('M', 'masked segment digits', maskCellsNeeded);

let segIdx = 0;
let maskIdx = 0;
const labelOf = new Map();
const masksOf = boxInfo.map(() => []);
for (const info of boxInfo) {
  if (info.maxSegs < 2) continue;
  for (const cell of info.cells) {
    segIdx += 1;
    labelOf.set(cell, segVar.cell(segIdx));
  }
  for (let s = 1; s < info.maxSegs; s++) {
    const layer = new Map();
    for (const cell of info.cells) {
      maskIdx += 1;
      layer.set(cell, maskVar.cell(maskIdx));
    }
    masksOf[info.box].push(layer);
  }
}

// Reads [label(u), label(v)] after [edge(u, v)]: when edge is ON, labels match.
const sameLabelIfEdgeOnSpec = NFA.encodeSpec({
  startState: { phase: 'edge' },
  transition: (state, v) => {
    if (state.phase === 'edge') {
      if (v === OFF) return { phase: 'skip', left: 2 };
      if (v === ON) return { phase: 'first' };
      return undefined;
    }
    if (state.phase === 'skip') {
      return state.left > 1 ? { phase: 'skip', left: state.left - 1 } : { phase: 'done' };
    }
    if (state.phase === 'first') return { phase: 'second', first: v };
    if (state.phase === 'second') return v === state.first ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: state => state.phase === 'done',
}, shape);

// Canonical label order in reading order of each box's loop cells: label k may
// not appear before label k - 1. Removes label-permutation symmetry.
const makeCanonSpec = maxSegs => NFA.encodeSpec({
  startState: 0,
  transition: (maxSeen, s) =>
    (s >= 1 && s <= maxSegs && s <= maxSeen + 1) ? Math.max(maxSeen, s) : undefined,
  accept: maxSeen => maxSeen >= 1,
}, shape);

// Reads [label(u), edge, ...] for all loop box-border edges incident to a box.
// Because no cycle lies inside one box, each true segment contributes exactly 2
// ON border exits; accepting count in {0, 2} forbids merging two segments into
// one label and matches unused labels (count 0).
const makeBorderExitSpec = targetLabel => NFA.encodeSpec({
  startState: { phase: 'label', count: 0 },
  transition: (state, v) => {
    if (state.phase === 'label') {
      return { phase: 'edge', count: state.count, match: v === targetLabel };
    }
    if (v !== OFF && v !== ON) return undefined;
    const nextCount = state.count + (state.match && v === ON ? 1 : 0);
    return nextCount <= 2 ? { phase: 'label', count: nextCount } : undefined;
  },
  accept: state => state.phase === 'label' && (state.count === 0 || state.count === 2),
}, shape);

// Reads [label(u), digit(u), masked(u)]: masked equals digit iff label matches, else 0.
const makeMaskSpec = targetLabel => NFA.encodeSpec({
  startState: { phase: 'label' },
  transition: (state, v) => {
    if (state.phase === 'label') return { phase: 'digit', match: v === targetLabel };
    if (state.phase === 'digit') return { phase: 'masked', expected: state.match ? v : 0 };
    if (state.phase === 'masked') return v === state.expected ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: state => state.phase === 'done',
}, shape);

const canonSpecs = new Map();
const exitSpecs = new Map();
const maskSpecs = new Map();
const getCanonSpec = k => {
  if (!canonSpecs.has(k)) canonSpecs.set(k, makeCanonSpec(k));
  return canonSpecs.get(k);
};
const getExitSpec = s => {
  if (!exitSpecs.has(s)) exitSpecs.set(s, makeBorderExitSpec(s));
  return exitSpecs.get(s);
};
const getMaskSpec = s => {
  if (!maskSpecs.has(s)) maskSpecs.set(s, makeMaskSpec(s));
  return maskSpecs.get(s);
};

const range = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
const refCells = boxInfo[0].cells;

const segmentConstraints = boxInfo.flatMap(info => {
  if (info.box === 0) return [];
  if (info.maxSegs === 1) {
    return [new EqualSum(info.cells, refCells)];
  }
  const labels = info.cells.map(cell => labelOf.get(cell));
  const labelDomains = labels.map(v => new Given(v, ...range(1, info.maxSegs)));
  const canon = new NFA(getCanonSpec(info.maxSegs), `seg-order-b${info.box + 1}`, ...labels);
  const edgeAgree = info.internalEdges.map(([u, v, e]) =>
    new NFA(sameLabelIfEdgeOnSpec, `seg-edge-b${info.box + 1}`, e, labelOf.get(u), labelOf.get(v)));
  const borderCounts = range(1, info.maxSegs).map(s =>
    new NFA(
      getExitSpec(s),
      `seg-exits-b${info.box + 1}-s${s}`,
      ...info.borderEdges.flatMap(([u, e]) => [labelOf.get(u), e]),
    ));
  const layers = masksOf[info.box];
  const maskTies = layers.flatMap((layer, idx) => {
    const s = idx + 1;
    return info.cells.map(cell =>
      new NFA(getMaskSpec(s), `seg-mask-b${info.box + 1}-s${s}`, labelOf.get(cell), cell, layer.get(cell)));
  });
  const sums = range(1, info.maxSegs).map(s => {
    if (s === 1) {
      return new EqualSum(info.cells.map(cell => layers[0].get(cell)), refCells);
    }
    const absent = new And(labels.map(v => new Given(v, ...range(1, s - 1))));
    if (s < info.maxSegs) {
      return new Or([
        absent,
        new EqualSum(info.cells.map(cell => layers[s - 1].get(cell)), refCells),
      ]);
    }
    const prevMaskCells = layers.flatMap(layer => info.cells.map(cell => layer.get(cell)));
    return new Or([
      absent,
      new EqualSum(info.cells, [...prevMaskCells, ...refCells]),
    ]);
  });
  return [...labelDomains, canon, ...edgeAgree, ...borderCounts, ...maskTies, ...sums];
});

// Orthogonally adjacent digits inside the same cage cannot be consecutive.
const nonConsecKey = Pair.fnToKey((a, b) => Math.abs(a - b) !== 1, shape);
const cageNonConsec = cages.flatMap(cage => {
  const set = new Set(cage);
  return cage.flatMap(cell => [[0, 1], [1, 0]]
    .map(([dr, dc]) => graph.step(cell, dr, dc))
    .filter(nbr => nbr && set.has(nbr))
    .map(nbr => new Pair(nonConsecKey, 'cage non-consecutive', cell, nbr)));
});

return [
  shape,
  graph.makeReplicate(new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9)),
  loopVar,
  segVar,
  maskVar,
  ...givens,
  ...loopDomains,
  ...loopDegrees,
  new ConnectedValues('VL', ON),
  ...segmentConstraints,
  ...cageNonConsec,
];
