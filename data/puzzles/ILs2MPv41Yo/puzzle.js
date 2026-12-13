// Title: Which Direction?
// Author: Lisztes
// Video: https://www.youtube.com/watch?v=ILs2MPv41Yo
// Source: https://app.crackingthecryptic.com/sudoku/NgrqfFtmGB

// Rules encoded (all rules; no omissions):
// - Normal 9x9 sudoku rules.
// - Five white dots between adjacent cells mark consecutive digits (not all dots
//   are given).
// - Seven two-cell killer cages (no printed totals) each hold a two-digit number
//   read left-to-right or downwards; digits in each orthogonal domino are already
//   distinct under normal sudoku rules.
// - Seven outside question-mark clues each have two indicated diagonal arrows;
//   digits may repeat along a diagonal and sum to the two-digit number in the
//   clue's assigned killer cage.
// - One killer cage belongs to exactly one diagonal clue and vice versa (a
//   bijection between the 7 cages and 7 question-marks).
// - Each diagonal clue is only valid in ONE of its two possible directions:
//   one diagonal equals the assigned cage's two-digit value and the other does
//   not (equivalently, one matches the cage and the two diagonal sums differ).

const shape = new Shape('9x9');
const graph = cellGraph(shape);

// Drawn two-cell killer cages, each listed as [tensCell, onesCell] in reading
// order (left-to-right for horizontal cages, downwards for vertical cages).
const cages = [
  ['R2C5', 'R3C5'],
  ['R4C5', 'R5C5'],
  ['R6C5', 'R7C5'],
  ['R8C5', 'R9C5'],
  ['R4C3', 'R4C4'],
  ['R4C7', 'R5C7'],
  ['R5C8', 'R6C8'],
];

// Drawn white dot edges between orthogonally adjacent cells.
const whiteDots = [
  ['R2C6', 'R2C7'],
  ['R5C7', 'R5C8'],
  ['R7C7', 'R8C7'],
  ['R6C4', 'R6C5'],
  ['R3C3', 'R4C3'],
];

// Drawn outside question-mark clues (left of R3, R5, R6, R7; right of R3, R5, R7),
// each with its [upward diagonal ray, downward diagonal ray].
const diagonalPairs = [
  [graph.ray('R2C1', -1, 1), graph.ray('R4C1', 1, 1)],
  [graph.ray('R4C1', -1, 1), graph.ray('R6C1', 1, 1)],
  [graph.ray('R5C1', -1, 1), graph.ray('R7C1', 1, 1)],
  [graph.ray('R6C1', -1, 1), graph.ray('R8C1', 1, 1)],
  [graph.ray('R2C9', -1, -1), graph.ray('R4C9', 1, -1)],
  [graph.ray('R4C9', -1, -1), graph.ray('R6C9', 1, -1)],
  [graph.ray('R6C9', -1, -1), graph.ray('R8C9', 1, -1)],
];

// Builds sum(diagCells) - 10*tensCell - onesCell = 0, merging coefficients when
// a diagonal passes through a cell of its assigned cage.
const diagonalEqualsCage = (diagCells, [tensCell, onesCell]) => {
  const coeffs = new Map();
  for (const cell of diagCells) coeffs.set(cell, (coeffs.get(cell) || 0) + 1);
  coeffs.set(tensCell, (coeffs.get(tensCell) || 0) - 10);
  coeffs.set(onesCell, (coeffs.get(onesCell) || 0) - 1);
  const terms = [...coeffs]
    .filter(([, coeff]) => coeff !== 0)
    .map(([cell, coeff]) => (coeff === 1 ? cell : [cell, coeff]));
  return new Sum(0, ...terms);
};

// Two-segment NFA enforcing sum(seg1) !== sum(seg2) over disjoint rays totaling
// 8 cells (9 symbols including SEGMENT_BREAK).
// States: { phase: 'add' | 'sub', diff }. 'add' accumulates +value on seg1;
// SEGMENT_BREAK switches to 'sub', which subtracts seg2 values and clamps any
// negative diff to -1 (since further positive subtractions can never reach 0).
// Accepts iff phase === 'sub' and diff !== 0.
const unequalSumsSpec = NFA.encodeSpec({
  startState: { phase: 'add', diff: 0 },
  transition: ({ phase, diff }, value) => {
    if (value === SEGMENT_BREAK) {
      return phase === 'add' ? { phase: 'sub', diff } : undefined;
    }
    if (phase === 'add') return { phase: 'add', diff: diff + value };
    return { phase: 'sub', diff: Math.max(-1, diff - value) };
  },
  accept: ({ phase, diff }) => phase === 'sub' && diff !== 0,
  maxDepth: 9,
}, shape, { multiSegment: true });

// Bijection selector: VM_i in 1..7 names which killer cage belongs to clue i.
const cageMatch = new Var('M', 'cage match', cages.length);

return [
  shape,
  cageMatch,
  ...cageMatch.cells().map(cell => new Given(cell, 1, 2, 3, 4, 5, 6, 7)),
  new AllDifferent(...cageMatch.cells()),
  ...whiteDots.map(edge => new WhiteDot(...edge)),
  ...diagonalPairs.map(([upRay, downRay], i) => new Or(
    cages.flatMap((cage, j) => [
      new And([
        new Given(cageMatch.cell(i + 1), j + 1),
        diagonalEqualsCage(upRay, cage),
      ]),
      new And([
        new Given(cageMatch.cell(i + 1), j + 1),
        diagonalEqualsCage(downRay, cage),
      ]),
    ]),
  )),
  // Combined with the Or above, sum(upRay) !== sum(downRay) enforces that
  // exactly one of the two directions equals the clue's assigned cage number.
  ...diagonalPairs.map(([upRay, downRay]) => (
    new NFA(unequalSumsSpec, 'unequal diagonal sums', upRay, downRay)
  )),
];
