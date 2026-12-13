// Title: Happy Birthday Glum_Hippo
// Author: Christoph Seeliger
// Video: https://www.youtube.com/watch?v=CVPLh4sVYPk
// Source: https://cracking-the-cryptic.web.app/sudoku/9rTPjD6rRt

// Rules:
// - Normal 9x9 sudoku (rows, columns, and 3x3 boxes contain 1-9).
// - Little killer (arrow) clues show the sum of the indicated diagonal
//   (repeats allowed).
// - Sandwich product clues above the grid show the product of the digits
//   strictly between the 1 and the 9 in that column.
// - Parity Party clues left of the grid show the product of the digits in
//   that row (left to right) up to and including the first change of parity.
// - X-Factor clues below the grid show the product of the first X digits
//   reading upward from row 9, where X is the first (row-9) digit.
// - Product cage (spoken rule in the video): digits inside the 4-cell cage
//   R6C7-R9C7 multiply to 48 (distinctness holds automatically in C7).

const TARGET = 48;
const shape = new Shape('9x9');
const geometry = cellGeometry(shape);
const graph = cellGraph(shape);

// Givens drawn in the grid cells.
const givens = [
  new Given('R2C1', 4),
  new Given('R8C9', 8),
];

// Little killer diagonals from the three down-left arrows with outside 48 labels.
const littleKillers = [
  LittleKiller.fromCells(TARGET, graph.ray('R1C7', 1, -1), geometry),
  LittleKiller.fromCells(TARGET, graph.ray('R1C9', 1, -1), geometry),
  LittleKiller.fromCells(TARGET, graph.ray('R3C9', 1, -1), geometry),
];

// Sandwich product NFA: scans a column top-to-bottom.
// States:
// - {phase: 'before'}: before the first of 1 or 9
// - {phase: 'inside', prod}: between 1 and 9, running product (divisor of TARGET)
// - {phase: 'after'}: past the second crust with exact product TARGET
const sandwichProductSpec = NFA.encodeSpec({
  startState: { phase: 'before' },
  transition: (s, v) => {
    if (s.phase === 'before') {
      return (v === 1 || v === 9) ? { phase: 'inside', prod: 1 } : s;
    }
    if (s.phase === 'inside') {
      if (v === 1 || v === 9) {
        return s.prod === TARGET ? { phase: 'after' } : undefined;
      }
      const next = s.prod * v;
      return TARGET % next === 0 ? { phase: 'inside', prod: next } : undefined;
    }
    return s;
  },
  accept: (s) => s.phase === 'after',
}, shape);

// Columns carrying top-edge 48 overlays (no arrows).
const sandwichProducts = [1, 3, 5].map(
  (col) => new NFA(sandwichProductSpec, `SandwichProd48_C${col}`, ...graph.column(col)),
);

// Parity Party NFA: scans a row left-to-right.
// States:
// - {phase: 'start'}: before the first cell
// - {phase: 'same', parity, prod}: still in the initial parity run (0=even, 1=odd),
//   accumulating product (divisor of TARGET)
// - {phase: 'done'}: first parity change encountered with exact product TARGET
const parityPartySpec = NFA.encodeSpec({
  startState: { phase: 'start' },
  transition: (s, v) => {
    if (s.phase === 'start') {
      return TARGET % v === 0
        ? { phase: 'same', parity: v % 2, prod: v }
        : undefined;
    }
    if (s.phase === 'same') {
      const next = s.prod * v;
      if (TARGET % next !== 0) return undefined;
      if (v % 2 === s.parity) {
        return { phase: 'same', parity: s.parity, prod: next };
      }
      return next === TARGET ? { phase: 'done' } : undefined;
    }
    return s;
  },
  accept: (s) => s.phase === 'done',
}, shape);

// Rows carrying left-edge 48 overlays.
const parityParties = [4, 9].map(
  (row) => new NFA(parityPartySpec, `ParityParty48_R${row}`, ...graph.row(row)),
);

// X-Factor NFA: scans a column bottom-to-top (first cell sets X = count of cells).
// States:
// - {phase: 'start'}: before the bottom-most cell (value X)
// - {phase: 'count', rem, prod}: multiplying the remaining `rem` cells of the first X
// - {phase: 'done'}: first X cells multiplied to TARGET
const xFactorSpec = NFA.encodeSpec({
  startState: { phase: 'start' },
  transition: (s, v) => {
    if (s.phase === 'start') {
      if (TARGET % v !== 0) return undefined;
      const rem = v - 1;
      if (rem === 0) return v === TARGET ? { phase: 'done' } : undefined;
      return { phase: 'count', rem, prod: v };
    }
    if (s.phase === 'count') {
      const next = s.prod * v;
      if (TARGET % next !== 0) return undefined;
      const rem = s.rem - 1;
      if (rem === 0) return next === TARGET ? { phase: 'done' } : undefined;
      return { phase: 'count', rem, prod: next };
    }
    return s;
  },
  accept: (s) => s.phase === 'done',
}, shape);

// Columns carrying bottom-edge 48 overlays, scanned upward from row 9.
const xFactors = [4, 6].map(
  (col) => new NFA(xFactorSpec, `XFactor48_C${col}`, ...graph.column(col).slice().reverse()),
);

// Product cage NFA: state is the running product (divisors of TARGET).
const productCageSpec = NFA.encodeSpec({
  startState: 1,
  transition: (prod, v) => (TARGET % (prod * v) === 0 ? prod * v : undefined),
  accept: (prod) => prod === TARGET,
}, shape);

// Dashed 4-cell cage with corner label 48 in column 7.
const productCage = new NFA(productCageSpec, 'ProductCage48', 'R6C7', 'R7C7', 'R8C7', 'R9C7');

return [
  shape,
  ...givens,
  ...littleKillers,
  ...sandwichProducts,
  ...parityParties,
  ...xFactors,
  productCage,
];
