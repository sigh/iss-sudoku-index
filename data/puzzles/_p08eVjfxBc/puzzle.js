// Title: Japanese Sums and Products
// Author: Freddie Hand
// Video: https://www.youtube.com/watch?v=_p08eVjfxBc
// Source: https://cracking-the-cryptic.web.app/sudoku/9Qj4h2ffFF

// Playable board: the 7x7 thick-bordered region at canvas R3C3-R9C9; all cell
// coordinates below are board-local (R1C1-R7C7). There are no boxes and no
// givens inside the 7x7 grid. The 2x2 black corner block at canvas R1C1-R2C2
// is decorative.
//
// Rules encoded (from the video's on-screen rules panel; the linked puzzle
// carries no rules text):
//  - Place the digits 1-7 in some cells of the 7x7 grid so that no digit 1-7
//    repeats in any row or column; remaining cells are black.
//  - Numbers outside a row or column give, in order, the sum or product of
//    each maximal contiguous group of filled digits in that line, with groups
//    separated by at least one black cell. (Single-digit groups are allowed:
//    in C1, the only multi-digit subsets reaching 3 are {1,2} and {1,3}, which
//    cannot coexist without repeating 1. Both groups in a line may use the
//    same operation: in R5 and C7 no distinct subset of 1-7 has product 9.)
//  - Rows 2, 4, and 6 carry no outside clues and get no sum/product constraint
//    of their own (treating unclued rows as entirely black would split every
//    column into isolated single cells, making C6 [8,8] and C7 [9,9]
//    impossible).
//  - Every clued line has a palindromic clue list, so outer-to-inner and
//    inner-to-outer stack orders are identical.

// 0 encodes a black (empty) cell; 1-7 are the placed digits. A Raw grid is
// used because 0 may repeat in a row or column and there are no boxes.
const BLACK = 0;
const shape = new Shape('7x7', '0-7', 'Raw');
const graph = cellGraph(shape);

// Outside row clues, transcribed from canvas C1-C2 at canvas rows 3-9
// (margin values in R3/R7/R9 and text overlays '14' in R5C1-R5C2).
const ROW_CLUES = [
  [7, 7],    // R1
  [],        // R2 (no clues)
  [14, 14],  // R3
  [],        // R4 (no clues)
  [9, 9],    // R5
  [],        // R6 (no clues)
  [8],       // R7
];

// Outside column clues, transcribed from canvas R1-R2 at canvas cols 3-9.
const COL_CLUES = [
  [3, 3],  // C1
  [4, 4],  // C2
  [5, 5],  // C3
  [6, 6],  // C4
  [7, 7],  // C5
  [8, 8],  // C6
  [9, 9],  // C7
];

// No digit 1-7 repeats in any row or column; BLACK (0) may repeat freely.
const distinctDigitKey = Pair.fnToKey((a, b) => a !== b || a === BLACK, shape);

// NFA matching one clued line against its ordered clue list.
// State:
//   done  number of completed digit groups matched so far
//   sum   running sum of the active group (0 iff no group is currently open)
//   prod  running product of the active group (1 when no group is open)
// Since every filled digit is >= 1, both sum and prod are non-decreasing as a
// group grows; any track exceeding the active clue can never match later and
// is clamped to clue + 1 (sentinel) to keep the compiled state space bounded.
// Closing a group on BLACK (or end-of-line in accept) succeeds iff sum or prod
// equals the active clue.
const clamp = (value, cap) => (value > cap ? cap + 1 : value);
const lineSpec = (clues) => NFA.encodeSpec({
  startState: { done: 0, sum: 0, prod: 1 },
  transition: ({ done, sum, prod }, value) => {
    if (value === BLACK) {
      if (sum === 0) return { done, sum: 0, prod: 1 };
      const target = clues[done];
      return (sum === target || prod === target)
        ? { done: done + 1, sum: 0, prod: 1 }
        : undefined;
    }
    if (done >= clues.length) return undefined;
    const target = clues[done];
    const nextSum = sum + value;
    const nextProd = prod * value;
    if (nextSum > target && nextProd > target) return undefined;
    return {
      done,
      sum: clamp(nextSum, target),
      prod: clamp(nextProd, target),
    };
  },
  accept: ({ done, sum, prod }) => {
    if (sum === 0) return done === clues.length;
    const target = clues[done];
    return done === clues.length - 1 && (sum === target || prod === target);
  },
}, shape);

const rowDistinct = graph.rows().map(
  (cells, i) => new PairX(distinctDigitKey, `row${i + 1}`, ...cells));
const colDistinct = graph.columns().map(
  (cells, i) => new PairX(distinctDigitKey, `col${i + 1}`, ...cells));

const rowClueConstraints = ROW_CLUES.flatMap((clues, i) => (
  clues.length > 0
    ? [new NFA(lineSpec(clues), `rowclue${i + 1}`, ...graph.row(i + 1))]
    : []
));
const colClueConstraints = COL_CLUES.flatMap((clues, i) => (
  clues.length > 0
    ? [new NFA(lineSpec(clues), `colclue${i + 1}`, ...graph.column(i + 1))]
    : []
));

return [
  shape,
  ...rowDistinct,
  ...colDistinct,
  ...rowClueConstraints,
  ...colClueConstraints,
];
