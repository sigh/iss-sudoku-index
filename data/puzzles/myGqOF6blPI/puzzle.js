// Title: Square Killer
// Author: Christoph Seeliger
// Video: https://www.youtube.com/watch?v=myGqOF6blPI
// Source: https://cracking-the-cryptic.web.app/sudoku/36r8R9FNnN

// Normal 9x9 sudoku rules apply (standard 3x3 boxes, no givens).
// Within each of the 24 unlabelled cages, digits do not repeat and their sum
// must be a perfect square.

// 24 unlabelled cages from the puzzle's drawn cage geometry.
const cages = [
  ['R1C1', 'R1C2'],
  ['R1C3', 'R1C4'],
  ['R1C5', 'R2C4', 'R2C5'],
  ['R1C6', 'R1C7', 'R2C6'],
  ['R1C8', 'R2C7', 'R2C8', 'R3C7'],
  ['R1C9', 'R2C9', 'R3C9'],
  ['R2C1', 'R3C1', 'R4C1'],
  ['R2C2', 'R2C3', 'R3C2', 'R3C3', 'R4C2'],
  ['R3C4', 'R3C5', 'R3C6'],
  ['R3C8', 'R4C7', 'R4C8'],
  ['R4C9', 'R5C8', 'R5C9'],
  ['R5C1', 'R5C2', 'R5C3', 'R6C1'],
  ['R5C7', 'R6C7', 'R6C8'],
  ['R6C9', 'R7C9'],
  ['R7C1', 'R8C1'],
  ['R7C2', 'R7C3'],
  ['R7C4', 'R7C5', 'R8C4', 'R8C5'],
  ['R7C6', 'R8C6', 'R9C6'],
  ['R7C7', 'R7C8'],
  ['R8C2', 'R8C3'],
  ['R8C7', 'R8C8', 'R8C9'],
  ['R9C1', 'R9C2', 'R9C3'],
  ['R9C4', 'R9C5'],
  ['R9C7', 'R9C8', 'R9C9'],
];

// Feasible perfect-square totals for k distinct digits in 1..9:
// min sum = 1 + ... + k, max sum = (10 - k) + ... + 9.
const squareSumsForSize = (k) => {
  const minSum = (k * (k + 1)) / 2;
  const maxSum = (k * (19 - k)) / 2;
  const sums = [];
  for (let n = 1; n * n <= maxSum; n++) {
    if (n * n >= minSum) sums.push(n * n);
  }
  return sums;
};

// Cage(0, ...) enforces no-repeat within each cage; Or over Sum restricts the
// cage total to the feasible square numbers for its size.
const cageNoRepeats = cages.map(cells => new Cage(0, ...cells));
const cageSquareSums = cages.map(cells => new Or(
  squareSumsForSize(cells.length).map(sum => new Sum(sum, ...cells))
));

return [
  new Shape('9x9'),
  ...cageNoRepeats,
  ...cageSquareSums,
];
