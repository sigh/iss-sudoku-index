// Title: Pento Worm Sudoku
// Author: Aad Van De Wetering
// Video: https://www.youtube.com/watch?v=Kvaux4Z11Lg
// Source: https://cracking-the-cryptic.web.app/sudoku/qTGQdQ76hL

// Rules:
// - Normal 9x9 sudoku rules apply.
// - Both main diagonals must also contain the digits 1-9.
// - In worms (the six grey pentominoes), numbers must be in increasing or
//   decreasing order along the path. Adjacent cells along an orthogonal path
//   share a row or column, so strict and non-strict order are identical.

// Givens from the 9x9 grid cells.
const GIVENS = [
  ['R6C2', 9],
  ['R6C6', 4],
  ['R7C1', 1],
  ['R7C5', 4],
  ['R9C3', 8],
];

// Six grey (#CFCFCF) pentomino worms, each traced from one endpoint to the other.
const WORMS = [
  ['R3C1', 'R3C2', 'R2C2', 'R1C2', 'R1C3'],
  ['R5C1', 'R5C2', 'R5C3', 'R5C4', 'R4C4'],
  ['R7C1', 'R8C1', 'R8C2', 'R9C2', 'R9C3'],
  ['R6C6', 'R5C6', 'R5C7', 'R5C8', 'R5C9'],
  ['R1C7', 'R1C8', 'R2C8', 'R2C9', 'R3C9'],
  ['R9C7', 'R9C8', 'R8C8', 'R7C8', 'R7C9'],
];

return [
  new Shape('9x9'),
  ...GIVENS.map(([cell, value]) => new Given(cell, value)),

  // Positive (/) and negative (\) main diagonals.
  new Diagonal(1),
  new Diagonal(-1),

  // Each undirected worm is strictly increasing from one end or the other.
  ...WORMS.map((cells) => new Or([
    new Thermo(...cells),
    new Thermo(...[...cells].reverse()),
  ])),
];
