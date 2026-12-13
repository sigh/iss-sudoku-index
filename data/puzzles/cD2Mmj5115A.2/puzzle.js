// Title: unknown
// Author: Unknown
// Video: https://www.youtube.com/watch?v=cD2Mmj5115A
// Source: https://cracking-the-cryptic.web.app/sudoku/bT947fp4Nd

// Lookouts by Eden (8x8 Advanced puzzle):
// 1. Divide the 8x8 grid along grid lines into 14 orthogonally connected
//    regions whose sizes match the 14 circles outside the grid: eight 4s,
//    four 5s, and two 6s (8*4 + 4*5 + 2*6 = 64 cells; no Sudoku row/col/box
//    all-different rules, so the grid is Raw).
// 2. Each cell's number counts the cells visible from it horizontally and
//    vertically within its own region before hitting the region boundary or
//    grid edge, including the cell itself (range 1-6 since max region size
//    is 6).
// 3. All cells whose number is maximum within their region are given; all
//    other cells are not given.

const MAX_REGION_SIZE = 6;

// Shape widened to 1-14 to host the 14 region labels on VR; playable grid
// cells and region-max Vars are restricted back to 1-6 below.
const shape = new Shape('8x8', '1-14', 'Raw');
const graph = cellGraph(shape);
const gridCells = graph.cells();

// Per-cell region label (1..14) and per-region maximum sightline value (1..6).
const region = graph.makeOverlay('VR');
const regionMax = cellGraph('1x14').makeOverlay('VM');

// Givens -- the 14 printed numbers on the 8x8 board.
const GIVENS = {
  R1C3: 4, R1C8: 6,
  R2C1: 6, R2C5: 5,
  R3C4: 5,
  R4C2: 4, R4C6: 5,
  R5C3: 4, R5C7: 4,
  R6C5: 4,
  R7C4: 4, R7C8: 4,
  R8C1: 4, R8C6: 5,
};
const givenCellSet = new Set(Object.keys(GIVENS));

const givens = Object.entries(GIVENS).map(([cell, v]) => new Given(cell, v));

// Restrict grid cells and region-max Vars back to sightline range 1-6.
const sightlineRange = [1, 2, 3, 4, 5, 6];
const gridDomain = graph.makeReplicate(
  new Given('R1C1', ...sightlineRange),
  gridCells,
);
const regionMaxDomain = regionMax.makeReplicate(
  new Given(regionMax.cells()[0], ...sightlineRange),
  regionMax.cells(),
);

// Region-size classes -- from the 14 circles above the top edge (eight 4s,
// four 5s, two 6s). Labels 1..8 have size 4, 9..12 size 5, 13..14 size 6.
const REGION_CLASSES = [
  { first: 1, last: 8, size: 4 },
  { first: 9, last: 12, size: 5 },
  { first: 13, last: 14, size: 6 },
];

const regionSizes = REGION_CLASSES.flatMap(({ first, last, size }) =>
  Array.from(
    { length: last - first + 1 },
    (_, i) => new ConnectedValues('VR', first + i, size),
  ),
);

// Break interchangeable label symmetry within each equal-size class (8!*4!*2!
// label permutations of one partition): within [first..last], label k must
// make its first row-major appearance before label k+1. Labels outside the
// class are ignored. State: maxSeen in [first-1 .. last].
const makeCanonicalOrderSpec = (first, last) => NFA.encodeSpec({
  startState: { maxSeen: first - 1 },
  transition: ({ maxSeen }, value) => {
    if (value < first || value > last) return { maxSeen };
    if (value > maxSeen + 1) return undefined;
    return { maxSeen: Math.max(maxSeen, value) };
  },
  accept: ({ maxSeen }) => maxSeen === last,
}, shape);

const canonicalOrders = REGION_CLASSES.map(({ first, last, size }) => new NFA(
  makeCanonicalOrderSpec(first, last),
  `canonical-order-size-${size}`,
  region.cells(),
));

// Sightline count per cell. Multi-segment NFA reading [cell, ownLabel] as
// segment 0 and each non-empty orthogonal ray's VR labels outward (nearest
// first) as subsequent segments.
// State: phase (0: digit, 1: ownLabel, 2: rays), targetCount = digit - 1,
// targetLabel = ownLabel, total = visible ray cells so far (rejected once >
// targetCount), blocked = true after the current ray leaves ownLabel.
const sightlineSpec = NFA.encodeSpec({
  startState: {
    phase: 0, targetCount: 0, targetLabel: null, total: 0, blocked: false,
  },
  transition: (state, value) => {
    if (value === SEGMENT_BREAK) {
      return state.phase === 2 ? { ...state, blocked: false } : undefined;
    }
    if (state.phase === 0) {
      if (value > MAX_REGION_SIZE) return undefined;
      return {
        phase: 1, targetCount: value - 1, targetLabel: null, total: 0, blocked: false,
      };
    }
    if (state.phase === 1) {
      return { ...state, phase: 2, targetLabel: value };
    }
    if (state.blocked) return state;
    if (value === state.targetLabel) {
      if (state.total + 1 > state.targetCount) return undefined;
      return { ...state, total: state.total + 1 };
    }
    return { ...state, blocked: true };
  },
  accept: (state) => state.phase === 2 && state.total === state.targetCount,
}, shape, { multiSegment: true });

const sightlines = gridCells.map(cell => {
  const label = region.at(cell);
  const rayLabels = [[-1, 0], [1, 0], [0, -1], [0, 1]]
    .map(([dr, dc]) => region.ray(label, dr, dc).slice(1))
    .filter(ray => ray.length > 0);
  return new NFA(sightlineSpec, 'sightline', [cell, label], ...rayLabels);
});

// Given iff regional maximum, expressed via regionMax (VM1..VM14):
// - Every non-empty region has at least one maximum (hence given) cell. With
//   14 regions and 14 given cells, every region 1..14 appears among the given
//   cells' labels iff those 14 labels are AllDifferent.
// - Each given cell has cell === VM[region(cell)]; each blank cell has
//   cell < VM[region(cell)]. Together with one given cell per region, VM[r]
//   is forced to equal max{cell : region(cell) === r}.
// NFA reads [ownLabel, ownDigit, VM1..VM14]. State: phase (0: ownLabel ->
// rem = ownLabel - 1, 1: ownDigit -> ownVal, 2: decrement rem across VM1..VM14
// until rem === 0 and compare VM[ownLabel] against ownVal, 3: done).
const makeMaxCompareSpec = (isGiven) => NFA.encodeSpec({
  startState: { phase: 0, rem: 0, ownVal: 0 },
  transition: (state, value) => {
    if (state.phase === 0) {
      return { phase: 1, rem: value - 1, ownVal: 0 };
    }
    if (state.phase === 1) {
      if (value > MAX_REGION_SIZE) return undefined;
      return { phase: 2, rem: state.rem, ownVal: value };
    }
    if (state.phase === 3) return state;
    if (state.rem > 0) {
      return { phase: 2, rem: state.rem - 1, ownVal: state.ownVal };
    }
    if (value > MAX_REGION_SIZE) return undefined;
    const ok = isGiven ? value === state.ownVal : value > state.ownVal;
    return ok ? { phase: 3, rem: 0, ownVal: 0 } : undefined;
  },
  accept: (state) => state.phase === 3,
}, shape);

const givenIsMaxSpec = makeMaxCompareSpec(true);
const blankNotMaxSpec = makeMaxCompareSpec(false);
const vmCells = regionMax.cells();

const oneGivenPerRegion = new AllDifferent(...region.at(Object.keys(GIVENS)));

const maxRules = gridCells.map(cell => {
  const isGiven = givenCellSet.has(cell);
  return new NFA(
    isGiven ? givenIsMaxSpec : blankNotMaxSpec,
    isGiven ? 'given-is-max' : 'blank-not-max',
    [region.at(cell), cell, ...vmCells],
  );
});

return [
  shape,
  region.toVar('region'),
  regionMax.toVar('region-max'),
  ...givens,
  gridDomain,
  regionMaxDomain,
  ...regionSizes,
  ...canonicalOrders,
  ...sightlines,
  oneGivenPerRegion,
  ...maxRules,
];
