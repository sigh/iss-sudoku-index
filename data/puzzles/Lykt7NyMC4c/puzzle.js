// Title: Valentine's Sudoku
// Author: Aad Van De Wetering
// Video: https://www.youtube.com/watch?v=Lykt7NyMC4c
// Source: https://cracking-the-cryptic.web.app/sudoku/323th6tLDF

// Rules:
// - Normal 9x9 sudoku rules apply.
// - Grey cells (#cfcfcf outer heart) contain odd digits (1, 3, 5, 7, 9).
// - Pink cells (#d23be7 inner heart) contain even digits (2, 4, 6, 8).
// - In the central 3x3 (box 5), the 3-digit number in row 6 (the R6C4-R6C6 cage)
//   equals the sum of the two 3-digit numbers in rows 4 and 5:
//   (100*R4C4 + 10*R4C5 + R4C6) + (100*R5C4 + 10*R5C5 + R5C6)
//     = 100*R6C4 + 10*R6C5 + R6C6.

// Printed givens from the 9x9 grid.
const givens = [
  ['R2C1', 1],
  ['R5C4', 6],
  ['R5C6', 4],
  ['R7C2', 9],
  ['R8C7', 4],
  ['R8C9', 7],
  ['R9C3', 3],
  ['R9C4', 9],
  ['R9C6', 8],
  ['R9C7', 6],
];

// 20 grey (#cfcfcf) cell underlays forming the outer heart outline.
const greyOddCells = [
  'R1C3', 'R1C4', 'R1C6', 'R1C7',
  'R2C2', 'R2C5', 'R2C8',
  'R3C1', 'R3C9',
  'R4C1', 'R4C9',
  'R5C1', 'R5C9',
  'R6C2', 'R6C8',
  'R7C3', 'R7C7',
  'R8C4', 'R8C6',
  'R9C5',
];

// 16 pink (#d23be7) cell underlays forming the inner heart outline.
const pinkEvenCells = [
  'R2C3', 'R2C4', 'R2C6', 'R2C7',
  'R3C2', 'R3C5', 'R3C8',
  'R4C2', 'R4C8',
  'R5C2', 'R5C8',
  'R6C3', 'R6C7',
  'R7C4', 'R7C6',
  'R8C5',
];

return [
  new Shape('9x9'),
  ...givens.map(([cell, digit]) => new Given(cell, digit)),
  ...greyOddCells.map((cell) => new Given(cell, 1, 3, 5, 7, 9)),
  ...pinkEvenCells.map((cell) => new Given(cell, 2, 4, 6, 8)),
  // Linear form of (R4C4 R4C5 R4C6) + (R5C4 R5C5 R5C6) - (R6C4 R6C5 R6C6) = 0.
  new Sum(
    0,
    ['R4C4', 100], ['R4C5', 10], ['R4C6', 1],
    ['R5C4', 100], ['R5C5', 10], ['R5C6', 1],
    ['R6C4', -100], ['R6C5', -10], ['R6C6', -1],
  ),
];
