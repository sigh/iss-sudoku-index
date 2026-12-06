// Title: Love Letter from Canada
// Author: SUDOOOOOKUfan87
// Video: https://www.youtube.com/watch?v=dr7Hh2Xxg_k
// Source: https://sudokupad.app/esjz6meusc

// Rules encoded (all stated rules):
// - Normal 9x9 Sudoku.
// - An orthogonal path from R1C9 (Canada) to R9C1 (Japan) visits all nine 3x3
//   boxes; adjacent digits on the path differ by at least 4; R1C9 and R9C1 are
//   the only island cells on the path.
// - Every cell is either island or water. Different islands may not touch
//   orthogonally. Water is orthogonally connected and has no 2x2 water block.
// - Each of the 9 lavender cells anchors a distinct connected island of size
//   equal to the digit in that lavender cell, containing non-repeating digits
//   that sum to the given total (40, 11, 28) or a prime number (R6C8), where
//   given. Killer totals need not sit in the island's top-left cell.
// - R1C9 (Canada) and R9C1 (Japan) anchor two distinct connected non-lavender
//   islands whose digits have the same product; their flag digits do not give
//   island sizes (and repeats are not forbidden in non-lavender islands).

const shape = new Shape('9x9', 12);
const graph = cellGraph(shape);
const allCells = graph.cells();

// Island/water label codes on the 9x9 VL overlay:
// 1..9 = the 9 lavender islands, 10 = Canada, 11 = Japan, 12 = water.
const CANADA = 10;
const JAPAN = 11;
const WATER = 12;

// Drawn lavender underlays (#c998f2) and matching single-cell cages.
const LAVENDER = [
  { cell: 'R2C2', label: 1, total: null },
  { cell: 'R2C6', label: 2, total: null },
  { cell: 'R3C1', label: 3, total: null },
  { cell: 'R4C2', label: 4, total: 40 },
  { cell: 'R4C6', label: 5, total: 11 },
  { cell: 'R6C8', label: 6, total: 'Prime' },
  { cell: 'R7C5', label: 7, total: 28 },
  { cell: 'R7C9', label: 8, total: null },
  { cell: 'R8C8', label: 9, total: null },
];

// Drawn flag underlays at R1C9 (Canada) and R9C1 (Japan).
const CANADA_CELL = 'R1C9';
const JAPAN_CELL = 'R9C1';

const labels = graph.makeOverlay('VL');
const labelVar = labels.toVar('island');

// Restrict main-grid Sudoku digits back to 1..9 under the 12-value Shape.
const gridDigits = graph.makeReplicate(
  new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9),
);

const anchors = [
  ...LAVENDER.map(({ cell, label }) => new Given(labels.at(cell), label)),
  new Given(labels.at(CANADA_CELL), CANADA),
  new Given(labels.at(JAPAN_CELL), JAPAN),
];

// All 11 islands and water are each a single orthogonally connected region.
const labelConnectivity = Array.from(
  { length: 12 },
  (_, i) => new ConnectedValues('VL', i + 1),
);

// Adjacent cells may not hold two different island labels.
const noTouchKey = Pair.fnToKey(
  (a, b) => a === WATER || b === WATER || a === b,
  shape,
);
const noTouchHoriz = labels.makeReplicate(
  new Pair(noTouchKey, 'no-touch', labels.at('R1C1'), labels.at('R1C2')),
  labels.at(allCells.filter(c => parseCellId(c).col < 9)),
);
const noTouchVert = labels.makeReplicate(
  new Pair(noTouchKey, 'no-touch', labels.at('R1C1'), labels.at('R2C1')),
  labels.at(allCells.filter(c => parseCellId(c).row < 9)),
);

// Reject any 2x2 block of four water cells.
// State: allWater stays true only while every cell read so far is WATER.
const no2x2WaterSpec = NFA.encodeSpec({
  startState: true,
  transition: (allWater, value) => allWater && value === WATER,
  accept: allWater => !allWater,
}, shape);
const no2x2Water = labels.makeReplicate(
  new NFA(no2x2WaterSpec, 'no-2x2-water', ...labels.at(graph.block('R1C1', 2, 2))),
  labels.at(allCells.filter(c => {
    const { row, col } = parseCellId(c);
    return row < 9 && col < 9;
  })),
);

const PRIMES = new Set([2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43]);
const maskSum = (mask) => {
  let sum = 0;
  for (let d = 1; d <= 9; d++) {
    if (mask & (1 << (d - 1))) sum += d;
  }
  return sum;
};

// Interleaved [label, digit, ...] list over all 81 cells for island scans.
const labelDigitPairs = allCells.flatMap(c => [labels.at(c), c]);

// Per lavender island: size equals the digit in its lavender cell.
// State: target = anchor digit (null before reading anchor), count = cells seen
// with this island's label (rejected once count > target).
const makeSizeSpec = (label) => NFA.encodeSpec({
  startState: { target: null, count: 0 },
  transition: ({ target, count }, value) => {
    if (target === null) {
      return value >= 1 && value <= 9 ? { target: value, count: 0 } : undefined;
    }
    const next = count + (value === label ? 1 : 0);
    return next <= target ? { target, count: next } : undefined;
  },
  accept: ({ target, count }) => target !== null && count === target,
}, shape);

const lavenderSizes = LAVENDER.map(({ cell, label }) =>
  new NFA(makeSizeSpec(label), `island-${label}-size`, cell, ...labels.cells()),
);

// Per lavender island: non-repeating digits and optional total/prime sum.
// State: mask = 9-bit bitmask of digits seen in this island;
// on = null (expecting VL label), false (skip grid digit), true (record digit).
const makeDistinctSumSpec = (label, total) => NFA.encodeSpec({
  startState: { mask: 0, on: null },
  transition: ({ mask, on }, value) => {
    if (on === null) return { mask, on: value === label };
    if (value < 1 || value > 9) return undefined;
    if (!on) return { mask, on: null };
    const bit = 1 << (value - 1);
    if (mask & bit) return undefined;
    const nextMask = mask | bit;
    if (typeof total === 'number' && maskSum(nextMask) > total) return undefined;
    return { mask: nextMask, on: null };
  },
  accept: ({ mask, on }) => {
    if (on !== null || mask === 0) return false;
    if (typeof total === 'number') return maskSum(mask) === total;
    if (total === 'Prime') return PRIMES.has(maskSum(mask));
    return true;
  },
}, shape);

const lavenderDigits = LAVENDER.map(({ label, total }) =>
  new NFA(
    makeDistinctSumSpec(label, total),
    `island-${label}-digits`,
    ...labelDigitPairs,
  ),
);

// Canada and Japan islands have the same digit product iff their prime
// exponents agree for each prime in {2, 3, 5, 7}. Because every digit 1..9
// occurs 9 times in a 9x9 Sudoku and the two islands are disjoint, equal
// exponents bound each island (and hence the running difference) by
// floor(gridTotal / 2): 31 for p=2, 18 for p=3, 4 for p=5 and p=7.
// State: diff = exp(Canada) - exp(Japan) so far; sign = null (expecting VL),
// +1 (Canada), -1 (Japan), or 0 (other).
const PRIME_EXPS = [
  { name: '2', exps: [0, 0, 1, 0, 2, 0, 1, 0, 3, 0], maxAbs: 31 },
  { name: '3', exps: [0, 0, 0, 1, 0, 0, 1, 0, 0, 2], maxAbs: 18 },
  { name: '5', exps: [0, 0, 0, 0, 0, 1, 0, 0, 0, 0], maxAbs: 4 },
  { name: '7', exps: [0, 0, 0, 0, 0, 0, 0, 1, 0, 0], maxAbs: 4 },
];
const flagProductEquality = PRIME_EXPS.map(({ name, exps, maxAbs }) => {
  const spec = NFA.encodeSpec({
    startState: { diff: 0, sign: null },
    transition: ({ diff, sign }, value) => {
      if (sign === null) {
        const nextSign = value === CANADA ? 1 : value === JAPAN ? -1 : 0;
        return { diff, sign: nextSign };
      }
      if (value < 1 || value > 9) return undefined;
      const nextDiff = diff + sign * exps[value];
      if (Math.abs(nextDiff) > maxAbs) return undefined;
      return { diff: nextDiff, sign: null };
    },
    accept: ({ diff, sign }) => sign === null && diff === 0,
  }, shape);
  return new NFA(spec, `flag-product-p${name}`, ...labelDigitPairs);
});

// Expanded 17x17 path layer (VP): odd-odd nodes are grid cells, odd-even and
// even-odd nodes are orthogonal grid edges, even-even nodes are fixed OFF
// corners. Connectivity over ON nodes proves a single simple path even when
// non-consecutive path cells touch orthogonally.
const OFF = 1;
const ON = 2;
const pathLayer = cellGraph('17x17~2~Raw').makeOverlay('VP');
const pathVar = pathLayer.toVar('path');
const pathNode = (row, col) => pathVar.cell(row, col);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return pathNode(2 * row - 1, 2 * col - 1);
};
const edgeNode = (a, b) => {
  const pa = parseCellId(a);
  const pb = parseCellId(b);
  return pathNode(pa.row + pb.row - 1, pa.col + pb.col - 1);
};

const pathDomain = pathLayer.makeReplicate(
  new Given(pathNode(1, 1), OFF, ON),
);
const pathCornerTargets = [];
for (let r = 2; r < 17; r += 2) {
  for (let c = 2; c < 17; c += 2) pathCornerTargets.push(pathNode(r, c));
}
const pathCorners = pathLayer.makeReplicate(
  new Given(pathNode(1, 1), OFF),
  pathCornerTargets,
);

// Endpoints R1C9 and R9C1 are on the path with degree 1.
const pathEndpoints = [
  new Given(cellNode(CANADA_CELL), ON),
  new Given(cellNode(JAPAN_CELL), ON),
  new ContainExact('2', ...pathLayer.neighbours(cellNode(CANADA_CELL))),
  new ContainExact('2', ...pathLayer.neighbours(cellNode(JAPAN_CELL))),
];

// Every non-endpoint cell uses 2 incident edges if ON, or 0 if OFF.
// State: on = boolean after reading vertex cell (null initially), used = ON
// edge count so far.
const degreeSpec = NFA.encodeSpec({
  startState: { on: null, used: 0 },
  transition: ({ on, used }, value) => {
    if (value !== OFF && value !== ON) return undefined;
    if (on === null) return { on: value === ON, used: 0 };
    const next = used + (value === ON ? 1 : 0);
    return next <= (on ? 2 : 0) ? { on, used: next } : undefined;
  },
  accept: ({ on, used }) => on !== null && used === (on ? 2 : 0),
}, shape);
const interiorCells = allCells.filter(
  c => c !== CANADA_CELL && c !== JAPAN_CELL,
);
const pathDegrees = interiorCells.map((cell) => {
  const vertex = cellNode(cell);
  return new NFA(degreeSpec, 'path-degree', vertex, ...pathLayer.neighbours(vertex));
});

const pathConnectivity = new ConnectedValues('VP', ON);

// Path visits all nine 3x3 boxes (boxes containing R1C9 and R9C1 are already
// satisfied by their pinned endpoints, included uniformly across all 9 boxes).
const pathVisitsBoxes = graph.boxes().map(
  box => new ContainAtLeast('2', ...box.map(cellNode)),
);

// R1C9 and R9C1 are the only island cells on the path: every other path cell
// must be water.
const pathWaterKey = Pair.fnToKey(
  (onPath, label) => onPath !== ON || label === WATER,
  shape,
);
const pathWaterOnly = interiorCells.map(
  c => new Pair(pathWaterKey, 'path-water', cellNode(c), labels.at(c)),
);

// Adjacent digits along any used path edge must differ by at least 4.
// State: phase tracks edge -> first digit -> second digit -> done; skip bypasses
// the difference check when the edge is OFF.
const whisperEdgeSpec = NFA.encodeSpec({
  startState: { phase: 'edge', first: 0 },
  transition: ({ phase, first }, value) => {
    if (phase === 'edge') {
      if (value === OFF) return { phase: 'skip1', first: 0 };
      if (value === ON) return { phase: 'first', first: 0 };
      return undefined;
    }
    if (value < 1 || value > 9) return undefined;
    if (phase === 'skip1') return { phase: 'skip2', first: 0 };
    if (phase === 'skip2') return { phase: 'done', first: 0 };
    if (phase === 'first') return { phase: 'second', first: value };
    if (phase === 'second') {
      return Math.abs(value - first) >= 4 ? { phase: 'done', first: 0 } : undefined;
    }
    return undefined;
  },
  accept: ({ phase }) => phase === 'done',
}, shape);

const gridEdges = allCells.flatMap((c) => {
  const edges = [];
  const right = graph.step(c, 0, 1);
  if (right) edges.push([c, right]);
  const down = graph.step(c, 1, 0);
  if (down) edges.push([c, down]);
  return edges;
});
const pathWhispers = gridEdges.map(
  ([u, v]) => new NFA(whisperEdgeSpec, 'path-whisper', edgeNode(u, v), u, v),
);

return [
  shape,
  labelVar,
  gridDigits,
  ...anchors,
  ...labelConnectivity,
  noTouchHoriz,
  noTouchVert,
  no2x2Water,
  ...lavenderSizes,
  ...lavenderDigits,
  ...flagProductEquality,
  pathVar,
  pathDomain,
  pathCorners,
  ...pathEndpoints,
  ...pathDegrees,
  pathConnectivity,
  ...pathVisitsBoxes,
  ...pathWaterOnly,
  ...pathWhispers,
];
