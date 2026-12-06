// Title: Vignettes
// Author: zetamath
// Video: https://www.youtube.com/watch?v=PBmVXzQcpR0
// Source: https://app.crackingthecryptic.com/sudoku/LLTqgTJ682

// Six 6x6 sub-grids on a 15x22 canvas with 1-cell light-grey framing borders:
// 1) Normal 6x6 sudoku rules (digits 1-6 once per row, column, and 2x3 box)
//    apply to each sub-grid. Framing cells outside the six sub-grids hold 0.
// 2) Standard rules (no negative constraints) apply per sub-grid to effective
//    values: Kropki dots (top-left), XV (top-middle), Arrows (top-right),
//    Renban (bottom-left), German Whispers with difference >= 5 (bottom-middle),
//    and Killer cages (bottom-right).
// 3) In each sub-grid, one cell per row, column, and 2x3 box holds a doubler
//    that doubles that cell's value for all clues.
// 4) No two sub-grids have a doubler in the same relative cell position.

const shape = new Shape('15x22', '0-6', 'Raw');
const boardGraph = cellGraph(shape);
const subGraph = cellGraph('6x6');

// Six 6x6 sub-grids, each with its canvas origin [r0, c0] (1-based) and a
// parallel 6x6 doubler multiplier overlay (1 = normal, 2 = doubled).
const GRIDS = {
  kropki:   { r0: 2, c0: 2,  doublers: subGraph.makeOverlay('VDA'), label: 'kropki doublers' },
  xv:       { r0: 2, c0: 9,  doublers: subGraph.makeOverlay('VDB'), label: 'xv doublers' },
  arrows:   { r0: 2, c0: 16, doublers: subGraph.makeOverlay('VDC'), label: 'arrow doublers' },
  renban:   { r0: 9, c0: 2,  doublers: subGraph.makeOverlay('VDD'), label: 'renban doublers' },
  whispers: { r0: 9, c0: 9,  doublers: subGraph.makeOverlay('VDE'), label: 'whisper doublers' },
  killer:   { r0: 9, c0: 16, doublers: subGraph.makeOverlay('VDF'), label: 'killer doublers' },
};
const ALL_GRIDS = Object.values(GRIDS);

const toCanvas = (grid, localCell) => {
  const { row, col } = parseCellId(localCell);
  return makeCellId(grid.r0 + row - 1, grid.c0 + col - 1);
};

const inAnyGrid = (r, c) => ALL_GRIDS.some(
  ({ r0, c0 }) => r >= r0 && r < r0 + 6 && c >= c0 && c < c0 + 6,
);

// Interleave [digitCell, doublerFlagCell, ...] for canvas [r, c] coordinates.
const withDoublers = (grid, coords) => coords.flatMap(([r, c]) => [
  makeCellId(r, c),
  grid.doublers.at(makeCellId(r - grid.r0 + 1, c - grid.c0 + 1)),
]);

// Pin all 114 light-grey framing/separator cells to 0.
const framingCells = boardGraph.cells().filter(cell => {
  const { row, col } = parseCellId(cell);
  return !inAnyGrid(row, col);
});
const framing = new Replicate(
  [new Given(framingCells[0], 0)],
  Replicate.encodeTargetCells(framingCells, framingCells[0], boardGraph),
  framingCells[0],
);

// Normal 6x6 sudoku houses: each row, column, and 2x3 box holds 1-6 (excluding 0).
const sudokuHouses = ALL_GRIDS.flatMap(grid =>
  subGraph.rowsColumnsBoxes().map(house =>
    new ContainExact('1_2_3_4_5_6', ...house.map(lc => toCanvas(grid, lc))),
  ),
);

// Doubler overlay declarations, binary {1, 2} domains, one doubler per house
// (sum of five 1s and one 2 = 7), and disjoint positions across the six grids
// (36 doublers into 36 relative positions with <= 1 each => exactly one 2 per
// relative position, sum = 7).
const doublerVars = ALL_GRIDS.map(g => g.doublers.toVar(g.label));
const doublerDomains = ALL_GRIDS.map(g =>
  g.doublers.makeReplicate(new Given(g.doublers.at('R1C1'), 1, 2)),
);
const doublerHouses = ALL_GRIDS.flatMap(g =>
  subGraph.rowsColumnsBoxes().map(house => new Sum(7, ...g.doublers.at(house))),
);
const doublerDisjoint = subGraph.cells().map(lc =>
  new Sum(7, ...ALL_GRIDS.map(g => g.doublers.at(lc))),
);

// NFA over [a, flagA, b, flagB] enforcing pred(a * flagA, b * flagB).
// Phases: 'a_d' reads digit a (1..6), 'a_f' reads multiplier (1..2) -> effA,
// 'b_d' reads digit b (1..6), 'b_f' reads multiplier and checks pred -> 'done'.
const makeEffPairNfa = (pred) => NFA.encodeSpec({
  startState: { phase: 'a_d' },
  transition: (state, v) => {
    if (state.phase === 'a_d') return v >= 1 ? { phase: 'a_f', d: v } : undefined;
    if (state.phase === 'a_f') {
      return (v === 1 || v === 2) ? { phase: 'b_d', effA: state.d * v } : undefined;
    }
    if (state.phase === 'b_d') {
      return v >= 1 ? { phase: 'b_f', effA: state.effA, d: v } : undefined;
    }
    if (state.phase === 'b_f') {
      return (v === 1 || v === 2) && pred(state.effA, state.d * v)
        ? { phase: 'done' }
        : undefined;
    }
    return undefined;
  },
  accept: ({ phase }) => phase === 'done',
}, shape);

const blackDotSpec = makeEffPairNfa((a, b) => a === 2 * b || b === 2 * a);
const whiteDotSpec = makeEffPairNfa((a, b) => Math.abs(a - b) === 1);
const vSumSpec = makeEffPairNfa((a, b) => a + b === 5);
const xSumSpec = makeEffPairNfa((a, b) => a + b === 10);

// NFA over [bulb, flagBulb, arm1, flagArm1, ...]: effective arm values sum to
// effective bulb value. Phases: 'bulb_d'/'bulb_f' set remaining sum rem = bulb*f;
// 'arm_d'/'arm_f' subtract each arm cell's effective value, rejecting rem < 0.
const arrowSpec = NFA.encodeSpec({
  startState: { phase: 'bulb_d' },
  transition: (state, v) => {
    if (state.phase === 'bulb_d') return v >= 1 ? { phase: 'bulb_f', d: v } : undefined;
    if (state.phase === 'bulb_f') {
      return (v === 1 || v === 2) ? { phase: 'arm_d', rem: state.d * v } : undefined;
    }
    if (state.phase === 'arm_d') {
      return v >= 1 && v <= state.rem ? { phase: 'arm_f', rem: state.rem, d: v } : undefined;
    }
    if (state.phase === 'arm_f') {
      if (v !== 1 && v !== 2) return undefined;
      const nextRem = state.rem - state.d * v;
      return nextRem >= 0 ? { phase: 'arm_d', rem: nextRem } : undefined;
    }
    return undefined;
  },
  accept: ({ phase, rem }) => phase === 'arm_d' && rem === 0,
}, shape);

// NFA over [c1, f1, ..., cL, fL] requiring L distinct consecutive effective
// values. Phases: 'd' carries bitmask of seen effective values (bits 1..12);
// 'f' multiplies d by flag, rejects duplicate bits or span >= len. Accepting
// with popcount(mask) === len and span <= len - 1 forces L consecutive values.
const popcount = (m) => {
  let n = 0;
  for (let x = m; x; x &= x - 1) n++;
  return n;
};
const bitSpan = (m) => {
  let lo = 0;
  while (((m >> lo) & 1) === 0) lo++;
  let hi = 12;
  while (((m >> hi) & 1) === 0) hi--;
  return hi - lo;
};
const makeRenbanSpec = (len) => NFA.encodeSpec({
  startState: { phase: 'd', mask: 0 },
  transition: (state, v) => {
    if (state.phase === 'd') return v >= 1 ? { phase: 'f', mask: state.mask, d: v } : undefined;
    if (state.phase === 'f') {
      if (v !== 1 && v !== 2) return undefined;
      const bit = 1 << (state.d * v);
      if (state.mask & bit) return undefined;
      const nextMask = state.mask | bit;
      if (bitSpan(nextMask) >= len) return undefined;
      return { phase: 'd', mask: nextMask };
    }
    return undefined;
  },
  accept: ({ phase, mask }) => phase === 'd' && popcount(mask) === len,
}, shape);

const renbanSpecs = new Map([3, 4, 5].map(len => [len, makeRenbanSpec(len)]));

// NFA over [c1, f1, ..., cK, fK]: adjacent effective values differ by >= 5.
// Phases: 'd' carries previous effective value (null before first cell);
// 'f' multiplies d by flag and checks |eff - prev| >= 5.
const whisperSpec = NFA.encodeSpec({
  startState: { phase: 'd', prev: null },
  transition: (state, v) => {
    if (state.phase === 'd') return v >= 1 ? { phase: 'f', prev: state.prev, d: v } : undefined;
    if (state.phase === 'f') {
      if (v !== 1 && v !== 2) return undefined;
      const eff = state.d * v;
      if (state.prev !== null && Math.abs(eff - state.prev) < 5) return undefined;
      return { phase: 'd', prev: eff };
    }
    return undefined;
  },
  accept: ({ phase, prev }) => phase === 'd' && prev !== null,
}, shape);

// NFA over [c1, f1, ..., cK, fK]: effective values sum to total (effective
// values may repeat per the rules example; every cage lies in a single row or
// column, so digit distinctness is already enforced by the 6x6 houses).
const makeCageSumSpec = (total) => NFA.encodeSpec({
  startState: { phase: 'd', sum: 0 },
  transition: (state, v) => {
    if (state.phase === 'd') {
      return v >= 1 && state.sum + v <= total ? { phase: 'f', sum: state.sum, d: v } : undefined;
    }
    if (state.phase === 'f') {
      if (v !== 1 && v !== 2) return undefined;
      const nextSum = state.sum + state.d * v;
      return nextSum <= total ? { phase: 'd', sum: nextSum } : undefined;
    }
    return undefined;
  },
  accept: ({ phase, sum }) => phase === 'd' && sum === total,
}, shape);

// Grid 1 (Top-Left): Kropki black and white edge dots from drawn dot overlays.
const BLACK_DOTS = [
  [[3, 6], [3, 7]],
  [[2, 2], [3, 2]],
  [[5, 2], [6, 2]],
  [[7, 2], [7, 3]],
];
const WHITE_DOTS = [
  [[3, 3], [3, 4]],
  [[2, 5], [3, 5]],
  [[3, 6], [4, 6]],
  [[4, 6], [5, 6]],
  [[4, 7], [5, 7]],
  [[7, 6], [7, 7]],
  [[6, 4], [7, 4]],
  [[6, 3], [6, 4]],
];
const kropkiClues = [
  ...BLACK_DOTS.map(pair => new NFA(blackDotSpec, 'BlackDot', withDoublers(GRIDS.kropki, pair))),
  ...WHITE_DOTS.map(pair => new NFA(whiteDotSpec, 'WhiteDot', withDoublers(GRIDS.kropki, pair))),
];

// Grid 2 (Top-Middle): V and X dominoes from drawn text overlays.
const V_PAIRS = [
  [[5, 9], [6, 9]],
  [[5, 11], [6, 11]],
  [[5, 13], [6, 13]],
  [[3, 13], [3, 14]],
];
const X_PAIRS = [
  [[7, 11], [7, 12]],
  [[2, 14], [3, 14]],
  [[2, 11], [3, 11]],
  [[3, 9], [4, 9]],
];
const xvClues = [
  ...V_PAIRS.map(pair => new NFA(vSumSpec, 'V', withDoublers(GRIDS.xv, pair))),
  ...X_PAIRS.map(pair => new NFA(xSumSpec, 'X', withDoublers(GRIDS.xv, pair))),
];

// Grid 3 (Top-Right): Arrows [bulb, ...arm] from drawn circle underlays and arrow shafts.
const ARROWS = [
  [[2, 18], [3, 17], [4, 16]],
  [[4, 17], [4, 18], [4, 19], [4, 20]],
  [[4, 17], [5, 18], [5, 19]],
  [[7, 17], [7, 16], [6, 16], [5, 17]],
  [[7, 17], [7, 18], [7, 19], [6, 20]],
  [[2, 21], [3, 21], [4, 21]],
  [[3, 20], [2, 20], [3, 19], [3, 18]],
];
const arrowClues = ARROWS.map(
  cells => new NFA(arrowSpec, 'Arrow', withDoublers(GRIDS.arrows, cells)),
);

// Grid 4 (Bottom-Left): Purple Renban lines from drawn purple strokes.
const RENBANS = [
  [[12, 3], [11, 3], [10, 2], [10, 3], [10, 4]],
  [[9, 3], [9, 4], [10, 5], [10, 6]],
  [[10, 7], [11, 6], [12, 5]],
  [[11, 7], [12, 7], [13, 7]],
  [[13, 3], [14, 3], [14, 4]],
];
const renbanClues = RENBANS.map(
  cells => new NFA(renbanSpecs.get(cells.length), 'Renban', withDoublers(GRIDS.renban, cells)),
);

// Grid 5 (Bottom-Middle): Green German Whisper lines (diff >= 5) from drawn green strokes.
const WHISPERS = [
  [[10, 9], [9, 10]],
  [[10, 10], [11, 10]],
  [[9, 11], [10, 11], [11, 12], [12, 11], [13, 11]],
  [[11, 12], [10, 13]],
  [[10, 11], [9, 12]],
  [[13, 10], [14, 9], [14, 10]],
  [[14, 12], [13, 13], [12, 14]],
];
const whisperClues = WHISPERS.map(
  cells => new NFA(whisperSpec, 'Whisper5', withDoublers(GRIDS.whispers, cells)),
);

// Grid 6 (Bottom-Right): Killer cages [total, cells] from drawn dashed cages.
const KILLER_CAGES = [
  [7,  [[9, 17], [10, 17], [11, 17]]],
  [11, [[10, 18], [11, 18], [12, 18]]],
  [15, [[13, 16], [13, 17], [13, 18]]],
  [6,  [[11, 19], [12, 19]]],
  [10, [[10, 19], [10, 20], [10, 21]]],
  [10, [[12, 20], [13, 20], [14, 20]]],
];
const cageSpecs = new Map([...new Set(KILLER_CAGES.map(([t]) => t))].map(
  t => [t, makeCageSumSpec(t)],
));
const killerClues = KILLER_CAGES.map(
  ([total, cells]) => new NFA(cageSpecs.get(total), `Cage${total}`, withDoublers(GRIDS.killer, cells)),
);

return [
  shape,
  ...doublerVars,
  framing,
  ...sudokuHouses,
  ...doublerDomains,
  ...doublerHouses,
  ...doublerDisjoint,
  ...kropkiClues,
  ...xvClues,
  ...arrowClues,
  ...renbanClues,
  ...whisperClues,
  ...killerClues,
];
