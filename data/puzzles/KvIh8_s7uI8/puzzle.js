// Title: 3x
// Author: Thenonymous
// Video: https://www.youtube.com/watch?v=KvIh8_s7uI8
// Source: https://sudokupad.app/a5bfwd81o6

// Rules encoded:
// - Sudoku: Place each digit 1-9 once in every row, column, and 3x3 box.
// - Triplers: Each row, column, and 3x3 box contains exactly one tripler cell.
//   The value of a tripler cell is 3 times its digit; each tripler cell contains
//   a different digit; the value of any other cell equals its digit.
// - X-Sums: An outside clue gives the sum of the first X values in its row or
//   column, read starting from the clue, where X is the first value. Since each
//   row/column has 9 cells, only X in 1..9 is valid (tripled 4..9 gives X >= 12).
// - Mod-3 lines: Every set of 3 consecutive cells along a teal mod-3 line
//   contains 3 values with different remainders when divided by 3.
//
// Drawn givens: R4C6=8, R5C7=9, R7C2=2, R8C3=5.
// Drawn outside X-Sum clues: left of R1 = 45, bottom of C4 = 14, bottom of C7 = 45.
// Drawn closed teal mod-3 lines:
// - R7C2-R8C3-R8C2-R7C2 (3 cells).
// - R9C2..R9C8-R8C9..R1C9-R1C8..R1C1-R2C1..R8C1-R9C2 (30 cells).

// Shape is widened to 0-9 so the tripler overlay VT holds 0 on untripled cells
// and the cell's own digit on tripler cells (cell value = digit + 2 * vt).
const shape = new Shape('9x9', '0-9');
const graph = cellGraph(shape);
const vt = graph.makeOverlay('VT');

const gridDomain = graph.makeReplicate(
  new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9),
);

const givens = [
  new Given('R4C6', 8),
  new Given('R5C7', 9),
  new Given('R7C2', 2),
  new Given('R8C3', 5),
];

// Each VT cell is 0 (untripled) or equal to its paired grid digit (tripled).
const triplerLinkKey = Pair.fnToKey((d, t) => t === 0 || t === d, shape);
const triplerLinks = graph.cells().map(
  cell => new Pair(triplerLinkKey, 'tripler value', cell, vt.at(cell)),
);

// Eight 0s in each 9-cell house leaves one nonzero (tripler) cell per house.
const triplerHouses = graph.rowsColumnsBoxes().map(
  house => new ContainExact('0_0_0_0_0_0_0_0', ...vt.at(house)),
);

// Together with 9 triplers total (one per row), containing 1..9 once each
// requires every tripler cell to hold a different digit.
const triplerDistinctDigits = new ContainExact('1_2_3_4_5_6_7_8_9', ...vt.cells());

const valueTerms = cells => cells.flatMap(cell => [cell, [vt.at(cell), 2]]);

const xSum = (target, cells) => new Or(
  [1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => new And([
    new Sum(k, cells[0], [vt.at(cells[0]), 2]),
    new Sum(target, ...valueTerms(cells.slice(0, k))),
  ])),
);

const xSums = [
  xSum(45, graph.row(1)),
  xSum(14, [...graph.column(4)].reverse()),
  xSum(45, [...graph.column(7)].reverse()),
];

// Interleaved scan of [digit, vt, digit, vt, ...].
// State: phase 'd' reads digit and saves pending = digit % 3; phase 't' reads
// vt and computes value mod 3 = (pending + 2 * vt) % 3 (0 when vt == digit,
// digit % 3 when vt == 0). r1 and r2 hold the two preceding residues mod 3.
const mod3ValueNFA = NFA.encodeSpec({
  startState: { phase: 'd', r1: null, r2: null, pending: null },
  transition: ({ phase, r1, r2, pending }, v) => {
    if (phase === 'd') {
      if (v === 0) return undefined;
      return { phase: 't', r1, r2, pending: v % 3 };
    }
    const r = (pending + 2 * v) % 3;
    if (r === r2 || r === r1) return undefined;
    return { phase: 'd', r1: r2, r2: r, pending: null };
  },
  accept: ({ phase, r1 }) => phase === 'd' && r1 !== null,
}, shape);

const interleaveWithVt = cells => cells.flatMap(cell => [cell, vt.at(cell)]);

const mod3LoopSmall = ['R7C2', 'R8C3', 'R8C2'];

const mod3LoopLarge = [
  ...graph.ray('R9C2', 0, 1).slice(0, 7),
  ...graph.ray('R8C9', -1, 0),
  ...graph.ray('R1C8', 0, -1),
  ...graph.ray('R2C1', 1, 0).slice(0, 7),
];

// 3-cell closed loop: all cyclic triples cover the same 3 cells.
// 30-cell closed loop: repeat the first two cells to cover wrap-around triples
// (R7C1, R8C1, R9C2) and (R8C1, R9C2, R9C3).
const mod3Lines = [
  new NFA(mod3ValueNFA, 'mod-3 value line', ...interleaveWithVt(mod3LoopSmall)),
  new NFA(
    mod3ValueNFA,
    'mod-3 value line',
    ...interleaveWithVt([...mod3LoopLarge, mod3LoopLarge[0], mod3LoopLarge[1]]),
  ),
];

return [
  shape,
  vt.toVar('tripler extra digit (0 normal, digit tripler)'),
  gridDomain,
  ...givens,
  ...triplerLinks,
  ...triplerHouses,
  triplerDistinctDigits,
  ...xSums,
  ...mod3Lines,
];
