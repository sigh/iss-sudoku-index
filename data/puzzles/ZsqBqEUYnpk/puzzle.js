// Title: NOT ON
// Author: Marty Sears
// Video: https://www.youtube.com/watch?v=ZsqBqEUYnpk
// Source: https://sudokupad.app/9rwnig6n8g

// Rules encoded below:
//   Normal sudoku. Draw a single snaking line connecting two cells (to be
//   discovered) that forms a palindrome (its digit sequence reads the same in
//   either direction). The line passes through cell centres and may move both
//   orthogonally and diagonally, but may not branch or cross itself.
//   ARROWS: A digit on an arrow counts how many cells it sees in the indicated
//   direction that are NOT ON the palindrome (excluding the arrow cell).
//   CAGES: Digits in a cage do not repeat, and the corner clue is the sum of
//   any digits in the cage that are NOT ON the palindrome.
// Nothing is omitted.
//
// Model:
//   The path lives on explicit edge Vars -- horizontal (VEH), vertical (VEV),
//   and one per 2x2 block for both diagonals (VED) -- so two path cells may be
//   adjacent without being joined, while a single 2x2 diagonal Var forbids the
//   two diagonals of a block from crossing. Each on-path cell holds a level K
//   equal to its distance in cells from the nearer endpoint, split base-7
//   across VH and VL. Level 1 sits exclusively on the two degree-1 endpoints;
//   joined cells differ by at most 1 level, and every interior cell (K >= 2)
//   has a joined neighbour at level K - 1. That excludes all closed cycles (a
//   cycle's minimum-level cell would lack a lower neighbour) and pins K(i) =
//   min(i, L + 1 - i) along the single path (for both odd and even lengths),
//   so two cells share a level iff they are palindrome mirror partners.

const NV = 9;
const OFF = 1, END = 2, BODY = 3;         // VS: cell membership
const E_OFF = 1, E_ON = 2;                // VEH, VEV: orthogonal edge active
const D_NONE = 1, D_BACK = 2, D_SLASH = 3; // VED: 2x2 block diagonal (\ or /)
const BASE = 7;                           // K = BASE * (VH - 1) + VL
const MAX_LEVEL = 41;                     // ceil(81 / 2) covers any path length 2..81
const MAX_HIGH = Math.ceil(MAX_LEVEL / BASE);
const NO_LEVEL = 9;                       // VH/VL value for off-path cells

const graph = cellGraph('9x9');
const gridCells = graph.cells();
const membership = graph.makeOverlay('VS');
const levelHigh = graph.makeOverlay('VH');
const levelLow = graph.makeOverlay('VL');
// Orthogonal edges indexed by top/left cell; 2x2 diagonals by top-left cell.
const hStep = new Var('EH', 'horizontal path edges', '9x8');
const vStep = new Var('EV', 'vertical path edges', '8x9');
const dStep = new Var('ED', 'diagonal path edges', '8x8');

// Drawn cages (total, cells), transcribed from the printed grid.
const CAGES = [
  [43, ['R4C7', 'R4C8', 'R4C9', 'R5C7', 'R5C8', 'R5C9', 'R6C7', 'R6C8', 'R6C9']],
  [15, ['R7C5', 'R7C6', 'R8C6']],
  [19, ['R7C3', 'R8C3', 'R9C3']],
  [41, ['R5C3', 'R5C4', 'R5C5', 'R5C6', 'R6C3', 'R6C4', 'R6C5', 'R6C6']],
  [8, ['R4C4', 'R4C5', 'R4C6']],
  [22, ['R1C3', 'R2C3', 'R3C2', 'R3C3']],
  [13, ['R3C5', 'R3C6', 'R3C7']],
  [8, ['R1C6', 'R2C6']],
  [6, ['R1C7', 'R1C8']],
  [8, ['R5C1', 'R6C1']],
  [4, ['R5C2', 'R6C2', 'R7C2']],
  [12, ['R8C8', 'R8C9', 'R9C8']],
  [11, ['R9C1', 'R9C2']],
];

// Drawn single-cell arrows (cell, [dRow, dCol]), transcribed from the printed grid.
const ARROWS = [
  ['R7C5', [0, 1]],
  ['R7C6', [0, 1]],
  ['R7C3', [0, 1]],
  ['R8C3', [0, 1]],
  ['R4C3', [1, 0]],
  ['R1C2', [1, 0]],
  ['R7C8', [0, -1]],
  ['R7C9', [0, -1]],
  ['R1C7', [0, -1]],
  ['R1C1', [1, 0]],
];

const rayFrom = (origin, dRow, dCol) => {
  const cells = [];
  let cur = graph.step(origin, dRow, dCol);
  while (cur !== null) {
    cells.push(cur);
    cur = graph.step(cur, dRow, dCol);
  }
  return cells;
};

// Incident edges split into two groups by the Var value that marks them active:
//   val2: orthogonal edges (E_ON = 2) and NW/SE diagonals (D_BACK = 2).
//   val3: NE/SW diagonals (D_SLASH = 3).
const edgesAround = cell => {
  const { row, col } = parseCellId(cell);
  const val2 = [];
  const val3 = [];
  if (col > 1) val2.push({ next: makeCellId(row, col - 1), edge: hStep.cell(row, col - 1) });
  if (col < 9) val2.push({ next: makeCellId(row, col + 1), edge: hStep.cell(row, col) });
  if (row > 1) val2.push({ next: makeCellId(row - 1, col), edge: vStep.cell(row - 1, col) });
  if (row < 9) val2.push({ next: makeCellId(row + 1, col), edge: vStep.cell(row, col) });
  if (row > 1 && col > 1) val2.push({ next: makeCellId(row - 1, col - 1), edge: dStep.cell(row - 1, col - 1) });
  if (row < 9 && col < 9) val2.push({ next: makeCellId(row + 1, col + 1), edge: dStep.cell(row, col) });
  if (row > 1 && col < 9) val3.push({ next: makeCellId(row - 1, col + 1), edge: dStep.cell(row - 1, col) });
  if (row < 9 && col > 1) val3.push({ next: makeCellId(row + 1, col - 1), edge: dStep.cell(row, col - 1) });
  return { val2, val3 };
};

// --- Domains ---------------------------------------------------------------

const domains = [
  membership.makeReplicate(new Given(membership.cells()[0], OFF, END, BODY)),
  levelHigh.makeReplicate(new Given(levelHigh.cells()[0], 1, 2, 3, 4, 5, 6, NO_LEVEL)),
  levelLow.makeReplicate(new Given(levelLow.cells()[0], 1, 2, 3, 4, 5, 6, 7, NO_LEVEL)),
  cellGraph('9x8').makeOverlay('VEH').makeReplicate(new Given(hStep.cell(1, 1), E_OFF, E_ON)),
  cellGraph('8x9').makeOverlay('VEV').makeReplicate(new Given(vStep.cell(1, 1), E_OFF, E_ON)),
  cellGraph('8x8').makeOverlay('VED').makeReplicate(new Given(dStep.cell(1, 1), D_NONE, D_BACK, D_SLASH)),
];

// --- Path degree and endpoints ---------------------------------------------

// Multi-segment per cell:
//   seg 0: [VS, VH, VL]
//   seg 1: incident edges active at value 2 (ortho + NW/SE)
//   seg 2 (when non-empty): incident edges active at value 3 (NE/SW)
// Enforces: OFF has NO_LEVEL and degree 0; END has K=1 and degree 1; BODY has
// K in 2..MAX_LEVEL and degree 2.
const degreeMachine = NFA.encodeSpec({
  startState: { phase: 's' },
  transition: (st, v) => {
    if (v === SEGMENT_BREAK) {
      if (st.phase === 'offEnd') return { phase: 'off1' };
      if (st.phase === 'off1') return { phase: 'off2' };
      if (st.phase === 'onEnd') return { phase: 'e1', isEnd: st.isEnd, deg: 0 };
      if (st.phase === 'e1') return { phase: 'e2', isEnd: st.isEnd, deg: st.deg };
      return undefined;
    }
    switch (st.phase) {
      case 's':
        if (v === OFF) return { phase: 'offHi' };
        if (v === END) return { phase: 'hi', isEnd: true };
        if (v === BODY) return { phase: 'hi', isEnd: false };
        return undefined;
      case 'offHi': return v === NO_LEVEL ? { phase: 'offLo' } : undefined;
      case 'offLo': return v === NO_LEVEL ? { phase: 'offEnd' } : undefined;
      case 'off1': return v === E_ON ? undefined : st;
      case 'off2': return v === D_SLASH ? undefined : st;
      case 'hi':
        return v >= 1 && v <= MAX_HIGH ? { phase: 'lo', isEnd: st.isEnd, hi: v } : undefined;
      case 'lo': {
        if (v < 1 || v > BASE) return undefined;
        const k = BASE * (st.hi - 1) + v;
        if (k > MAX_LEVEL || (k === 1) !== st.isEnd) return undefined;
        return { phase: 'onEnd', isEnd: st.isEnd };
      }
      case 'e1': {
        if (v !== E_ON) return st;
        const deg = st.deg + 1;
        return deg > (st.isEnd ? 1 : 2) ? undefined : { phase: 'e1', isEnd: st.isEnd, deg };
      }
      case 'e2': {
        if (v !== D_SLASH) return st;
        const deg = st.deg + 1;
        return deg > (st.isEnd ? 1 : 2) ? undefined : { phase: 'e2', isEnd: st.isEnd, deg };
      }
    }
    return undefined;
  },
  accept: st => st.phase === 'off1' || st.phase === 'off2' ||
    ((st.phase === 'e1' || st.phase === 'e2') && st.deg === (st.isEnd ? 1 : 2)),
}, NV, { multiSegment: true });

const degreeRules = gridCells.map(cell => {
  const { val2, val3 } = edgesAround(cell);
  const segs = [
    [membership.at(cell), levelHigh.at(cell), levelLow.at(cell)],
    val2.map(e => e.edge),
  ];
  if (val3.length > 0) segs.push(val3.map(e => e.edge));
  return new NFA(degreeMachine, 'path degree', ...segs);
});

const twoEndpoints = new ContainExact(`${END}_${END}`, ...membership.cells());

// --- Path connectivity and mirror levels -----------------------------------

// Multi-segment per cell:
//   seg 0: [VH, VL]
//   seg 1: [edge, nVH, nVL, ...] for edges active at value 2
//   seg 2 (when non-empty): [edge, nVH, nVL, ...] for edges active at value 3
// Enforces: off-path cells sink; for on-path cells, every active neighbour
// differs by at most 1 in K, and K >= 2 has at least one active neighbour at
// K - 1.
const levelMachine = NFA.encodeSpec({
  startState: { phase: 'hi' },
  transition: (st, v) => {
    if (v === SEGMENT_BREAK) {
      if (st.phase === 'sink') return st;
      if (st.phase === 'seg0End') return { phase: 'edge', seg: 1, K: st.K, hasLower: st.hasLower };
      if (st.phase === 'edge' && st.seg === 1) return { phase: 'edge', seg: 2, K: st.K, hasLower: st.hasLower };
      return undefined;
    }
    switch (st.phase) {
      case 'sink': return st;
      case 'hi':
        if (v === NO_LEVEL) return { phase: 'offLo' };
        return v >= 1 && v <= MAX_HIGH ? { phase: 'lo', hi: v } : undefined;
      case 'offLo': return v === NO_LEVEL ? { phase: 'sink' } : undefined;
      case 'lo': {
        if (v < 1 || v > BASE) return undefined;
        const K = BASE * (st.hi - 1) + v;
        if (K > MAX_LEVEL) return undefined;
        return { phase: 'seg0End', K, hasLower: K === 1 };
      }
      case 'edge': {
        const active = st.seg === 1 ? E_ON : D_SLASH;
        return v === active
          ? { phase: 'nHi', seg: st.seg, K: st.K, hasLower: st.hasLower }
          : { phase: 'skipHi', seg: st.seg, K: st.K, hasLower: st.hasLower };
      }
      case 'skipHi': return { phase: 'skipLo', seg: st.seg, K: st.K, hasLower: st.hasLower };
      case 'skipLo': return { phase: 'edge', seg: st.seg, K: st.K, hasLower: st.hasLower };
      case 'nHi': {
        if (v < 1 || v > MAX_HIGH) return undefined;
        const minKn = BASE * (v - 1) + 1;
        const maxKn = Math.min(BASE * v, MAX_LEVEL);
        if (maxKn < st.K - 1 || minKn > st.K + 1) return undefined;
        return { phase: 'nLo', seg: st.seg, K: st.K, hasLower: st.hasLower, nHi: v };
      }
      case 'nLo': {
        if (v < 1 || v > BASE) return undefined;
        const Kn = BASE * (st.nHi - 1) + v;
        if (Kn > MAX_LEVEL || Math.abs(Kn - st.K) > 1) return undefined;
        return { phase: 'edge', seg: st.seg, K: st.K, hasLower: st.hasLower || Kn === st.K - 1 };
      }
    }
    return undefined;
  },
  accept: st => st.phase === 'sink' || (st.phase === 'edge' && st.hasLower),
}, NV, { multiSegment: true });

const levelRules = gridCells.map(cell => {
  const { val2, val3 } = edgesAround(cell);
  const segs = [
    [levelHigh.at(cell), levelLow.at(cell)],
    val2.flatMap(e => [e.edge, levelHigh.at(e.next), levelLow.at(e.next)]),
  ];
  if (val3.length > 0) {
    segs.push(val3.flatMap(e => [e.edge, levelHigh.at(e.next), levelLow.at(e.next)]));
  }
  return new NFA(levelMachine, 'path level', ...segs);
});

// --- Palindrome ------------------------------------------------------------

// One machine per level K in 1..MAX_LEVEL scanning (VH, VL, digit) over every
// grid cell: rejects a third cell at level K, and forces the two cells at
// level K to hold the same digit.
const palindromeLevelMachine = (high, low) => NFA.encodeSpec({
  startState: { phase: 'h', hit: false, count: 0, digit: 0 },
  transition: ({ phase, hit, count, digit }, v) => {
    if (phase === 'h') return { phase: 'l', hit: v === high, count, digit };
    if (phase === 'l') return { phase: 'd', hit: hit && v === low, count, digit };
    if (!hit) return { phase: 'h', hit: false, count, digit };
    if (count === 0) return { phase: 'h', hit: false, count: 1, digit: v };
    if (count === 1) {
      return v === digit ? { phase: 'h', hit: false, count: 2, digit: 0 } : undefined;
    }
    return undefined;
  },
  accept: st => st.phase === 'h',
}, NV);

const palindromeCells = gridCells.flatMap(cell => [levelHigh.at(cell), levelLow.at(cell), cell]);
const palindrome = Array.from({ length: MAX_LEVEL }, (_, i) => i + 1).map(level => {
  const high = Math.ceil(level / BASE);
  const low = (level - 1) % BASE + 1;
  return new NFA(palindromeLevelMachine(high, low), `palindrome level ${level}`, ...palindromeCells);
});

// --- Arrows ----------------------------------------------------------------

// Scans [arrow digit, VS of each cell along its ray]: digit equals count of OFF cells.
const arrowMachine = NFA.encodeSpec({
  startState: { target: null, count: 0 },
  transition: ({ target, count }, v) => {
    if (target === null) return { target: v, count: 0 };
    const next = count + (v === OFF ? 1 : 0);
    return next > target ? undefined : { target, count: next };
  },
  accept: ({ target, count }) => target !== null && count === target,
}, NV);

const arrowClues = ARROWS.map(([origin, [dRow, dCol]]) =>
  new NFA(arrowMachine, 'arrow not-on count', origin, ...membership.at(rayFrom(origin, dRow, dCol))));

// --- Cages -----------------------------------------------------------------

// Scans [VS, digit, ...] over a cage's cells: sum of digits where VS === OFF equals total.
const cageSumMachine = total => NFA.encodeSpec({
  startState: { phase: 's', sum: 0 },
  transition: (st, v) => {
    if (st.phase === 's') return { phase: 'd', isOff: v === OFF, sum: st.sum };
    if (!st.isOff) return { phase: 's', sum: st.sum };
    const next = st.sum + v;
    return next > total ? undefined : { phase: 's', sum: next };
  },
  accept: st => st.phase === 's' && st.sum === total,
}, NV);

// Only cages spanning multiple rows, columns, and boxes need an explicit
// AllDifferent; the others already sit inside a single sudoku house.
const inOneHouse = cells => {
  const coords = cells.map(parseCellId);
  const sameRow = coords.every(p => p.row === coords[0].row);
  const sameCol = coords.every(p => p.col === coords[0].col);
  const boxOf = p => Math.floor((p.row - 1) / 3) * 3 + Math.floor((p.col - 1) / 3);
  const sameBox = coords.every(p => boxOf(p) === boxOf(coords[0]));
  return sameRow || sameCol || sameBox;
};

const cageClues = CAGES.flatMap(([total, cells]) => [
  ...(inOneHouse(cells) ? [] : [new AllDifferent(...cells)]),
  new NFA(cageSumMachine(total), `cage not-on sum ${total}`,
    ...cells.flatMap(cell => [membership.at(cell), cell])),
]);

return [
  new Shape('9x9'),
  membership.toVar('palindrome membership'),
  levelHigh.toVar('palindrome level, high part'),
  levelLow.toVar('palindrome level, low part'),
  hStep,
  vStep,
  dStep,
  ...domains,
  twoEndpoints,
  ...degreeRules,
  ...levelRules,
  ...palindrome,
  ...arrowClues,
  ...cageClues,
];
