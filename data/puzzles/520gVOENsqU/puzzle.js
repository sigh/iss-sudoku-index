// Title: Kropki Chocona
// Author: PixelPlucker
// Video: https://www.youtube.com/watch?v=520gVOENsqU
// Source: https://sudokupad.app/JRNmQMgrQ9

// Kropki Chocona on an 8x24 grid (no Sudoku row/column/box uniqueness rules):
// - Shade some cells so each bold-outlined region contains at least one shaded
//   cell, and each orthogonally connected area of shaded cells is a rectangle.
// - Between two orthogonally adjacent regions: a black dot means their shaded
//   counts are in a 2:1 ratio; a white dot means their shaded counts are
//   consecutive (1 and 2 may carry either dot); no dot means neither holds.
// - Per the answer-check convention, each region's reading-order top-left board
//   cell holds its shaded count mod 10 (0 for 10 or 20); all other board cells
//   are fixed to 0. The actual 0/1 shading lives on the VS overlay, and VH holds
//   the tens digit for regions with 10 or more cells (Regions 5 and 15).

const shape = new Shape('8x24', '0-9', 'Raw');
const graph = cellGraph(shape);
const shade = graph.makeOverlay('VS');
const shadeVar = shade.toVar('shaded cells');

// Drawn 8x24 bold-outlined region partition (33 regions, numbered 1..33 in
// reading order of their top-left cell).
const REGION_GRID = [
  [ 1,  1,  1,  2,  2,  3,  4,  4,  5,  5,  5,  6,  6,  6,  6,  7,  8,  8,  8,  8,  9,  9,  9, 10],
  [ 1, 11,  1, 12,  2,  3,  3,  4,  4,  5,  5, 13, 13,  6,  7,  7, 14, 14, 14,  8, 15, 15,  9, 10],
  [ 1, 11, 11, 12,  2,  2,  4,  4,  5,  5, 16, 16, 13, 13,  7,  7, 17, 17, 14, 18, 15, 15,  9, 10],
  [19, 19, 11, 12,  2,  2,  5,  5,  5, 16, 16, 20, 20, 13, 21,  7, 17, 17, 14, 18, 18, 15,  9,  9],
  [19, 19, 22, 12, 23, 23,  5,  5,  5, 16, 24, 20, 20, 21, 21, 25, 17, 17, 26, 18, 18, 15, 27, 27],
  [28, 22, 22, 12, 23, 23, 29, 29,  5,  5, 24, 24, 21, 21, 25, 25, 17, 17, 26, 18, 15, 15, 27, 30],
  [28, 22, 28, 12, 23, 31, 31, 29, 29,  5,  5, 24, 24, 32, 25, 25, 26, 26, 26, 33, 15, 15, 27, 30],
  [28, 28, 28, 23, 23, 31, 29, 29,  5,  5,  5, 32, 32, 32, 32, 25, 33, 33, 33, 33, 27, 27, 27, 30],
];

// Drawn edge dots as 1-indexed [[r1, c1], [r2, c2]] cell pairs.
const BLACK_DOT_EDGES = [
  [[1, 3], [1, 4]],
  [[2, 11], [2, 12]],
  [[7, 9], [7, 10]],
  [[8, 11], [8, 12]],
  [[4, 16], [4, 17]],
  [[7, 23], [7, 24]],
];

const WHITE_DOT_EDGES = [
  [[1, 2], [2, 2]],
  [[1, 15], [1, 16]],
  [[1, 16], [1, 17]],
  [[2, 20], [3, 20]],
  [[3, 22], [3, 23]],
  [[4, 3], [5, 3]],
  [[5, 19], [5, 20]],
  [[5, 13], [5, 14]],
  [[6, 12], [6, 13]],
  [[8, 3], [8, 4]],
  [[6, 6], [6, 7]],
  [[8, 20], [8, 21]],
];

const NUM_REGIONS = 33;
const regionIndices = Array.from({ length: NUM_REGIONS }, (_, i) => i + 1);
const regionCoords = new Map(regionIndices.map(i => [i, []]));
for (let r = 1; r <= 8; r++) {
  for (let c = 1; c <= 24; c++) {
    regionCoords.get(REGION_GRID[r - 1][c - 1]).push([r, c]);
  }
}

const topLeftOf = new Map(
  regionIndices.map(i => {
    const [r, c] = regionCoords.get(i)[0];
    return [i, makeCellId(r, c)];
  })
);
const topLeftSet = new Set(topLeftOf.values());
const nonTopLeftCells = graph.cells().filter(cell => !topLeftSet.has(cell));

// Regions with >= 10 cells split their shaded count as 10 * hi + lo (lo on the
// region's top-left board cell, hi in VH).
const largeRegions = regionIndices.filter(i => regionCoords.get(i).length >= 10);
const tensVar = new Var('H', 'region count tens digits', largeRegions.length);
const hiCellOf = new Map(largeRegions.map((reg, idx) => [reg, tensVar.cell(idx + 1)]));

// Board non-top-left cells carry no answer-check digit; pin them to 0.
const pinNonTopLeft = new Replicate(
  [new Given(makeCellId(1, 1), 0)],
  Replicate.encodeTargetCells(nonTopLeftCells, makeCellId(1, 1), graph),
  makeCellId(1, 1),
);

// VS overlay domain: 0 = unshaded, 1 = shaded.
const shadeDomain = shade.makeReplicate(new Given(shadeVar.cell(1, 1), 0, 1));

// Region shaded counts (each region has at least 1 shaded cell).
const regionCountConstraints = regionIndices.flatMap(i => {
  const coords = regionCoords.get(i);
  const tl = topLeftOf.get(i);
  const shadeCells = coords.map(([r, c]) => shadeVar.cell(r, c));
  if (hiCellOf.has(i)) {
    const hi = hiCellOf.get(i);
    const maxCount = coords.length;
    const maxHi = Math.floor(maxCount / 10);
    const rangeKey = Pair.fnToKey((h, l) => {
      const total = 10 * h + l;
      return total >= 1 && total <= maxCount;
    }, shape);
    return [
      new Given(hi, ...Array.from({ length: maxHi + 1 }, (_, k) => k)),
      // Valid (hi, lo) range enforces 1 <= 10 * hi + lo <= maxCount.
      new Pair(rangeKey, `count 1..${maxCount}`, hi, tl),
      new Sum(0, ...shadeCells, [hi, -10], [tl, -1]),
    ];
  }
  return [
    new Given(tl, ...Array.from({ length: coords.length }, (_, k) => k + 1)),
    new EqualSum([tl], shadeCells),
  ];
});

// Each orthogonally connected area of shaded cells is a rectangle iff no 2x2
// block contains exactly 3 shaded cells. State = count of shaded cells seen
// across the 4 cells of the 2x2 block; accepts iff count !== 3.
const noL2x2Spec = NFA.encodeSpec({
  startState: 0,
  transition: (count, v) => (v === 0 || v === 1 ? count + v : undefined),
  accept: (count) => count !== 3,
  maxDepth: 4,
}, shape);
const blockTopLefts = Array.from({ length: 7 }, (_, r) =>
  Array.from({ length: 23 }, (_, c) => shadeVar.cell(r + 1, c + 1))
).flat();
const rectangleRule = shade.makeReplicate(
  new NFA(
    noL2x2Spec,
    'no-3-of-4-shaded',
    shadeVar.cell(1, 1),
    shadeVar.cell(1, 2),
    shadeVar.cell(2, 1),
    shadeVar.cell(2, 2),
  ),
  blockTopLefts,
);

// Derive all orthogonally adjacent region pairs from REGION_GRID and classify
// each pair by the drawn dots (black, white, or unmarked negative).
const pairKey = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`);
const edgeToPair = ([[r1, c1], [r2, c2]]) => {
  const a = REGION_GRID[r1 - 1][c1 - 1];
  const b = REGION_GRID[r2 - 1][c2 - 1];
  return pairKey(a, b);
};
const blackPairs = new Set(BLACK_DOT_EDGES.map(edgeToPair));
const whitePairs = new Set(WHITE_DOT_EDGES.map(edgeToPair));

const adjacentPairs = new Map();
for (let r = 0; r < 8; r++) {
  for (let c = 0; c < 24; c++) {
    const a = REGION_GRID[r][c];
    if (c + 1 < 24 && REGION_GRID[r][c + 1] !== a) {
      const b = REGION_GRID[r][c + 1];
      adjacentPairs.set(pairKey(a, b), a < b ? [a, b] : [b, a]);
    }
    if (r + 1 < 8 && REGION_GRID[r + 1][c] !== a) {
      const b = REGION_GRID[r + 1][c];
      adjacentPairs.set(pairKey(a, b), a < b ? [a, b] : [b, a]);
    }
  }
}

const isBlack = (a, b) => a === 2 * b || b === 2 * a;
const isWhite = (a, b) => Math.abs(a - b) === 1;
const isNoDot = (a, b) => !isBlack(a, b) && !isWhite(a, b);

// Pair predicates for two regions of size < 10 (counts stored directly in 1..9).
const blackPairKey = Pair.fnToKey((a, b) => a >= 1 && b >= 1 && isBlack(a, b), shape);
const whitePairKey = Pair.fnToKey((a, b) => a >= 1 && b >= 1 && isWhite(a, b), shape);
const noDotPairKey = Pair.fnToKey((a, b) => a >= 1 && b >= 1 && isNoDot(a, b), shape);

// 3-cell NFA over [hi, lo, other] for edges between one split-count region
// (10 * hi + lo in 1..20) and one small region (other in 1..9).
// States: step 0 (start) -> step 1 (read hi) -> step 2 (total = 10*hi + lo)
// -> step 3 (accept iff pred(total, other) holds).
const makeSplitKropkiSpec = (pred) => NFA.encodeSpec({
  startState: { step: 0 },
  transition: (state, v) => {
    if (state.step === 0) return v <= 2 ? { step: 1, hi: v } : undefined;
    if (state.step === 1) {
      const total = 10 * state.hi + v;
      return total >= 1 && total <= 20 ? { step: 2, total } : undefined;
    }
    if (state.step === 2) {
      return v >= 1 && pred(state.total, v) ? { step: 3 } : undefined;
    }
    return undefined;
  },
  accept: (state) => state.step === 3,
}, shape);

const splitBlackSpec = makeSplitKropkiSpec(isBlack);
const splitWhiteSpec = makeSplitKropkiSpec(isWhite);
const splitNoDotSpec = makeSplitKropkiSpec(isNoDot);

const kropkiConstraints = [...adjacentPairs.entries()].map(([key, [a, b]]) => {
  const kind = blackPairs.has(key) ? 'black' : whitePairs.has(key) ? 'white' : 'none';
  if (hiCellOf.has(a) || hiCellOf.has(b)) {
    const big = hiCellOf.has(a) ? a : b;
    const small = big === a ? b : a;
    const spec = kind === 'black' ? splitBlackSpec : kind === 'white' ? splitWhiteSpec : splitNoDotSpec;
    const label = kind === 'black' ? 'kropki-black' : kind === 'white' ? 'kropki-white' : 'kropki-none';
    return new NFA(spec, label, hiCellOf.get(big), topLeftOf.get(big), topLeftOf.get(small));
  }
  const pKey = kind === 'black' ? blackPairKey : kind === 'white' ? whitePairKey : noDotPairKey;
  const label = kind === 'black' ? 'kropki-black' : kind === 'white' ? 'kropki-white' : 'kropki-none';
  return new Pair(pKey, label, topLeftOf.get(a), topLeftOf.get(b));
});

return [
  shape,
  shadeVar,
  tensVar,
  pinNonTopLeft,
  shadeDomain,
  ...regionCountConstraints,
  rectangleRule,
  ...kropkiConstraints,
];
