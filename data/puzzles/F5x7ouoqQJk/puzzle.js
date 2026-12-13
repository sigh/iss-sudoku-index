// Title: Key Clone Sudoku
// Author: Marijn ten Velde
// Video: https://www.youtube.com/watch?v=F5x7ouoqQJk
// Source: https://cracking-the-cryptic.web.app/sudoku/fRjmFrGdjR

// Rules (from video rules panel): Normal 9x9 sudoku; outside Sandwich clues
// give the sum of digits strictly between 1 and 9 in their row/column; the two
// 14-cell grey key shapes are 180-degree rotated clones containing equal digits
// in corresponding positions (example in rules: R5C8 = R6C1). No rules omitted.

const shape = new Shape('9x9');
const geom = cellGeometry(shape);
const graph = cellGraph(shape);

// Drawn givens from the 9x9 grid.
const givens = [
  ['R1C8', 9],
  ['R2C1', 5],
  ['R2C5', 8],
  ['R2C7', 4],
  ['R7C2', 4],
  ['R9C4', 1],
  ['R9C7', 6],
];

// Drawn outside text overlays on top (columns) and left (rows).
const colSandwiches = [
  [1, 16],
  [4, 27],
  [5, 7],
];
const rowSandwiches = [
  [4, 28],
  [6, 0],
  [7, 0],
  [9, 10],
];

// Upper 14-cell grey key shape from #CFCFCF underlays; the lower grey key is
// its exact 180-degree rotation (r, c) -> (11 - r, 9 - c), matching R5C8 = R6C1.
const upperKey = [
  'R3C2', 'R3C4', 'R3C6', 'R3C7', 'R3C8',
  'R4C2', 'R4C3', 'R4C4', 'R4C5', 'R4C6', 'R4C8',
  'R5C6', 'R5C7', 'R5C8',
];

const clonePairs = upperKey.map((cell) => {
  const { row, col } = parseCellId(cell);
  return new SameValues(2, cell, makeCellId(11 - row, 9 - col));
});

return [
  shape,
  ...givens.map(([cell, digit]) => new Given(cell, digit)),
  ...colSandwiches.map(([c, total]) => Sandwich.fromCells(total, graph.column(c), geom)),
  ...rowSandwiches.map(([r, total]) => Sandwich.fromCells(total, graph.row(r), geom)),
  ...clonePairs,
];
