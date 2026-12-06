// Title: Vignettes
// Author: zetamath
// Video: https://www.youtube.com/watch?v=cmvpFxLANoQ
// Source: https://app.crackingthecryptic.com/sudoku/LLTqgTJ682

// Six 6x6 Sudokus (digits 1-6, 2x3 boxes) laid out in a 2x3 arrangement on a
// 15x22 canvas with 1-cell decorative grey borders (pinned to 0).
// Each grid has one doubler per row, column, and 2x3 box; a doubler counts for
// twice its digit in clues. Across the six grids, no two puzzles place a
// doubler in the same relative cell (hence by pigeonhole every relative cell
// holds a doubler in exactly one of the six grids).
// Variants by grid (no negative constraints):
//   Grid 1 (TL): Kropki white (diff 1) and black (1:2 ratio) dots.
//   Grid 2 (TM): XV clues (V sums to 5, X sums to 10).
//   Grid 3 (TR): Arrows (arm sums to bulb).
//   Grid 4 (BL): Renban lines (distinct consecutive effective values).
//   Grid 5 (BM): German Whispers lines (adjacent effective values differ >= 5).
//   Grid 6 (BR): Killer cages (effective values sum to total; digits distinct,
//                effective values may repeat per the rules' 4 + doubled-2 = 8
//                example, and each cage lies inside one row or column).

const shape = new Shape('15x22', '0-6', 'Raw');
const g6 = cellGraph('6x6');

// Origins [row0, col0] (1-indexed canvas coords) and doubler-flag overlays
// (value 1 = normal cell, 2 = doubler) for the six 6x6 sub-grids.
const GRIDS = [
  { origin: [2, 2], prefix: 'VA', label: 'kropki doublers' },
  { origin: [2, 9], prefix: 'VB', label: 'xv doublers' },
  { origin: [2, 16], prefix: 'VC', label: 'arrow doublers' },
  { origin: [9, 2], prefix: 'VD', label: 'renban doublers' },
  { origin: [9, 9], prefix: 'VE', label: 'whisper doublers' },
  { origin: [9, 16], prefix: 'VF', label: 'killer doublers' },
];
const overlays = GRIDS.map(({ prefix }) => g6.makeOverlay(prefix));

const gridCell = (g, r, c) =>
  makeCellId(GRIDS[g].origin[0] + r - 1, GRIDS[g].origin[1] + c - 1);
const flagCell = (g, r, c) => overlays[g].at(makeCellId(r, c));
const withFlags = (g, coords) =>
  coords.flatMap(([r, c]) => [gridCell(g, r, c), flagCell(g, r, c)]);

const inAnyGrid = (r, c) => GRIDS.some(({ origin: [r0, c0] }) =>
  r >= r0 && r < r0 + 6 && c >= c0 && c < c0 + 6);

// Pin the 114 decorative grey border/separator cells to 0.
const canvasGraph = cellGraph(shape);
const borderCells = canvasGraph.cells().filter(cell => {
  const { row, col } = parseCellId(cell);
  return !inAnyGrid(row, col);
});
const borderPins = new Replicate(
  [new Given(borderCells[0], 0)],
  Replicate.encodeTargetCells(borderCells, borderCells[0], canvasGraph),
  borderCells[0],
);

// Normal 6x6 Sudoku houses (rows, columns, 2x3 boxes) for all six grids;
// ContainExact('1_2_3_4_5_6', ...) also excludes 0 from playable cells.
const localHouses = g6.rowsColumnsBoxes();
const sudokuHouses = GRIDS.flatMap(({ origin: [r0, c0] }) =>
  localHouses.map(house => new ContainExact(
    '1_2_3_4_5_6',
    ...house.map(cell => {
      const { row, col } = parseCellId(cell);
      return makeCellId(r0 + row - 1, c0 + col - 1);
    }),
  )),
);

// Doubler overlays: each cell holds 1 (normal) or 2 (doubler).
const doublerVars = GRIDS.map(({ label }, i) => overlays[i].toVar(label));
const doublerDomains = overlays.map(ov =>
  ov.makeReplicate(new Given(ov.at('R1C1'), 1, 2)),
);

// One doubler per row, column, and 2x3 box in each grid: sum of six {1,2}
// flags equals 7 iff exactly one cell is 2.
const doublerHouseSums = overlays.flatMap(ov =>
  localHouses.map(house => new Sum(7, ...ov.at(house))),
);

// Rule 4: across the six grids, no two puzzles share a doubler position
// (6 grids x 6 doublers = 36 positions => exactly one 2 per local cell).
const crossGridDoublers = g6.cells().map(cell =>
  new Sum(7, ...overlays.map(ov => ov.at(cell))),
);

// Pairwise effective-value NFA over [d1, f1, d2, f2].
// Phases: d1 -> f1 (records v1 = d1*f1) -> d2 -> f2 (checks pred(v1, d2*f2)) -> done.
const pairEffSpec = (pred) => NFA.encodeSpec({
  startState: { phase: 'd1', v1: 0, d: 0 },
  transition: ({ phase, v1, d }, val) => {
    if (phase === 'd1') return val >= 1 && val <= 6 ? { phase: 'f1', v1: 0, d: val } : undefined;
    if (phase === 'f1') return val === 1 || val === 2 ? { phase: 'd2', v1: d * val, d: 0 } : undefined;
    if (phase === 'd2') return val >= 1 && val <= 6 ? { phase: 'f2', v1, d: val } : undefined;
    if (phase === 'f2') {
      if (val !== 1 && val !== 2) return undefined;
      return pred(v1, d * val) ? { phase: 'done', v1: 0, d: 0 } : undefined;
    }
    return undefined;
  },
  accept: ({ phase }) => phase === 'done',
}, shape);

// Arrow effective-value NFA over [bulbD, bulbF, arm1D, arm1F, ...].
// Reads bulb effective value into rem, then subtracts each arm cell's effective
// value; accepts when rem reaches 0 after the final arm flag.
const arrowSpec = NFA.encodeSpec({
  startState: { phase: 'bulbD', rem: 0, d: 0 },
  transition: ({ phase, rem, d }, val) => {
    if (phase === 'bulbD') return val >= 1 && val <= 6 ? { phase: 'bulbF', rem: 0, d: val } : undefined;
    if (phase === 'bulbF') return val === 1 || val === 2 ? { phase: 'armD', rem: d * val, d: 0 } : undefined;
    if (phase === 'armD') return val >= 1 && val <= 6 && val <= rem ? { phase: 'armF', rem, d: val } : undefined;
    if (phase === 'armF') {
      if (val !== 1 && val !== 2) return undefined;
      const nextRem = rem - d * val;
      return nextRem >= 0 ? { phase: 'armD', rem: nextRem, d: 0 } : undefined;
    }
    return undefined;
  },
  accept: ({ phase, rem }) => phase === 'armD' && rem === 0,
}, shape);

// Killer-cage effective-sum NFA over [d1, f1, ...]; counts down from total to 0.
const cageSumSpec = (total) => NFA.encodeSpec({
  startState: { phase: 'd', rem: total, d: 0 },
  transition: ({ phase, rem, d }, val) => {
    if (phase === 'd') return val >= 1 && val <= 6 && val <= rem ? { phase: 'f', rem, d: val } : undefined;
    if (phase === 'f') {
      if (val !== 1 && val !== 2) return undefined;
      const nextRem = rem - d * val;
      return nextRem >= 0 ? { phase: 'd', rem: nextRem, d: 0 } : undefined;
    }
    return undefined;
  },
  accept: ({ phase, rem }) => phase === 'd' && rem === 0,
}, shape);

// Renban effective-value NFA over [d1, f1, ..., dL, fL].
// Tracks seen effective values (bitmask), count, min, and max; rejects duplicate
// effective values or spans >= len, accepting when all len values are distinct
// and consecutive.
const renbanEffSpec = (len) => NFA.encodeSpec({
  startState: { phase: 'd', mask: 0, count: 0, min: 99, max: 0, d: 0 },
  transition: ({ phase, mask, count, min, max, d }, val) => {
    if (phase === 'd') return val >= 1 && val <= 6 ? { phase: 'f', mask, count, min, max, d: val } : undefined;
    if (phase === 'f') {
      if (val !== 1 && val !== 2) return undefined;
      const eff = d * val;
      const bit = 1 << eff;
      if ((mask & bit) !== 0) return undefined;
      const nextMin = Math.min(min, eff);
      const nextMax = Math.max(max, eff);
      const nextCount = count + 1;
      if (nextMax - nextMin >= len || nextCount > len) return undefined;
      return { phase: 'd', mask: mask | bit, count: nextCount, min: nextMin, max: nextMax, d: 0 };
    }
    return undefined;
  },
  accept: ({ phase, count, min, max }) => phase === 'd' && count === len && max - min === len - 1,
}, shape);

// Grid 1 (TL): Kropki dot edge pairs from the 4 black and 8 white dot overlays.
const blackDotSpec = pairEffSpec((a, b) => a === 2 * b || b === 2 * a);
const whiteDotSpec = pairEffSpec((a, b) => Math.abs(a - b) === 1);
const BLACK_DOTS = [
  [[1, 1], [2, 1]], [[2, 5], [2, 6]], [[4, 1], [5, 1]], [[6, 1], [6, 2]],
];
const WHITE_DOTS = [
  [[1, 4], [2, 4]], [[2, 2], [2, 3]], [[2, 5], [3, 5]], [[3, 5], [4, 5]],
  [[3, 6], [4, 6]], [[5, 2], [5, 3]], [[5, 3], [6, 3]], [[6, 5], [6, 6]],
];
const kropkiClues = [
  ...BLACK_DOTS.map(pair => new NFA(blackDotSpec, 'black dot', withFlags(0, pair))),
  ...WHITE_DOTS.map(pair => new NFA(whiteDotSpec, 'white dot', withFlags(0, pair))),
];

// Grid 2 (TM): XV edge pairs from the 4 V and 4 X text overlays.
const vSpec = pairEffSpec((a, b) => a + b === 5);
const xSpec = pairEffSpec((a, b) => a + b === 10);
const V_EDGES = [
  [[2, 5], [2, 6]], [[4, 1], [5, 1]], [[4, 3], [5, 3]], [[4, 5], [5, 5]],
];
const X_EDGES = [
  [[1, 3], [2, 3]], [[1, 6], [2, 6]], [[2, 1], [3, 1]], [[6, 3], [6, 4]],
];
const xvClues = [
  ...V_EDGES.map(pair => new NFA(vSpec, 'V', withFlags(1, pair))),
  ...X_EDGES.map(pair => new NFA(xSpec, 'X', withFlags(1, pair))),
];

// Grid 3 (TR): 7 arrows [bulb, ...arm] from the 5 circular bulbs and 7 arrow strokes.
const ARROWS = [
  [[1, 3], [2, 2], [3, 1]],
  [[3, 2], [3, 3], [3, 4], [3, 5]],
  [[3, 2], [4, 3], [4, 4]],
  [[6, 2], [6, 1], [5, 1], [4, 2]],
  [[6, 2], [6, 3], [6, 4], [5, 5]],
  [[1, 6], [2, 6], [3, 6]],
  [[2, 5], [1, 5], [2, 4], [2, 3]],
];
const arrowClues = ARROWS.map(cells => new NFA(arrowSpec, 'arrow', withFlags(2, cells)));

// Grid 4 (BL): 5 purple Renban lines.
const RENBANS = [
  [[4, 2], [3, 2], [2, 1], [2, 2], [2, 3]],
  [[1, 2], [1, 3], [2, 4], [2, 5]],
  [[2, 6], [3, 5], [4, 4]],
  [[3, 6], [4, 6], [5, 6]],
  [[5, 2], [6, 2], [6, 3]],
];
const renbanSpecs = new Map([3, 4, 5].map(len => [len, renbanEffSpec(len)]));
const renbanClues = RENBANS.map(cells =>
  new NFA(renbanSpecs.get(cells.length), 'renban', withFlags(3, cells)),
);

// Grid 5 (BM): 7 green German Whispers strokes (expanded into consecutive edges).
const WHISPER_STROKES = [
  [[2, 1], [1, 2]],
  [[2, 2], [3, 2]],
  [[1, 3], [2, 3], [3, 4], [4, 3], [5, 3]],
  [[3, 4], [2, 5]],
  [[2, 3], [1, 4]],
  [[5, 2], [6, 1], [6, 2]],
  [[6, 4], [5, 5], [4, 6]],
];
const whisperSpec = pairEffSpec((a, b) => Math.abs(a - b) >= 5);
const whisperClues = WHISPER_STROKES.flatMap(stroke =>
  stroke.slice(0, -1).map((a, i) =>
    new NFA(whisperSpec, 'whisper', withFlags(4, [a, stroke[i + 1]])),
  ),
);

// Grid 6 (BR): 6 killer cages [total, cells]. Each cage lies within a single
// row or column so 6x6 Sudoku already forbids repeated digits.
const KILLER_CAGES = [
  [7, [[1, 2], [2, 2], [3, 2]]],
  [11, [[2, 3], [3, 3], [4, 3]]],
  [15, [[5, 1], [5, 2], [5, 3]]],
  [6, [[3, 4], [4, 4]]],
  [10, [[2, 4], [2, 5], [2, 6]]],
  [10, [[4, 5], [5, 5], [6, 5]]],
];
const cageSpecs = new Map([6, 7, 10, 11, 15].map(t => [t, cageSumSpec(t)]));
const killerClues = KILLER_CAGES.map(([total, cells]) =>
  new NFA(cageSpecs.get(total), `cage ${total}`, withFlags(5, cells)),
);

return [
  shape,
  borderPins,
  ...sudokuHouses,
  ...doublerVars,
  ...doublerDomains,
  ...doublerHouseSums,
  ...crossGridDoublers,
  ...kropkiClues,
  ...xvClues,
  ...arrowClues,
  ...renbanClues,
  ...whisperClues,
  ...killerClues,
];
