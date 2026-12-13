// Title: One-Two Sudoku
// Author: Rain
// Video: https://www.youtube.com/watch?v=asfGvGhrtrc
// Source: https://cracking-the-cryptic.web.app/sudoku/JmhgFTmJd7

// Rules (from the video rules panel):
// - Normal 9x9 sudoku rules apply.
// - Orange line segments mark differences of 1 between the two connected cells
//   (orthogonally or diagonally adjacent).
// - Blue line segments mark differences of 2 between the two connected cells
//   (orthogonally adjacent).
// - No negative constraint is stated.

const shape = new Shape('9x9');

// Pairwise keys for |a - b| === 1 (orange) and |a - b| === 2 (blue).
const diff1Key = Pair.fnToKey((a, b) => Math.abs(a - b) === 1, shape);
const diff2Key = Pair.fnToKey((a, b) => Math.abs(a - b) === 2, shape);

// 14 drawn orange line segments (9 diagonal across cell corners, 5 orthogonal).
// Pair is used for all orange segments because WhiteDot rejects non-orthogonal pairs.
const orangePairs = [
  ['R1C4', 'R2C3'],
  ['R2C3', 'R3C2'],
  ['R3C2', 'R4C1'],
  ['R5C1', 'R4C2'],
  ['R4C2', 'R4C3'],
  ['R4C3', 'R5C4'],
  ['R4C4', 'R3C5'],
  ['R4C4', 'R4C5'],
  ['R5C5', 'R6C5'],
  ['R5C4', 'R6C4'],
  ['R6C5', 'R6C6'],
  ['R7C5', 'R6C6'],
  ['R6C7', 'R5C8'],
  ['R8C7', 'R7C8'],
];

// 14 drawn blue line segments (all orthogonal).
const bluePairs = [
  ['R3C9', 'R2C9'],
  ['R2C9', 'R1C9'],
  ['R2C5', 'R2C6'],
  ['R7C1', 'R8C1'],
  ['R8C1', 'R9C1'],
  ['R9C1', 'R9C2'],
  ['R9C2', 'R9C3'],
  ['R8C2', 'R8C3'],
  ['R8C3', 'R8C4'],
  ['R8C4', 'R8C5'],
  ['R2C6', 'R2C7'],
  ['R2C7', 'R2C8'],
  ['R1C7', 'R1C8'],
  ['R1C8', 'R1C9'],
];

return [
  shape,
  // Drawn given digit.
  new Given('R9C8', 6),
  ...orangePairs.map(([a, b]) => new Pair(diff1Key, 'Orange diff 1', a, b)),
  ...bluePairs.map(([a, b]) => new Pair(diff2Key, 'Blue diff 2', a, b)),
];
