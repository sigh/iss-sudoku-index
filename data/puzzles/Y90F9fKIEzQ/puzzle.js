// Title: Happy 50th Birthday To Richard Stolk
// Author: Sam Cappleman-Lynes
// Video: https://www.youtube.com/watch?v=Y90F9fKIEzQ
// Source: https://cracking-the-cryptic.web.app/sudoku/PQ7L6gGrP7

// Rules (from the video rules panel):
// - Normal 9x9 sudoku rules apply.
// - Each grey line ("5" and "0") contains digits summing to 50 (repeats allowed).
// - The main diagonal from top-left to bottom-right contains digits summing to
//   50 (repeats allowed), marked by the outside Little Killer 50 arrow.

const shape = new Shape('9x9');

// 19 given digits from the puzzle grid.
const givens = [
  ['R1C6', 2], ['R1C7', 1], ['R1C8', 7], ['R1C9', 5],
  ['R2C6', 1], ['R2C7', 3], ['R2C8', 2], ['R2C9', 8],
  ['R4C5', 1], ['R5C5', 2], ['R6C5', 3],
  ['R8C1', 7], ['R8C2', 9], ['R8C3', 2], ['R8C4', 5],
  ['R9C1', 6], ['R9C2', 3], ['R9C3', 4], ['R9C4', 1],
].map(([cell, digit]) => new Given(cell, digit));

// Two #CFCFCF grey lines forming "5" (11 cells) and closed loop "0" (12 distinct cells).
const greyLines = [
  ['R2C4', 'R2C3', 'R2C2', 'R3C2', 'R4C2', 'R4C3', 'R4C4', 'R5C4', 'R6C4', 'R6C3', 'R6C2'],
  ['R4C6', 'R5C6', 'R6C6', 'R7C6', 'R8C6', 'R8C7', 'R8C8', 'R7C8', 'R6C8', 'R5C8', 'R4C8', 'R4C7'],
];
const greyLineSums = greyLines.map((cells) => new Sum(50, ...cells));

// Main top-left to bottom-right diagonal (outside arrow + "50" overlay at R1C1).
const mainDiagonal = ['R1C1', 'R2C2', 'R3C3', 'R4C4', 'R5C5', 'R6C6', 'R7C7', 'R8C8', 'R9C9'];
const diagonalSum = LittleKiller.fromCells(50, mainDiagonal, cellGeometry(shape));

return [
  shape,
  ...givens,
  ...greyLineSums,
  diagonalSum,
];
