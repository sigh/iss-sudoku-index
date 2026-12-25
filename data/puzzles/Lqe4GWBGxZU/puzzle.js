// Title: Mystery Cages
// Author: Die Hard
// Video: https://www.youtube.com/watch?v=Lqe4GWBGxZU
// Source: https://sudokupad.app/hfhyow1f6n

// Normal 6x6 sudoku (2x3 boxes). All 7 three-cell cages share one unknown
// total; each cage lies within a single row, column, or box, so digit
// distinctness is already enforced by the sudoku baseline. The two black dots
// require a 1:2 ratio (not exhaustive). Columns 7-11 form a decorative
// "Working Area" scratchpad outside the playable grid and are omitted.

// Drawn 3-cell cages (no printed totals).
const cages = [
  ['R1C1', 'R2C1', 'R3C1'],
  ['R6C4', 'R6C5', 'R6C6'],
  ['R5C1', 'R6C1', 'R6C2'],
  ['R1C3', 'R2C2', 'R2C3'],
  ['R2C4', 'R3C4', 'R4C4'],
  ['R1C6', 'R2C6', 'R3C6'],
  ['R5C3', 'R5C4', 'R5C5'],
];

// Drawn black dots on cell borders.
const blackDots = [
  ['R3C2', 'R3C3'],
  ['R1C4', 'R1C5'],
];

return [
  new Shape('6x6'),
  new EqualSum(...cages),
  ...blackDots.map(cells => new BlackDot(...cells)),
];
