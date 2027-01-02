// Title: Crosswalk
// Author: Scott Williams
// Video: https://www.youtube.com/watch?v=poOy-aF9D-Y
// Source: https://sudokupad.app/yfkszx0m0h

// Rules: Normal 9x9 sudoku rules. Arrow digits sum to the attached circle.
// Outside clues give the sum along the indicated diagonal (repeats allowed).
// Along the blue main diagonal (R1C1-R9C9), digits may not repeat.
// Gray square = even digit; gray circle = odd digit.

const shape = new Shape('9x9');
const geometry = cellGeometry(shape);

// Gray square (even) and gray circles (odd) from the drawn underlays.
const evens = ['R3C7'].map(c => new Given(c, 2, 4, 6, 8));
const odds = ['R1C1', 'R1C5', 'R1C6', 'R9C9'].map(c => new Given(c, 1, 3, 5, 7, 9));

// Blue main diagonal (R1C1 to R9C9); hidden unique cage marks the same 9 cells.
const diagonals = [new Diagonal(-1)];

// Drawn arrow bulbs and their 2-cell arms.
const arrows = [
  ['R3C1', 'R4C2', 'R5C3'],
  ['R9C7', 'R8C6', 'R7C5'],
  ['R7C9', 'R6C8', 'R5C7'],
  ['R1C3', 'R2C4', 'R3C5'],
  ['R1C8', 'R2C7', 'R3C6'],
  ['R8C1', 'R7C2', 'R6C3'],
  ['R9C2', 'R8C3', 'R7C4'],
  ['R2C9', 'R3C8', 'R4C7'],
  ['R4C9', 'R5C9', 'R6C9'],
].map(cells => new Arrow(...cells));

// Outside diagonal clues paired with their nearest indicator rays.
const littleKillers = [
  [40, ['R3C1', 'R4C2', 'R5C3', 'R6C4', 'R7C5', 'R8C6', 'R9C7']],
  [27, ['R1C8', 'R2C7', 'R3C6', 'R4C5', 'R5C4', 'R6C3', 'R7C2', 'R8C1']],
  [39, ['R2C9', 'R3C8', 'R4C7', 'R5C6', 'R6C5', 'R7C4', 'R8C3', 'R9C2']],
  [9, ['R8C1', 'R9C2']],
  [13, ['R2C9', 'R1C8']],
  [15, ['R3C1', 'R2C2', 'R1C3']],
  [16, ['R1C3', 'R2C4', 'R3C5', 'R4C6', 'R5C7', 'R6C8', 'R7C9']],
  [21, ['R7C9', 'R8C8', 'R9C7']],
].map(([total, cells]) => LittleKiller.fromCells(total, cells, geometry));

return [
  shape,
  ...evens,
  ...odds,
  ...diagonals,
  ...arrows,
  ...littleKillers,
];
