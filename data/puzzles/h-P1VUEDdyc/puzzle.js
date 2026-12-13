// Title: Coloured Circles Sudoku
// Author: Andrew Taylor
// Video: https://www.youtube.com/watch?v=h-P1VUEDdyc
// Source: https://cracking-the-cryptic.web.app/sudoku/8jGtfQgjNG

// Standard 9x9 Sudoku. Rules from the video's on-screen rules panel:
// - Grey cells sum to 42 (repeats allowed).
// - Green cells sum to 96 (repeats allowed).
// - Yellow cells sum to 30 (repeats allowed).
// - Orange cells sum to 76 (repeats allowed).
// - Blue cells form a cage with unknown sum (all digits distinct).

// Givens from the grid's 6 printed digits.
const givens = [
  new Given('R3C2', 4),
  new Given('R5C5', 5),
  new Given('R5C6', 8),
  new Given('R6C5', 1),
  new Given('R6C6', 6),
  new Given('R8C2', 7),
];

// Coloured cell groups from the 1x1 square underlays (yellow occludes a duplicate purple layer on the same 16 cells).
const greyCells = [
  'R3C5', 'R4C4', 'R4C6', 'R5C3', 'R5C7', 'R6C4', 'R6C6', 'R7C5',
];
const greenCells = [
  'R2C5', 'R3C4', 'R3C6', 'R4C3', 'R4C7', 'R5C2',
  'R5C8', 'R6C3', 'R6C7', 'R7C4', 'R7C6', 'R8C5',
];
const yellowCells = [
  'R1C5', 'R2C4', 'R2C6', 'R3C3', 'R3C7', 'R4C2', 'R4C8', 'R5C1',
  'R5C9', 'R6C2', 'R6C8', 'R7C3', 'R7C7', 'R8C4', 'R8C6', 'R9C5',
];
const orangeCells = [
  'R1C4', 'R1C6', 'R2C3', 'R2C7', 'R3C2', 'R3C8', 'R4C1', 'R4C9',
  'R6C1', 'R6C9', 'R7C2', 'R7C8', 'R8C3', 'R8C7', 'R9C4', 'R9C6',
];
const blueCells = [
  'R2C2', 'R2C8', 'R5C4', 'R5C5', 'R5C6', 'R6C5', 'R8C2', 'R8C8',
];

return [
  new Shape('9x9'),
  ...givens,
  new Sum(42, ...greyCells),
  new Sum(96, ...greenCells),
  new Sum(30, ...yellowCells),
  new Sum(76, ...orangeCells),
  new Cage(0, ...blueCells),
];
