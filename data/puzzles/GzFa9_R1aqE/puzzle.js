// Title: Grade Yourself
// Author: Sam Cappleman-Lynes
// Video: https://www.youtube.com/watch?v=GzFa9_R1aqE
// Source: https://cracking-the-cryptic.web.app/sudoku/2q3HrPdTMT

// Rules (from the video description; the SudokuPad link carries no rules text):
// - Standard 9x9 classic Sudoku rules (digits 1-9 once per row, column, and 3x3 box).
// - "Enter your preferred grade from 1 to 7 in the grey cell, and solve as a classic sudoku!"
//   The grey cell (R5C5, drawn as a single #CFCFCF underlay) is restricted to 1..7,
//   giving seven solver-chosen variants of the puzzle.

// 28 given digits from the SudokuPad grid.
const givens = [
  ['R1C1', 8], ['R1C2', 4], ['R1C4', 5], ['R1C6', 6], ['R1C8', 7], ['R1C9', 3],
  ['R2C1', 6], ['R2C4', 7], ['R2C6', 8], ['R2C9', 2],
  ['R4C1', 3], ['R4C2', 1], ['R4C8', 2], ['R4C9', 4],
  ['R6C1', 2], ['R6C2', 8], ['R6C8', 6], ['R6C9', 5],
  ['R8C1', 1], ['R8C4', 8], ['R8C6', 3], ['R8C9', 7],
  ['R9C1', 7], ['R9C2', 5], ['R9C4', 4], ['R9C6', 1], ['R9C8', 8], ['R9C9', 6],
];

return [
  new Shape('9x9'),
  ...givens.map(([cell, digit]) => new Given(cell, digit)),
  // Grey cell R5C5 holds the solver's chosen grade from 1 to 7.
  new Given('R5C5', 1, 2, 3, 4, 5, 6, 7),
];
