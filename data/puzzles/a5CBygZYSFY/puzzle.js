// Title: Switching circuit
// Author: Neil Armchair
// Video: https://www.youtube.com/watch?v=a5CBygZYSFY
// Source: https://sudokupad.app/fplfqjp556

// Normal 9x9 sudoku. Draw two orthogonally moving, non-overlapping simple lines:
// one connecting the two green A cells and one connecting the two red B cells.
// Lines may not enter blue squares or yellow diamonds.
// Both lines are unique region sum lines: box borders divide each line into
// segments of equal sum N (each line has its own N), and each segment of a line
// must have a unique digit combination (permutations are not distinct).
// Rotating the middle 3x3 box (R4C4..R6C6) by 180 degrees must still yield
// exactly two lines (no loose ends or isolated loops), each connecting an A to
// a B. "After rotation, the two lines are no longer valid unique region sum
// lines" is treated as clarifying that the unique region sum rule applies only
// before rotation (the rules do not specify whether digits rotate with box 5).
// Each blue square digit counts visited king-move neighbors before rotation.
// Each yellow diamond digit counts visited cells in the direction of its arrow.

// Shape widened to 15 values (max for multi-segment NFAs on a 16-symbol cap)
// so auxiliary overlays can hold subset indices (1..12) and sums (1..45).
const shape = new Shape('9x9', 15);
const graph = cellGraph(shape);

const OFF = 1, LINE_A = 2, LINE_B = 3;
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

// Drawn markers from the puzzle grid.
const A_ENDS = ['R8C2', 'R7C7'];
const B_ENDS = ['R1C2', 'R5C9'];
const TERMINALS = new Set([...A_ENDS, ...B_ENDS]);
const BLUE_SQUARES = ['R3C6', 'R4C3', 'R5C5', 'R6C3', 'R8C9', 'R9C2'];
const YELLOW_ARROWS = [
  { cell: 'R1C8', ray: graph.ray('R1C8', 1, 0) },
  { cell: 'R1C9', ray: graph.ray('R1C9', 1, 0) },
  { cell: 'R8C1', ray: graph.ray('R8C1', 0, 1) },
];
const FORBIDDEN = [...BLUE_SQUARES, ...YELLOW_ARROWS.map(y => y.cell)];

// Pre-rotation (VP) and post-rotation (VQ) 17x17 expanded cell+edge layers.
// Odd (2r-1, 2c-1) nodes are grid cells; (odd, even) and (even, odd) nodes are
// orthogonal edges; (even, even) nodes are unused corners.
const preLayer = cellGraph('17x17~15~Raw').makeOverlay('VP');
const preVar = preLayer.toVar('pre-rotation lines');
const postLayer = cellGraph('17x17~15~Raw').makeOverlay('VQ');
const postVar = postLayer.toVar('post-rotation lines');

const cellNode = (varGrp, cell) => {
  const { row, col } = parseCellId(cell);
  return varGrp.cell(2 * row - 1, 2 * col - 1);
};
const edgeNode = (varGrp, cellA, cellB) => {
  const a = parseCellId(cellA);
  const b = parseCellId(cellB);
  return varGrp.cell(a.row + b.row - 1, a.col + b.col - 1);
};

// Enumerate all non-empty digit subsets of {1..9} grouped by sum N (1..45).
// Every sum has at most 23 subsets, encoded as k = 1..23 in (VH, VL) with
// k = (VH - 1) * 12 + (VL - 1); k = 0 (VH = 1, VL = 1) marks OFF cells.
const MAX_SUBSETS = 23;
const SUBSETS_BY_SUM = Array.from({ length: 46 }, () => []);
for (let mask = 1; mask < 512; mask++) {
  let sum = 0;
  let size = 0;
  for (let d = 1; d <= 9; d++) {
    if (mask & (1 << (d - 1))) {
      sum += d;
      size++;
    }
  }
  SUBSETS_BY_SUM[sum].push({ mask, size });
}

const hiLayer = graph.makeOverlay('VH');
const hiVar = hiLayer.toVar('segment subset high');
const loLayer = graph.makeOverlay('VL');
const loVar = loLayer.toVar('segment subset low');

// Line A and Line B region sums N in 1..45, each split as (hi - 1)*12 + (lo - 1).
const sumVar = new Var('N', 'line region sums', 4);
const [NA_HI, NA_LO, NB_HI, NB_LO] = [1, 2, 3, 4].map(i => sumVar.cell(i));
const validSumKey = Pair.fnToKey((hi, lo) => {
  const n = (hi - 1) * 12 + (lo - 1);
  return hi <= 4 && lo <= 12 && n >= 1 && n <= 45;
}, shape);

// Expanded-layer corners (even, even) are always OFF.
const cornerCoords = [];
for (let r = 2; r < 17; r += 2) {
  for (let c = 2; c < 17; c += 2) cornerCoords.push([r, c]);
}
const pinCorners = (layer, varGrp) => {
  const targets = cornerCoords.map(([r, c]) => varGrp.cell(r, c));
  return new Replicate(
    [new Given(targets[0], OFF)],
    Replicate.encodeTargetCells(targets, targets[0], layer),
    targets[0],
  );
};

// Degree and label agreement at each grid cell node:
// OFF uses 0 edges; a body cell on line L uses 2 edges of L; a terminal uses 1.
const makeDegreeSpec = (targetDeg) => NFA.encodeSpec({
  startState: { label: null, used: 0 },
  transition: ({ label, used }, v) => {
    if (label === null) {
      if (targetDeg === 1 && v === OFF) return undefined;
      return v <= LINE_B ? { label: v, used: 0 } : undefined;
    }
    if (label === OFF) return v === OFF ? { label, used } : undefined;
    if (v === OFF) return { label, used };
    if (v === label && used < targetDeg) return { label, used: used + 1 };
    return undefined;
  },
  accept: ({ label, used }) => label !== null && (label === OFF ? used === 0 : used === targetDeg),
}, shape);

const bodyDegreeSpec = makeDegreeSpec(2);
const endDegreeSpec = makeDegreeSpec(1);

const buildDegrees = (layer, varGrp, tag) => graph.cells().map(cell => {
  const vertex = cellNode(varGrp, cell);
  const spec = TERMINALS.has(cell) ? endDegreeSpec : bodyDegreeSpec;
  return new NFA(spec, `${tag}-deg`, vertex, ...layer.neighbours(vertex));
});

// 180-degree rotation of box 5 (expanded coords 7..11, center (9,9)) maps
// (er, ec) -> (18 - er, 18 - ec). Occupancy (v !== OFF) must match:
// - inside box 5: post(er, ec) matches pre(18-er, 18-ec)
// - on box 5 border edges: pre(er, ec) matches pre(18-er, 18-ec) (no loose ends)
//   and post(er, ec) matches pre(er, ec)
// - strictly outside box 5: post(er, ec) matches pre(er, ec)
const sameOccKey = Pair.fnToKey(
  (a, b) => (a !== OFF) === (b !== OFF), shape);

const isInsideBox5 = (r, c) => r >= 7 && r <= 11 && c >= 7 && c <= 11;
const isBox5Border = (r, c) => (
  ((r === 6 || r === 12) && (c === 7 || c === 9 || c === 11)) ||
  ((c === 6 || c === 12) && (r === 7 || r === 9 || r === 11))
);

const rotationPairs = [];
for (let r = 1; r <= 17; r++) {
  for (let c = 1; c <= 17; c++) {
    if (r % 2 === 0 && c % 2 === 0) continue;
    const preNode = preVar.cell(r, c);
    const postNode = postVar.cell(r, c);
    if (isInsideBox5(r, c)) {
      rotationPairs.push(
        new Pair(sameOccKey, 'rot-in', postNode, preVar.cell(18 - r, 18 - c)));
    } else {
      rotationPairs.push(new Pair(sameOccKey, 'rot-out', postNode, preNode));
      if (isBox5Border(r, c) && (r < 18 - r || (r === 18 - r && c < 18 - c))) {
        rotationPairs.push(
          new Pair(sameOccKey, 'rot-border', preNode, preVar.cell(18 - r, 18 - c)));
      }
    }
  }
}

// Clue counters: first cell is the clue digit (target 1..9), followed by pre-rotation
// cell nodes whose non-OFF count must equal target.
const countVisitedSpec = NFA.encodeSpec({
  startState: { target: null, count: 0 },
  transition: ({ target, count }, v) => {
    if (target === null) return v <= 9 ? { target: v, count: 0 } : undefined;
    const next = count + (v !== OFF ? 1 : 0);
    return next <= target ? { target, count: next } : undefined;
  },
  accept: ({ target, count }) => target !== null && count === target,
}, shape);

const blueClues = BLUE_SQUARES.map(cell => new NFA(
  countVisitedSpec,
  'blue-sq',
  cell,
  ...graph.kingNeighbours(cell).map(n => cellNode(preVar, n)),
));

const yellowClues = YELLOW_ARROWS.map(({ cell, ray }) => new NFA(
  countVisitedSpec,
  'yellow-arrow',
  cell,
  ...ray.map(n => cellNode(preVar, n)),
));

// Tie (VH, VL) = (1, 1) (k = 0) iff cell is OFF in VP; otherwise k in 1..23.
const offLabelSpec = NFA.encodeSpec({
  startState: { p: 'vp' },
  transition: (s, v) => {
    if (s.p === 'vp') return v <= LINE_B ? { p: 'hi', on: v !== OFF } : undefined;
    if (s.p === 'hi') {
      if (!s.on) return v === 1 ? { p: 'lo', on: false, hi: 1 } : undefined;
      return v <= 2 ? { p: 'lo', on: true, hi: v } : undefined;
    }
    if (s.p === 'lo') {
      if (!s.on) return v === 1 ? { p: 'ok' } : undefined;
      const k = (s.hi - 1) * 12 + (v - 1);
      return v <= 12 && k >= 1 && k <= MAX_SUBSETS ? { p: 'ok' } : undefined;
    }
    return undefined;
  },
  accept: s => s.p === 'ok',
}, shape);

const offLabels = graph.cells().map(cell =>
  new NFA(offLabelSpec, 'seg-off', cellNode(preVar, cell), hiLayer.at(cell), loLayer.at(cell)));

// Collect all 108 orthogonal edges lying strictly inside a 3x3 box.
const inBoxEdges = graph.boxes().flatMap(box => {
  const boxSet = new Set(box);
  return box.flatMap(u =>
    graph.neighbours(u)
      .filter(v => boxSet.has(v) && u < v)
      .map(v => ({ u, v, e: edgeNode(preVar, u, v) })),
  );
});

// Used in-box edges preserve both VH and VL so every segment is monochromatic.
const edgeSameLabelSpec = (maxVal) => NFA.encodeSpec({
  startState: { p: 'e' },
  transition: (s, v) => {
    if (s.p === 'e') return v === OFF ? { p: 'skip' } : (v <= LINE_B ? { p: 'u' } : undefined);
    if (s.p === 'skip') return { p: 'skip' };
    if (s.p === 'u') return v <= maxVal ? { p: 'v', val: v } : undefined;
    if (s.p === 'v') return v === s.val ? { p: 'ok' } : undefined;
    return undefined;
  },
  accept: s => s.p === 'skip' || s.p === 'ok',
}, shape);

const sameHiSpec = edgeSameLabelSpec(2);
const sameLoSpec = edgeSameLabelSpec(12);
const inBoxLabelPropagation = inBoxEdges.flatMap(({ u, v, e }) => [
  new NFA(sameHiSpec, 'seg-hi', e, hiLayer.at(u), hiLayer.at(v)),
  new NFA(sameLoSpec, 'seg-lo', e, loLayer.at(u), loLayer.at(v)),
]);

// Per-cell check: if VP(cell) === lineVal, then k <= |SUBSETS(N)| and grid(cell)
// belongs to SUBSETS(N)[k - 1]. Reads [VP(c), N_hi, N_lo, VH(c), VL(c), c].
const makeCellDigitSpec = (lineVal) => NFA.encodeSpec({
  startState: { p: 'vp' },
  transition: (s, v) => {
    if (s.p === 'vp') return v === lineVal ? { p: 'nh' } : (v <= LINE_B ? { p: 'skip' } : undefined);
    if (s.p === 'skip') return { p: 'skip' };
    if (s.p === 'nh') return v <= 4 ? { p: 'nl', nh: v } : undefined;
    if (s.p === 'nl') {
      const n = (s.nh - 1) * 12 + (v - 1);
      return v <= 12 && n >= 1 && n <= 45 ? { p: 'kh', n } : undefined;
    }
    if (s.p === 'kh') return v <= 2 ? { p: 'kl', n: s.n, kh: v } : undefined;
    if (s.p === 'kl') {
      const k = (s.kh - 1) * 12 + (v - 1);
      const list = SUBSETS_BY_SUM[s.n];
      if (v > 12 || k < 1 || k > list.length) return undefined;
      return { p: 'dig', mask: list[k - 1].mask };
    }
    if (s.p === 'dig') {
      return (v <= 9 && ((s.mask >> (v - 1)) & 1)) ? { p: 'ok' } : undefined;
    }
    return undefined;
  },
  accept: s => s.p === 'skip' || s.p === 'ok',
}, shape);

const cellDigitSpecA = makeCellDigitSpec(LINE_A);
const cellDigitSpecB = makeCellDigitSpec(LINE_B);
const cellDigitChecks = graph.cells().flatMap(cell => [
  new NFA(cellDigitSpecA, 'ursl-dig-a', cellNode(preVar, cell), NA_HI, NA_LO, hiLayer.at(cell), loLayer.at(cell), cell),
  new NFA(cellDigitSpecB, 'ursl-dig-b', cellNode(preVar, cell), NB_HI, NB_LO, hiLayer.at(cell), loLayer.at(cell), cell),
]);

// Per-subset cardinality & single-segment check for subset index k (1..23) on
// lineVal. Because lineVal is a single acyclic simple path, its in-box subgraph
// for label k is a forest of paths with (# components) = |V_k| - |E_k|.
// Requiring (|V_k| = 0, |E_k| = 0) or (|V_k| = |D_k|, |E_k| = |D_k| - 1) forces
// label k to appear on at most one connected segment inside one 3x3 box; since
// box digits are distinct and every cell digit lies in D_k, that segment has the
// exact digit combination D_k (and sum N), and no two segments share D_k.
const allCellsTriples = graph.cells().flatMap(c => [cellNode(preVar, c), hiLayer.at(c), loLayer.at(c)]);
const inBoxEdgeTriples = inBoxEdges.flatMap(({ u, e }) => [e, hiLayer.at(u), loLayer.at(u)]);

const makeSubsetCheckSpec = (k, lineVal) => {
  const kHi = Math.floor(k / 12) + 1;
  const kLo = (k % 12) + 1;
  return NFA.encodeSpec({
    startState: { p: 'nh' },
    transition: (s, v) => {
      if (v === SEGMENT_BREAK) {
        if (s.p === 'b1') return { p: 'c0', sz: s.sz, cnt: 0 };
        if (s.p === 'c0') {
          if (s.cnt === 0) return { p: 'e0', rem: 0 };
          if (s.cnt === s.sz && s.sz >= 1) return { p: 'e0', rem: s.sz - 1 };
        }
        return undefined;
      }
      if (s.p === 'nh') return v <= 4 ? { p: 'nl', nh: v } : undefined;
      if (s.p === 'nl') {
        const n = (s.nh - 1) * 12 + (v - 1);
        if (v > 12 || n < 1 || n > 45) return undefined;
        const list = SUBSETS_BY_SUM[n];
        const sz = k <= list.length ? list[k - 1].size : 0;
        return { p: 'b1', sz };
      }
      if (s.p === 'c0') return { p: 'c1', sz: s.sz, cnt: s.cnt, m: v === lineVal ? 1 : 0 };
      if (s.p === 'c1') return { p: 'c2', sz: s.sz, cnt: s.cnt, m: (s.m && v === kHi) ? 1 : 0 };
      if (s.p === 'c2') {
        if (s.m && v === kLo) {
          return s.cnt < s.sz ? { p: 'c0', sz: s.sz, cnt: s.cnt + 1 } : undefined;
        }
        return { p: 'c0', sz: s.sz, cnt: s.cnt };
      }
      if (s.p === 'e0') return { p: 'e1', rem: s.rem, m: v === lineVal ? 1 : 0 };
      if (s.p === 'e1') return { p: 'e2', rem: s.rem, m: (s.m && v === kHi) ? 1 : 0 };
      if (s.p === 'e2') {
        if (s.m && v === kLo) {
          return s.rem > 0 ? { p: 'e0', rem: s.rem - 1 } : undefined;
        }
        return { p: 'e0', rem: s.rem };
      }
      return undefined;
    },
    accept: s => s.p === 'e0' && s.rem === 0,
  }, shape, { multiSegment: true });
};

const subsetChecks = Array.from({ length: MAX_SUBSETS }, (_, idx) => idx + 1).flatMap(k => [
  new NFA(makeSubsetCheckSpec(k, LINE_A), `ursl-a-${k}`, [NA_HI, NA_LO], allCellsTriples, inBoxEdgeTriples),
  new NFA(makeSubsetCheckSpec(k, LINE_B), `ursl-b-${k}`, [NB_HI, NB_LO], allCellsTriples, inBoxEdgeTriples),
]);

return [
  shape,
  graph.makeReplicate(new Given('R1C1', ...DIGITS)),
  preVar,
  postVar,
  hiVar,
  loVar,
  sumVar,
  preLayer.makeReplicate(new Given(preVar.cell(1, 1), OFF, LINE_A, LINE_B)),
  postLayer.makeReplicate(new Given(postVar.cell(1, 1), OFF, LINE_A, LINE_B)),
  hiLayer.makeReplicate(new Given(hiLayer.at('R1C1'), 1, 2)),
  loLayer.makeReplicate(new Given(loLayer.at('R1C1'), 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12)),
  new Pair(validSumKey, 'valid-na', NA_HI, NA_LO),
  new Pair(validSumKey, 'valid-nb', NB_HI, NB_LO),
  pinCorners(preLayer, preVar),
  pinCorners(postLayer, postVar),
  // Pre-rotation endpoints (A-A and B-B) and forbidden clue cells.
  ...A_ENDS.map(c => new Given(cellNode(preVar, c), LINE_A)),
  ...B_ENDS.map(c => new Given(cellNode(preVar, c), LINE_B)),
  ...FORBIDDEN.map(c => new Given(cellNode(preVar, c), OFF)),
  ...buildDegrees(preLayer, preVar, 'pre'),
  new ConnectedValues('VP', LINE_A),
  new ConnectedValues('VP', LINE_B),
  // Post-rotation endpoints (each A connected to a distinct B; A1 pinned to LINE_A
  // and A2 to LINE_B to break post-rotation line-label symmetry).
  new Given(cellNode(postVar, A_ENDS[0]), LINE_A),
  new Given(cellNode(postVar, A_ENDS[1]), LINE_B),
  ...B_ENDS.map(c => new Given(cellNode(postVar, c), LINE_A, LINE_B)),
  new AllDifferent(...B_ENDS.map(c => cellNode(postVar, c))),
  ...rotationPairs,
  ...buildDegrees(postLayer, postVar, 'post'),
  new ConnectedValues('VQ', LINE_A),
  new ConnectedValues('VQ', LINE_B),
  ...blueClues,
  ...yellowClues,
  ...offLabels,
  ...inBoxLabelPropagation,
  ...cellDigitChecks,
  ...subsetChecks,
];
