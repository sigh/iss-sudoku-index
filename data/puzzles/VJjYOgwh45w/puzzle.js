// Title: Japanese Sums
// Author: Serkan Yurekli
// Video: https://www.youtube.com/watch?v=VJjYOgwh45w
// Source: https://cracking-the-cryptic.web.app/sudoku/4NHM9TGmRj

// Japanese Sums on a 7x7 board (canvas R4C4-R10C10, framed by a single
// 49-cell region border; no boxes, no givens). The source carries no rules
// text, only the drawn canvas text "Japanese Sums" (R1C2/R1C4) and "1-5"
// (R2C1) plus the 3-wide outside clue bands above and left of the board:
//
// - Each cell is either blank (encoded as 0) or holds a digit 1-5 (from the
//   drawn "1-5" legend, consistent with column 3 summing to 7 + 8 = 15 =
//   1+2+3+4+5 and every printed line sum <= 15).
// - Each digit 1-5 appears at most once in every row and every column; blanks
//   may repeat freely.
// - Each clued row or column has a stack of numbers giving, in order, the sum
//   of each maximal contiguous run of non-blank cells in that line, separated
//   by one or more blank cells (bijection between clues and runs).
// - Reading order: each clue stack reads in the same direction as its line
//   (left-to-right for rows, top-to-bottom for columns), so the clue farthest
//   from the board is the first run; short stacks sit adjacent to the board.
// - Board row 1 (canvas R4) has no outside clues, so it gets the per-row
//   digit-distinctness rule and no run-sum rule. The seven column stacks sum
//   to 72 while the six clued row stacks sum to 65, so row 1 holds digits
//   summing to 7 and cannot be all blank.

const shape = new Shape('7x7', '0-5', 'Raw');
const graph = cellGraph(shape);

const BLANK = 0;

// Outside-clue stacks in board coordinates (board R1C1 = canvas R4C4),
// farthest-from-board first. Transcribed from margin cell values (1-digit
// clues) and R3C8-R3C10 text overlays (10, 11, 12).
const ROW_CLUES = {
  // Board row 1 (canvas R4) carries no outside clues.
  2: [5, 3, 2],
  3: [6, 2, 4],
  4: [3, 5, 3],
  5: [7, 6],
  6: [6, 3],
  7: [5, 5],
};

const COL_CLUES = {
  1: [4],
  2: [5, 6],
  3: [7, 8],
  4: [9],
  5: [10],
  6: [11],
  7: [12],
};

// Per-line "each digit 1-5 at most once, ignoring blanks". State tracks a
// 5-bit mask of nonzero digits seen so far; 0 (blank) leaves the mask
// unchanged, and a repeated nonzero digit rejects.
const distinctNonzeroSpec = NFA.encodeSpec({
  startState: { mask: 0 },
  transition: (state, value) => {
    if (value === BLANK) return state;
    const bit = 1 << (value - 1);
    if (state.mask & bit) return undefined;
    return { mask: state.mask | bit };
  },
  accept: () => true,
}, shape);

// Run-sum machine for one clued line. `phase` is 'gap' (between runs, with
// `idx` naming the next clue to match) or 'run' (inside run `idx`, with `sum`
// accumulating its digits). A blank closes an open run only when `sum` equals
// `clues[idx]`; opening a run past the last clue or exceeding `clues[idx]`
// rejects. Acceptance requires all clues to have been matched.
function runSumSpec(clues) {
  const count = clues.length;
  return NFA.encodeSpec({
    startState: { phase: 'gap', idx: 0, sum: 0 },
    transition: (state, value) => {
      if (state.phase === 'gap') {
        if (value === BLANK) return state;
        if (state.idx >= count) return undefined;
        if (value > clues[state.idx]) return undefined;
        return { phase: 'run', idx: state.idx, sum: value };
      }
      if (value === BLANK) {
        if (state.sum !== clues[state.idx]) return undefined;
        return { phase: 'gap', idx: state.idx + 1, sum: 0 };
      }
      const nextSum = state.sum + value;
      if (nextSum > clues[state.idx]) return undefined;
      return { phase: 'run', idx: state.idx, sum: nextSum };
    },
    accept: (state) => {
      if (state.phase === 'gap') return state.idx === count;
      return state.idx === count - 1 && state.sum === clues[state.idx];
    },
  }, shape);
}

const distinctRules = [
  ...graph.rows().map((cells, i) =>
    new NFA(distinctNonzeroSpec, `rowDistinct${i + 1}`, ...cells)),
  ...graph.columns().map((cells, i) =>
    new NFA(distinctNonzeroSpec, `colDistinct${i + 1}`, ...cells)),
];

const sumRules = [
  ...Object.entries(ROW_CLUES).map(([r, clues]) =>
    new NFA(runSumSpec(clues), `rowSum${r}`, ...graph.row(Number(r)))),
  ...Object.entries(COL_CLUES).map(([c, clues]) =>
    new NFA(runSumSpec(clues), `colSum${c}`, ...graph.column(Number(c)))),
];

return [
  shape,
  ...distinctRules,
  ...sumRules,
];
