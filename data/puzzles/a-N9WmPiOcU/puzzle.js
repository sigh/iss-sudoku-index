// Title: Consecutive Pairs Sudoku
// Author: Thomas Snyder
// Video: https://www.youtube.com/watch?v=a-N9WmPiOcU
// Source: https://cracking-the-cryptic.web.app/sudoku/FFj73GGJQh

// Rules (from video rules panel):
// - Normal 9x9 sudoku rules apply.
// - Cells connected with circles must contain consecutive digits (no negative constraint).

// 12 given digits from the puzzle grid.
const givens = [
  ['R1C5', 1], ['R1C9', 9],
  ['R2C6', 9], ['R2C7', 6],
  ['R3C8', 3],
  ['R4C9', 4],
  ['R6C1', 2],
  ['R7C2', 6],
  ['R8C3', 5], ['R8C4', 3],
  ['R9C1', 3], ['R9C5', 6],
];

// 22 grey edge circles from the drawn underlays (10 horizontal, 12 vertical).
const consecutivePairs = [
  // Horizontal edges
  ['R2C1', 'R2C2'], ['R2C2', 'R2C3'], ['R2C3', 'R2C4'],
  ['R3C1', 'R3C2'], ['R3C2', 'R3C3'], ['R3C3', 'R3C4'],
  ['R4C4', 'R4C5'],
  ['R5C6', 'R5C7'],
  ['R6C7', 'R6C8'],
  ['R7C7', 'R7C8'],
  // Vertical edges
  ['R3C2', 'R4C2'], ['R3C3', 'R4C3'],
  ['R3C5', 'R4C5'], ['R3C6', 'R4C6'],
  ['R4C5', 'R5C5'], ['R4C6', 'R5C6'],
  ['R5C5', 'R6C5'], ['R5C6', 'R6C6'],
  ['R5C8', 'R6C8'], ['R5C9', 'R6C9'],
  ['R7C8', 'R8C8'], ['R7C9', 'R8C9'],
];

return [
  new Shape('9x9'),
  ...givens.map(([cell, val]) => new Given(cell, val)),
  ...consecutivePairs.map(([a, b]) => new WhiteDot(a, b)),
];
