// Title: Quest for Clones
// Author: Igor Jaskulski
// Video: https://www.youtube.com/watch?v=okMxH-Qc190
// Source: https://sudokupad.app/bcac02nisw

// Rules: Normal 9x9 sudoku; at least two 3x3 boxes are translated clones
// (same digits in the same relative positions, solver chooses which boxes);
// outside top clues are column Sandwich sums (digits between 1 and 9);
// black Kropki dots give 1:2 ratio; white Kropki dots give consecutive
// digits; not all possible dots are given. No rules omitted.

const shape = new Shape('9x9');
const geometry = cellGeometry(shape);
const graph = cellGraph(shape);

// Givens from the published grid.
const givens = [
  new Given('R2C8', 4),
  new Given('R3C6', 1),
];

// Outside top column clues from the published overlays.
const sandwichClues = [
  [1, 0],
  [2, 0],
  [7, 14],
  [9, 24],
].map(([col, sum]) => Sandwich.fromCells(
  sum,
  Array.from({ length: 9 }, (_, i) => makeCellId(i + 1, col)),
  geometry,
));

// Black dots (#000000 fill) from the published edge overlays.
const blackDots = [
  ['R2C1', 'R3C1'],
  ['R3C4', 'R3C5'],
  ['R5C2', 'R6C2'],
  ['R5C5', 'R6C5'],
  ['R6C1', 'R6C2'],
  ['R7C5', 'R7C6'],
  ['R8C2', 'R8C3'],
].map(([a, b]) => new BlackDot(a, b));

// White dots (#FFFFFF fill, #000000 border) from the published edge overlays.
const whiteDots = [
  ['R3C1', 'R3C2'],
  ['R4C1', 'R5C1'],
  ['R4C5', 'R5C5'],
  ['R4C6', 'R4C7'],
  ['R5C2', 'R5C3'],
  ['R5C3', 'R6C3'],
  ['R6C4', 'R6C5'],
  ['R6C5', 'R7C5'],
  ['R7C2', 'R8C2'],
  ['R8C3', 'R9C3'],
].map(([a, b]) => new WhiteDot(a, b));

// graph.boxes() yields each 3x3 box in row-major order so equal indices
// correspond to the same relative position. Pairs sharing a band or stack
// (same top-left row or col) share rows or columns across corresponding cells
// and cannot be clones under normal sudoku rules; SameValues(2, a, b) enforces
// cell-wise equality across each of the 9 corresponding pairs.
const boxes = graph.boxes();
const cloneBoxPairs = boxes.flatMap((boxA, i) => {
  const tlA = parseCellId(boxA[0]);
  return boxes.slice(i + 1).flatMap((boxB) => {
    const tlB = parseCellId(boxB[0]);
    if (tlA.row === tlB.row || tlA.col === tlB.col) return [];
    return [new And(
      boxA.map((cellA, k) => new SameValues(2, cellA, boxB[k])),
    )];
  });
});

return [
  shape,
  ...givens,
  ...sandwichClues,
  ...blackDots,
  ...whiteDots,
  new Or(cloneBoxPairs),
];
