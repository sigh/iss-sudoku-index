// Title: Evergreen Sudoku Advent (05) - XV
// Author: Richard
// Video: https://www.youtube.com/watch?v=yyrnjNAmDnI
// Source: https://sudokupad.app/zs9w3k00ry

// Rules: classic 9x9 sudoku (standard 3x3 boxes); all orthogonally adjacent
// pairs summing to 5 or 10 are marked with V (5) or X (10).
// No omissions.

// Givens from the source grid cells.
const givens = [
  ['R2C2', 2],
  ['R2C4', 3],
  ['R3C3', 6],
  ['R4C2', 8],
  ['R4C4', 7],
  ['R6C6', 3],
  ['R6C8', 6],
  ['R7C6', 1],
  ['R7C8', 2],
  ['R8C7', 1],
].map(([cell, digit]) => new Given(cell, digit));

// Edge marks from the source text overlays (rounded V/X marks on borders).
const xvMarks = [
  new V('R4C3', 'R5C3'),
  new X('R5C7', 'R6C7'),
];

return [
  new Shape('9x9'),
  ...givens,
  ...xvMarks,
  new StrictXV(),
];
